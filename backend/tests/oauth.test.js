// Google / GitHub sign-in: off without keys; state check; verified e-mail only; admins refused. The providers are faked.
process.env.JWT_SECRET = 'test-secret'
process.env.NODE_ENV = 'test'
process.env.CLIENT_URL = 'http://client.test'
for (const k of [
  'GEMINI_API_KEY',
  'CLOUDINARY_URL',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
])
  process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod, server, api, User
const realFetch = globalThis.fetch
const cookieOf = (res, n) => (res.headers['set-cookie'] || []).find((c) => c.startsWith(`${n}=`))
const fakeGoogle = (profile) => {
  globalThis.fetch = async (url) => ({ ok: true, json: async () => (String(url).includes('token') ? { access_token: 'x' } : profile) })
}
const login = async () => {
  // start the flow, return the state cookie + state
  const s = await api.get('/api/auth/oauth/google')
  const state = new URL(s.headers.location).searchParams.get('state')
  return { state, cookie: cookieOf(s, 'tf_oauth').split(';')[0] }
}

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
  globalThis.fetch = realFetch
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('oauth', () => {
  it('is off without keys', async () => {
    assert.deepEqual((await api.get('/api/auth/providers')).body, { google: false, github: false })
    const r = await api.get('/api/auth/oauth/google')
    assert.match(r.headers.location, /oauth_error/)
  })
  it('turns on with keys and starts with a state', async () => {
    process.env.GOOGLE_CLIENT_ID = 'id'
    process.env.GOOGLE_CLIENT_SECRET = 'sec'
    assert.equal((await api.get('/api/auth/providers')).body.google, true)
    const r = await api.get('/api/auth/oauth/google')
    const u = new URL(r.headers.location)
    assert.equal(u.host, 'accounts.google.com')
    assert.ok(u.searchParams.get('state'))
    assert.match(cookieOf(r, 'tf_oauth'), /HttpOnly/i)
    assert.match(u.searchParams.get('redirect_uri'), /\/api\/auth\/oauth\/google\/callback$/)
  })
  it('refuses a wrong state', async () => {
    const { cookie } = await login()
    const r = await api.get('/api/auth/oauth/google/callback?code=abc&state=forged').set('Cookie', cookie)
    assert.match(r.headers.location, /oauth_error/)
    assert.ok(!cookieOf(r, 'tf_session'))
  })
  it('creates a member for a verified e-mail and signs in', async () => {
    fakeGoogle({ email: 'New.Person@test.dev', email_verified: true, name: 'New Person' })
    const { state, cookie } = await login()
    const r = await api.get(`/api/auth/oauth/google/callback?code=abc&state=${state}`).set('Cookie', cookie)
    assert.match(r.headers.location, /oauth=1/)
    assert.ok(cookieOf(r, 'tf_session'))
    const u = await User.findOne({ email: 'new.person@test.dev' })
    assert.equal(u.role, 'member')
  })
  it('refuses an unverified e-mail and never signs in an admin', async () => {
    fakeGoogle({ email: 'x@test.dev', email_verified: false, name: 'X' })
    let l = await login()
    let r = await api.get(`/api/auth/oauth/google/callback?code=abc&state=${l.state}`).set('Cookie', l.cookie)
    assert.match(r.headers.location, /oauth_error/)
    assert.ok(!cookieOf(r, 'tf_session'))
    await User.create({ name: 'Boss', email: 'boss@test.dev', password: 'secret123', role: 'admin' })
    fakeGoogle({ email: 'boss@test.dev', email_verified: true, name: 'Boss' })
    l = await login()
    r = await api.get(`/api/auth/oauth/google/callback?code=abc&state=${l.state}`).set('Cookie', l.cookie)
    assert.match(r.headers.location, /oauth_error/)
    assert.ok(!cookieOf(r, 'tf_session'))
  })
})
