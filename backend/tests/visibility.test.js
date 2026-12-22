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

test('outsiders cannot read projects, tasks or comments; members and admins can', async () => {
  const reg = async (name) => (await call(null, 'POST', '/auth/register', { name, email: `${name}@t.com`, password: 'Passw0rd!23' })).data.token
  const owner = await reg('owner'),
    outsider = await reg('outsider'),
    boss = await reg('boss')
  await require('../models/User').updateOne({ email: 'boss@t.com' }, { role: 'admin' })
  const pid = (await call(owner, 'POST', '/projects', { name: 'Secret' })).data.project._id
  const tid = (await call(owner, 'POST', '/tasks', { title: 'Hidden', project: pid })).data.task._id
  for (const [who, sees] of [
    [owner, true],
    [boss, true],
    [outsider, false],
  ]) {
    assert.equal((await call(who, 'GET', '/projects')).data.projects.length, sees ? 1 : 0)
    assert.equal((await call(who, 'GET', '/tasks')).data.tasks.length, sees ? 1 : 0)
    assert.equal((await call(who, 'GET', `/tasks?project=${pid}`)).data.tasks.length, sees ? 1 : 0)
    for (const url of [`/projects/${pid}`, `/tasks/${tid}`, `/tasks/${tid}/comments`]) assert.equal((await call(who, 'GET', url)).code, sees ? 200 : 404, url)
  }
  assert.equal((await call(outsider, 'POST', `/tasks/${tid}/comments`, { text: 'hi' })).code, 404)
})
