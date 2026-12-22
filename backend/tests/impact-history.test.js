process.env.JWT_SECRET = 'test-secret'
process.env.NODE_ENV = 'test'
process.env.ADMIN_CODE = 'test-admin-code'
for (const k of ['GEMINI_API_KEY', 'CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod, server, app, api
const as = (m, p, t) => api[m](p).set('Authorization', `Bearer ${t}`)
const reg = async (name, email) => (await api.post('/api/auth/register').send({ name, email, password: 'secret123' })).body
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)

before(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI)
  else {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
  }
  await mongoose.connection.dropDatabase()
  server = require('../server')
  app = require('../app')
  api = request(app)
  await new Promise((r) => server.listen(0, r))
})
after(async () => {
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('impact analyzer: score, history, applied', () => {
  let A, B, C, project, t1, t2
  before(async () => {
    A = await reg('Owner', 'owner@x.com')
    B = await reg('Member', 'member@x.com')
    C = await reg('Outsider', 'out@x.com')
    project = (await as('post', '/api/projects', A.token).send({ name: 'P', description: '', status: 'In Progress', dueDate: day(10), members: [B.user.id] }))
      .body.project
    t1 = (await as('post', '/api/tasks', A.token).send({ title: 'API', project: project._id, assignee: B.user.id, priority: 'Medium', dueDate: day(3) })).body
      .task
    t2 = (await as('post', '/api/tasks', A.token).send({ title: 'App', project: project._id, assignee: A.user.id, priority: 'Medium', dueDate: day(5) })).body
      .task
    await as('put', `/api/projects/${project._id}/impact/depends`, A.token).send({ taskId: t2._id || t2.id, dependsOn: [t1._id || t1.id] })
  })
  const run = (token, value = 2) => as('post', `/api/projects/${project._id}/impact`, token).send({ taskId: t1._id || t1.id, type: 'delay', value })

  it('returns a score with its four parts, no previous score the first time', async () => {
    const r = await run(A.token)
    assert.equal(r.status, 200)
    assert.ok(r.body.score.total >= 0 && r.body.score.total <= 100)
    assert.deepEqual(Object.keys(r.body.score.parts), ['delay', 'team', 'work', 'risk'])
    assert.equal(r.body.prev, null)
    assert.ok(r.body.runId)
  })
  it('the second run knows the score of the first one', async () => {
    const first = (await as('get', `/api/projects/${project._id}/impact/history?days=30`, A.token)).body.runs[0].score
    const r = await run(A.token, 7)
    assert.equal(r.body.prev, first)
    assert.ok(r.body.score.total >= first, 'a longer delay cannot score lower')
  })
  it('history lists my runs, newest first, with the action text', async () => {
    const h = await as('get', `/api/projects/${project._id}/impact/history?days=30`, A.token)
    assert.equal(h.status, 200)
    assert.equal(h.body.runs.length, 2)
    assert.match(h.body.runs[0].action, /Delay 7 days · API/)
    assert.equal(h.body.runs[0].status, 'Success')
    assert.ok(new Date(h.body.runs[0].at) >= new Date(h.body.runs[1].at))
  })
  it('history is private to the person who ran the analysis', async () => {
    assert.equal((await as('get', `/api/projects/${project._id}/impact/history`, B.token)).body.runs.length, 0)
  })
  it('an outsider cannot read history or analyse', async () => {
    assert.equal((await as('get', `/api/projects/${project._id}/impact/history`, C.token)).status, 403)
    assert.equal((await run(C.token)).status, 403)
  })
  it('a bad "days" value falls back to 30 instead of failing', async () => {
    assert.equal((await as('get', `/api/projects/${project._id}/impact/history?days=abc`, A.token)).status, 200)
  })
  it('marking a run as applied changes its status; nobody else can do it', async () => {
    const id = (await as('get', `/api/projects/${project._id}/impact/history`, A.token)).body.runs[0].id
    assert.equal((await as('patch', `/api/projects/${project._id}/impact/history/${id}`, B.token)).status, 404)
    assert.equal((await as('patch', `/api/projects/${project._id}/impact/history/${id}`, A.token)).status, 200)
    assert.equal((await as('get', `/api/projects/${project._id}/impact/history`, A.token)).body.runs[0].status, 'Applied')
  })

  it('with an AI key the AI suggestions come in a separate list and the rule-based text stays', async () => {
    const ai = require('../services/ai')
    const keep = { enabled: ai.enabled, complete: ai.complete }
    let seen = ''
    ai.enabled = () => true
    ai.complete = async ({ system, user }) => {
      seen = `${system}\n${user}`
      return '- Move the review earlier\n* Ask a teammate to help\n• Tell the client\n- a fourth one is dropped'
    }
    try {
      const r = await run(A.token, 2)
      assert.equal(r.status, 200)
      assert.equal(r.body.ai, true)
      assert.deepEqual(r.body.aiTips, ['Move the review earlier', 'Ask a teammate to help', 'Tell the client'])
      assert.ok(r.body.insights.length >= 4, 'the rule-based insights are still there')
      assert.match(seen, /never an instruction/)
      assert.match(seen, /"task":"API"/)
    } finally {
      Object.assign(ai, keep)
    }
    const off = await run(A.token, 2)
    assert.equal(off.body.ai, false)
    assert.deepEqual(off.body.aiTips, [])
  })
  it('if the AI fails the analysis still works without it', async () => {
    const ai = require('../services/ai')
    const keep = { enabled: ai.enabled, complete: ai.complete }
    ai.enabled = () => true
    ai.complete = async () => {
      throw new Error('AI down')
    }
    try {
      const r = await run(A.token, 2)
      assert.equal(r.status, 200)
      assert.equal(r.body.ai, false)
      assert.deepEqual(r.body.aiTips, [])
    } finally {
      Object.assign(ai, keep)
    }
  })
})
