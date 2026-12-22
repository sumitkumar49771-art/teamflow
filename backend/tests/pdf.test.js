const { test, before, after } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
delete process.env.GEMINI_API_KEY
const app = require('../app')
const Knowledge = require('../models/Knowledge')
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
const pdf = fs.readFileSync(path.join(__dirname, 'fixtures', 'policy.pdf')) // 3 pages; page 2 is the leave policy
const upload = (token, bytes, name = 'policy.pdf', extra = {}) => {
  const f = new FormData()
  f.append('title', name)
  f.append('file', new Blob([bytes]), name)
  for (const [k, v] of Object.entries(extra)) f.append(k, v)
  return call(token, 'POST', '/brain', f)
}

// Regression: a small PDF used to fail with "Could not read this file" on the first uploads after a server start.
test('brain: a small PDF uploads every time, and keeps its page numbers', async () => {
  const token = await reg('Pia')
  for (let i = 1; i <= 4; i++) assert.equal((await upload(token, pdf, `policy-${i}.pdf`, { force: '1' })).code, 201, `upload #${i} must be accepted`) // the same file four times on purpose: confirmed, so not a duplicate warning
  const doc = await Knowledge.findOne({ title: 'policy-1.pdf' }).lean()
  const pages = doc.chunks.map((c) => c.page)
  assert.deepEqual(pages, [1, 2, 3], 'one chunk per page, numbered from 1')
  assert.match(doc.chunks[1].text, /twelve casual leaves/, 'page 2 holds the leave policy')
})

test('brain: a file that is not a real PDF is still rejected with a clear message', async () => {
  const token = await reg('Quin')
  const r = await upload(token, Buffer.from('this is not a pdf at all'), 'fake.pdf')
  assert.equal(r.code, 400)
  assert.match(r.message, /Could not read this file/)
})
