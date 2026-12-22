const { test, before, after } = require('node:test')
const assert = require('node:assert')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
delete process.env.GEMINI_API_KEY
const warnings = []
process.on('warning', (w) => warnings.push(`${w.name}: ${w.message}`))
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
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  })
  return { ...(await r.json()), code: r.status }
}

// Regression: saving an older-format automation used the deprecated Mongoose `new` option and printed a warning on every save.
test('saving an automation does not trigger a Mongoose deprecation warning', async () => {
  const token = (await call(null, 'POST', '/auth/register', { name: 'Dev One', email: 'dev@t.com', password: 'Passw0rd!23' })).token
  const pid = (await call(token, 'POST', '/projects', { name: 'Warn check' })).project._id
  const made = await call(token, 'POST', `/projects/${pid}/workflows`, { name: 'Rule', enabled: false, titleHas: 'bug' })
  assert.equal(made.code, 200)
  const saved = await call(token, 'POST', `/projects/${pid}/workflows`, { _id: made._id, name: 'Rule renamed', enabled: false })
  assert.equal(saved.code, 200)
  assert.equal(saved.name, 'Rule renamed', 'the updated automation is returned, not the old one')
  await new Promise((r) => setTimeout(r, 100)) // Node reports warnings on the next tick
  assert.deepEqual(
    warnings.filter((w) => /deprecat/i.test(w)),
    []
  )
})
