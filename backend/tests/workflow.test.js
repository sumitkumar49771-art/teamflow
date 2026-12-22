const { test, before, after } = require('node:test')
const assert = require('node:assert')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
const app = require('../app')
let db, srv, base
before(async () => {
  db = await MongoMemoryServer.create()
  await mongoose.connect(db.getUri())
  srv = app.listen(0)
  base = `http://localhost:${srv.address().port}/api`
})
after(async () => {
  srv.close()
  await mongoose.disconnect()
  await db.stop()
})
const call = async (token, method, url, body) => {
  const r = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  return { code: r.status, data: await r.json() }
}

test('workflow: done task creates the next one, only once; outsiders are blocked', async () => {
  const reg = async (name) => (await call(null, 'POST', '/auth/register', { name, email: `${name}@t.com`, password: 'Passw0rd!23' })).data.token
  const owner = await reg('owner'),
    outsider = await reg('outsider')
  const Project = require('../models/Project'),
    User = require('../models/User'),
    Task = require('../models/Task')
  const me = await User.findOne({ email: 'owner@t.com' })
  const p = await Project.create({ name: 'P', owner: me._id })
  const url = `/projects/${p.id}/workflows`
  const rule = { name: 'Next', enabled: true, taskTitle: 'Test it', assignee: me.id }
  assert.equal((await call(outsider, 'POST', url, rule)).code, 403)
  assert.equal((await call(owner, 'POST', url, rule)).code, 200)
  const t = await Task.create({ title: 'Build', project: p._id, createdBy: me._id })
  for (const status of ['Done', 'To Do', 'Done']) assert.equal((await call(owner, 'PATCH', `/tasks/${t.id}`, { status })).code, 200)
  assert.equal(await Task.countDocuments({ title: 'Test it' }), 1)
})
