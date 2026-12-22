const { test, before, after } = require('node:test')
const assert = require('node:assert')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
delete process.env.GEMINI_API_KEY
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
const call = async (token, method, url, body) => {
  const form = body instanceof FormData
  const r = await fetch(base + url, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(!form && body && { 'content-type': 'application/json' }) },
    body: form ? body : body && JSON.stringify(body),
  })
  return { ...(await r.json()), code: r.status }
}
const reg = async (name) => (await call(null, 'POST', '/auth/register', { name, email: `${name.toLowerCase()}@t.com`, password: 'Passw0rd!23' })).token

test('company brain: approval, access, live data, history', async () => {
  const boss = await reg('Boss')
  await User.updateOne({ email: 'boss@t.com' }, { role: 'admin' })
  const aman = await reg('Aman'),
    other = await reg('Other')
  const p = await call(aman, 'POST', '/projects', { name: 'Apollo' })
  const pid = p._id || p.id || p.project?._id
  await call(aman, 'POST', '/tasks', { title: 'Fix login', project: pid, dueDate: '2020-01-01' })
  const form = new FormData()
  form.append('title', 'Leave rule')
  form.append('project', pid)
  form.append('file', new Blob(['Employees get twelve casual leaves']), 'leave.txt')
  const made = await call(aman, 'POST', '/brain', form)
  assert.equal(made.code, 201)
  const ask = (t, extra) => call(t, 'POST', '/brain/ask', { question: 'casual leaves', ...extra })
  assert.equal((await ask(aman)).sources.length, 0, 'pending is not used')
  assert.equal((await call(aman, 'PATCH', `/brain/${made.id}/approve`)).code, 403)
  assert.equal((await call(boss, 'PATCH', `/brain/${made.id}/approve`)).code, 200)
  const mine = await ask(aman)
  assert.equal(mine.sources[0].title, 'Leave rule')
  assert.match(mine.answer, /Aman|closest/)
  assert.equal((await ask(other)).sources.length, 0, 'outsider sees nothing')
  assert.equal((await ask(other, { project: pid })).code, 403)
  assert.equal((await call(other, 'POST', '/brain/summary', { id: made.id })).code, 404)
  const live = await call(aman, 'POST', '/brain/ask', { question: 'overdue work', project: pid })
  assert.match(live.answer, /Fix login.*OVERDUE/)
  await call(aman, 'POST', '/tasks', { title: 'Loose job' })
  assert.match((await call(aman, 'POST', '/brain/ask', { question: 'my tasks' })).answer, /Loose job/)
  const d = new FormData()
  d.append('title', 'DB')
  d.append('text', 'MongoDB')
  const dec = await call(boss, 'POST', '/brain', d)
  assert.equal((await call(boss, 'PATCH', `/brain/${dec.id}`, { text: 'Postgres' })).code, 200)
  const list = await call(boss, 'GET', '/brain')
  assert.equal(list.items.find((i) => i._id === dec.id).history[0].text, 'MongoDB')
})
