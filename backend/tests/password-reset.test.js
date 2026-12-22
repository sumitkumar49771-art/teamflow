// Forgot / reset password and "Remember me".
process.env.JWT_SECRET = 'test-secret'
process.env.NODE_ENV = 'test'
for (const k of ['GEMINI_API_KEY', 'CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'SMTP_HOST', 'RESEND_API_KEY'])
  process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('crypto')
const mongoose = require('mongoose')
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod, server, api, User
const H = { 'X-Requested-With': 'teamflow' }
const cookieOf = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('tf_session='))

before(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI)
  else {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
  }
  await mongoose.connection.dropDatabase()
  server = require('../server')
  api = request(require('../app'))
  User = require('../models/User')
})
after(async () => {
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('remember me', () => {
  it('on: persistent cookie; off: session cookie', async () => {
    await api.post('/api/auth/register').send({ name: 'Rita', email: 'rita@test.dev', password: 'secret123' })
    const on = await api.post('/api/auth/login').set(H).send({ email: 'rita@test.dev', password: 'secret123', remember: true })
    assert.match(cookieOf(on), /Max-Age=|Expires=/i)
    const off = await api.post('/api/auth/login').set(H).send({ email: 'rita@test.dev', password: 'secret123', remember: false })
    assert.doesNotMatch(cookieOf(off), /Max-Age=|Expires=/i)
  })
})

describe('forgot / reset password', () => {
  it('gives the same answer for unknown and known e-mails', async () => {
    const a = await api.post('/api/auth/forgot-password').send({ email: 'nobody@test.dev' })
    const b = await api.post('/api/auth/forgot-password').send({ email: 'rita@test.dev' })
    assert.equal(a.status, 200)
    assert.equal(b.status, 200)
    assert.equal(a.body.message, b.body.message)
  })
  it('a token works once; the old password and old sign-ins stop working', async () => {
    const old = await api.post('/api/auth/login').set(H).send({ email: 'rita@test.dev', password: 'secret123' })
    const token = crypto.randomBytes(32).toString('hex')
    await User.updateOne(
      { email: 'rita@test.dev' },
      { resetTokenHash: crypto.createHash('sha256').update(token).digest('hex'), resetExpires: new Date(Date.now() + 60000) }
    )
    const bad = await api.post('/api/auth/reset-password').send({ email: 'rita@test.dev', token: 'a'.repeat(64), password: 'newpass123' })
    assert.equal(bad.status, 400)
    const ok = await api.post('/api/auth/reset-password').send({ email: 'rita@test.dev', token, password: 'newpass123' })
    assert.equal(ok.status, 200)
    assert.equal((await api.post('/api/auth/reset-password').send({ email: 'rita@test.dev', token, password: 'another123' })).status, 400) // used once
    assert.equal((await api.post('/api/auth/login').set(H).send({ email: 'rita@test.dev', password: 'secret123' })).status, 401)
    assert.equal((await api.post('/api/auth/login').set(H).send({ email: 'rita@test.dev', password: 'newpass123' })).status, 200)
    assert.equal((await api.get('/api/auth/me').set('Authorization', `Bearer ${old.body.token}`)).status, 401) // signed out everywhere
  })
  it('an expired token is refused', async () => {
    const token = crypto.randomBytes(32).toString('hex')
    await User.updateOne(
      { email: 'rita@test.dev' },
      { resetTokenHash: crypto.createHash('sha256').update(token).digest('hex'), resetExpires: new Date(Date.now() - 1000) }
    )
    assert.equal((await api.post('/api/auth/reset-password').send({ email: 'rita@test.dev', token, password: 'newpass456' })).status, 400)
  })
})
