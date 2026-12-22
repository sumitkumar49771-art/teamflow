const { test, before, after } = require('node:test')
const assert = require('node:assert')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
process.env.GEMINI_API_KEY = ''
const app = require('../app')
const User = require('../models/User')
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
const send = (token, method, url, body) =>
  fetch(base + url, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && !(body instanceof FormData) && { 'content-type': 'application/json' }) },
    body: body instanceof FormData ? body : body && JSON.stringify(body),
  })
const call = async (...a) => {
  const r = await send(...a)
  return { ...(await r.json()), code: r.status }
}
const reg = async (name) => (await call(null, 'POST', '/auth/register', { name, email: `${name}@t.com`, password: 'Passw0rd!23' })).token

test('original file, delay question, not-available and private history', async () => {
  const boss = await reg('boss')
  await User.updateOne({ email: 'boss@t.com' }, { role: 'admin' })
  const other = await reg('other')
  const p = await call(boss, 'POST', '/projects', { name: 'Apollo', dueDate: '2020-02-01' })
  const pid = p._id || p.id || p.project?._id
  await call(boss, 'POST', '/tasks', { title: 'Fix login', project: pid, dueDate: '2020-01-01' })
  const form = new FormData()
  form.append('title', 'Leave rule')
  form.append('project', pid)
  form.append('file', new Blob(['Employees get twelve casual leaves']), 'leave.txt')
  const doc = await call(boss, 'POST', '/brain', form)
  const file = await send(boss, 'GET', `/brain/${doc.id}/file`)
  assert.equal(await file.text(), 'Employees get twelve casual leaves')
  assert.equal((await send(other, 'GET', `/brain/${doc.id}/file`)).status, 404)
  const why = await call(boss, 'POST', '/brain/ask', { question: 'Apollo ki deadline delay kyun ho rahi hai?' })
  assert.match(why.answer, /deadline has passed/)
  assert.equal(why.sources.at(-1).kind, 'live')
  const none = await call(other, 'POST', '/brain/ask', { question: 'zebra migration' })
  assert.match(none.answer, /not available/)
  assert.equal(none.sources.length, 0)
  assert.equal((await call(boss, 'GET', '/brain/history')).items.length, 1)
  assert.equal((await call(other, 'GET', '/brain/history')).items[0].question, 'zebra migration')
  assert.equal((await call(boss, 'GET', '/brain?q=twelve')).items.length, 1)
  assert.equal((await call(boss, 'GET', '/brain?q=zebra')).items.length, 0)
})
