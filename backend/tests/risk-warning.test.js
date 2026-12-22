// End-to-end: real server + database. Covers the Risk Predictor recommendations, the manual early warning and the automatic "risk rose" alert.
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
const U = {}
const DAY = 864e5
const as = (m, p, t) => api[m](p).set('Authorization', `Bearer ${t}`)
const reg = async (name, email) => (await api.post('/api/auth/register').send({ name, email, password: 'secret123' })).body
const regAdmin = async (name, email) =>
  (await api.post('/api/auth/admin/register').send({ name, email, password: 'secret123', adminCode: process.env.ADMIN_CODE })).body
const ago = (d) => new Date(Date.now() - d * DAY)

// 12 tasks for member B: 3 overdue, 7 open and on time, 2 finished lately -> a Medium risk score (about 54)
async function seed(name, owner, members) {
  const Project = mongoose.model('Project'),
    Task = mongoose.model('Task')
  const p = await Project.create({ name, owner, members, dueDate: ago(-30), createdAt: ago(60) })
  const base = { project: p._id, createdBy: owner, assignee: U.B.user.id, createdAt: ago(20), updatedAt: ago(20) }
  const rows = [
    ...Array.from({ length: 3 }, (_, i) => ({ ...base, title: `Late ${i}`, dueDate: ago(3) })),
    ...Array.from({ length: 7 }, (_, i) => ({ ...base, title: `Later ${i}`, dueDate: ago(-10) })),
    ...Array.from({ length: 2 }, (_, i) => ({ ...base, title: `Done ${i}`, status: 'Done', completedAt: ago(2), dueDate: ago(-10) })),
  ]
  for (const t of rows) await Task.create(t)
  return p
}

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
  U.A = await regAdmin('Rohit Sharma', 'rohit@w.com')
  U.B = await reg('Priya Singh', 'priya@w.com')
  U.C = await reg('Amit Kumar', 'amit@w.com')
  U.D = await reg('Outsider', 'out@w.com')
})
after(async () => {
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('Risk Predictor recommendations and early warning', () => {
  let P
  it('the risk page lists real critical-deadline and affected tasks, and says who can send a warning', async () => {
    P = await seed('Mobile App', U.A.user.id, [U.B.user.id])
    const r = (await as('get', `/api/projects/${P._id}/risk`, U.B.token)).body
    assert.equal(r.level, 'Medium')
    assert.equal(r.recs.deadline.total, 3)
    assert.ok(r.recs.deadline.items.every((x) => x.overdue && x.assignee === 'Priya Singh'))
    assert.equal(r.recs.affected.total, 3)
    const today = r.trend.at(-1) // today's saved record is the newest Risk History row
    assert.equal(today.level, 'Medium')
    assert.equal(today.score, r.score)
    assert.ok(today.top && today.top.value > 0)
    // B has 10 open tasks, the team (owner + B) averages 5: B is overloaded and three unstarted tasks are suggested for the owner
    assert.equal(r.recs.overloaded.length, 1)
    const o = r.recs.overloaded[0]
    assert.equal(o.name, 'Priya Singh')
    assert.equal(o.open, 10)
    assert.equal(o.move.length, 3)
    assert.ok(o.move.every((m) => m.to.name === 'Rohit Sharma'))
    assert.equal(r.warning.canSend, true) // B is a member, the owner is the project manager
    assert.equal((await as('get', `/api/projects/${P._id}/risk`, U.A.token)).body.warning.canSend, false)
    assert.equal((await as('get', `/api/projects/${P._id}/risk`, U.D.token)).status, 403) // not in the project
  })

  it('a member can warn the project manager once a day; the manager cannot warn themselves', async () => {
    const N = mongoose.model('Notification')
    const ok = await as('post', `/api/projects/${P._id}/risk/warn`, U.B.token)
    assert.equal(ok.status, 200)
    assert.equal(ok.body.sent, true)
    const n = await N.findOne({ user: U.A.user.id, text: /^Early warning for "Mobile App"/ }).lean()
    assert.ok(n)
    assert.equal(n.type, 'risk')
    assert.equal(n.title, 'Early Warning')
    assert.equal(n.link, `/projects/${P._id}`)
    assert.match(n.text, /risk is Medium \(\d+%\)/)
    assert.match(n.text, /Sent by Priya Singh/)
    assert.equal((await as('post', `/api/projects/${P._id}/risk/warn`, U.B.token)).status, 429) // not again today
    assert.equal((await as('post', `/api/projects/${P._id}/risk/warn`, U.A.token)).status, 400) // the owner is the project manager
    assert.equal((await as('post', `/api/projects/${P._id}/risk/warn`, U.D.token)).status, 403)
  })

  it('a project with no tasks cannot be warned about (no data is not a risk)', async () => {
    const empty = await mongoose.model('Project').create({ name: 'Empty', owner: U.A.user.id, members: [U.B.user.id] })
    const r = await as('post', `/api/projects/${empty._id}/risk/warn`, U.B.token)
    assert.equal(r.status, 400)
    assert.match(r.body.message, /not enough task data/)
  })

  it('the scheduler warns the manager and admins when the saved score rose 15+ points in a week, and only then', async () => {
    const N = mongoose.model('Notification'),
      Snap = mongoose.model('RiskSnapshot')
    const alerts = require('../services/alerts')
    const p2 = await seed('Rise Project', U.C.user.id, [U.B.user.id]) // manager = C, an admin (A) also exists
    const day = new Date(Math.floor((Date.now() - 7 * DAY) / DAY) * DAY)
    await Snap.create({ project: p2._id, day, score: 20, level: 'Low' })
    await alerts.riskScan()
    await alerts.riskScan()
    const rows = await N.find({ type: 'risk', text: /^Early warning: project "Rise Project" risk rose/ }).lean()
    assert.deepEqual(rows.map((x) => String(x.user)).sort(), [U.A.user.id, U.C.user.id].sort()) // manager and admin, once each, and not the member
    assert.ok(
      rows.every(
        (x) => x.title === 'Early Warning' && x.link === `/projects/${p2._id}` && /rose by \d+ points in a week \(20% → \d+%, now Medium\)/.test(x.text)
      )
    )
    // the first project has no saved score from a week ago, so there is nothing to compare: no rise alert, and nothing invented
    assert.equal(await N.countDocuments({ text: /^Early warning: project "Mobile App"/ }), 0)
  })
})
