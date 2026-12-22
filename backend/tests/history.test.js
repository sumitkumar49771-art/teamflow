const { test, before, after } = require('node:test')
const assert = require('node:assert')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
process.env.GEMINI_API_KEY = ''
const app = require('../app')
const ai = require('../services/ai')
const snapshots = require('../utils/riskSnapshots')
const RiskSnapshot = require('../models/RiskSnapshot')
const Project = require('../models/Project')
const Task = require('../models/Task')
let db, srv, base, token, pid
const call = async (method, url, body) => {
  const r = await fetch(base + url, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  })
  return { ...(await r.json()), code: r.status }
}
before(async () => {
  db = await MongoMemoryServer.create()
  await mongoose.connect(db.getUri())
  await RiskSnapshot.init()
  srv = app.listen(0)
  base = `http://localhost:${srv.address().port}/api`
  token = (await call('POST', '/auth/register', { name: 'Aman', email: 'aman@t.com', password: 'Passw0rd!23' })).token
  const p = await call('POST', '/projects', { name: 'Apollo' })
  pid = p._id || p.id || p.project?._id
  await call('POST', '/tasks', { title: 'Fix login', project: pid, dueDate: '2020-01-01', priority: 'High' })
})
after(async () => {
  srv.close()
  await mongoose.disconnect()
  await db.stop()
})

test('project summary returns the sources it was given', async () => {
  const real = ai.complete
  let sent
  ai.complete = async ({ user }) => {
    sent = user
    return '- one overdue task [1]'
  }
  try {
    const r = await call('POST', '/brain/summary', { project: pid })
    assert.equal(r.code, 200)
    assert.deepEqual(
      r.sources.map((s) => [s.n, s.kind]),
      [[1, 'live']]
    )
    assert.match(r.sources[0].snippet, /PROJECT Apollo/)
    assert.match(sent, /\[1\] Apollo: live project data/)
  } finally {
    ai.complete = real
  }
})

test('saved risk history does not change when tasks are deleted', async () => {
  const then = Date.now() - 7 * 864e5
  await Project.collection.updateMany({}, { $set: { createdAt: new Date(then - 864e5) } })
  await Task.collection.updateMany({}, { $set: { createdAt: new Date(then - 864e5) } })
  await snapshots.recordAll(then)
  await snapshots.recordAll(then) // same day twice = one row
  assert.equal(await RiskSnapshot.countDocuments({ day: { $lt: new Date(Date.now() - 864e5) } }), 1)
  const pick = (r) => r.points.at(-2)
  const before = pick(await call('GET', '/analytics/risk-history'))
  assert.ok(!('estimated' in before)) // only saved rows, nothing is worked out
  assert.ok(before.score > 0)
  await Task.deleteMany({})
  assert.deepEqual(pick(await call('GET', '/analytics/risk-history')), before)
  const old = (await call('GET', '/analytics/risk-history')).points[0]
  assert.equal(old.score, null)
})
