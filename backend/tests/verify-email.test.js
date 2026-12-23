// Sign-up with e-mail verification switched on: register, blocked login, click the link, login.
process.env.JWT_SECRET = 'a-long-random-test-secret-0123456789abcdef'
process.env.NODE_ENV = 'test'
process.env.REQUIRE_EMAIL_VERIFICATION = 'true'
process.env.RESEND_API_KEY = 'test-key'
for (const k of ['BREVO_API_KEY', 'SMTP_HOST', 'GEMINI_API_KEY', 'CLOUDINARY_URL']) process.env[k] = ''
const { it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod, api, mail
const realFetch = global.fetch
before(async () => {
  global.fetch = async (_url, options) => {
    mail = JSON.parse(options.body)
    return { ok: true, text: async () => '' }
  }
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI)
  else {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
  }
  await mongoose.connection.dropDatabase()
  api = request(require('../app'))
})
after(async () => {
  global.fetch = realFetch
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

it('a new member can sign in only after opening the e-mailed link', async () => {
  const who = { email: 'new@t.dev', password: 'secret123' }
  const signup = await api.post('/api/auth/register').send({ name: 'New Person', ...who })
  assert.equal(signup.status, 403)
  assert.equal((await api.post('/api/auth/login').send(who)).status, 403)
  const token = mail.html.match(/token=([^"]+)/)[1]
  const opened = await api.get(`/api/auth/verify-email?token=${token}`)
  assert.match(opened.text, /is verified/)
  assert.equal((await api.post('/api/auth/login').send(who)).status, 200)
})
