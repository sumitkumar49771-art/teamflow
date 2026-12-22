// Login cookie: the token lives in an httpOnly cookie, scripts can still use Bearer, and other websites cannot ride on the cookie.
process.env.JWT_SECRET = 'test-secret'
process.env.NODE_ENV = 'test'
for (const k of ['GEMINI_API_KEY', 'CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const request = require('supertest')
const { io: Client } = require('socket.io-client')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod, server, api, port
const H = { 'X-Requested-With': 'teamflow' } // what our website adds to every request
const cookieOf = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('tf_session='))
const pair = (c) => c.split(';')[0] // "tf_session=<token>"
const connect = (opts) =>
  new Promise((res, rej) => {
    const s = Client(`http://localhost:${port}`, { reconnection: false, ...opts })
    s.on('connect', () => res(s))
    s.on('connect_error', rej)
  })

before(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI)
  else {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
  }
  await mongoose.connection.dropDatabase()
  server = require('../server')
  api = request(require('../app'))
  await new Promise((r) => server.listen(0, r))
  port = server.address().port
})
after(async () => {
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('cookie login', () => {
  let cookie, token
  it('sign-up sets an httpOnly, SameSite=Lax cookie', async () => {
    const r = await api.post('/api/auth/register').send({ name: 'Cora', email: 'cora@test.dev', password: 'secret123' })
    assert.equal(r.status, 201)
    const c = cookieOf(r)
    assert.ok(c, 'cookie is set')
    assert.match(c, /HttpOnly/i)
    assert.match(c, /SameSite=Lax/i)
    assert.match(c, /Path=\//)
    assert.doesNotMatch(c, /Secure/i) // tests run over plain http
    cookie = pair(c)
    token = r.body.token
  })
  it('the cookie alone signs you in for reading', async () => {
    const r = await api.get('/api/auth/me').set('Cookie', cookie)
    assert.equal(r.status, 200)
    assert.equal(r.body.user.email, 'cora@test.dev')
  })
  it('a Bearer token still works (scripts, older tabs)', async () => {
    assert.equal((await api.get('/api/auth/me').set('Authorization', `Bearer ${token}`)).status, 200)
  })
  it('no cookie and no token: 401', async () => assert.equal((await api.get('/api/auth/me')).status, 401))
  it('a change made only with the cookie is refused without our header (cross-site request protection)', async () => {
    const r = await api.post('/api/auth/session').set('Cookie', cookie)
    assert.equal(r.status, 403)
    const ok = await api.post('/api/auth/session').set('Cookie', cookie).set(H)
    assert.equal(ok.status, 200)
    assert.ok(cookieOf(ok))
  })
  it('Bearer changes do not need the header', async () => {
    assert.equal((await api.post('/api/auth/session').set('Authorization', `Bearer ${token}`)).status, 200)
  })
  it('the cookie is Secure in production', async () => {
    process.env.NODE_ENV = 'production'
    try {
      const r = await api.post('/api/auth/login').send({ email: 'cora@test.dev', password: 'secret123' })
      assert.match(cookieOf(r), /Secure/i)
    } finally {
      process.env.NODE_ENV = 'test'
    }
  })
  it('sign-out clears the cookie, and needs our header', async () => {
    assert.equal((await api.post('/api/auth/logout')).status, 403)
    const r = await api.post('/api/auth/logout').set(H)
    assert.equal(r.status, 200)
    assert.match(cookieOf(r), /tf_session=;/)
    assert.match(cookieOf(r), /(Expires=Thu, 01 Jan 1970|Max-Age=0)/i)
  })
  it('changing the password gives this device a new cookie and ends the old login', async () => {
    const r = await api.patch('/api/users/me/password').set('Cookie', cookie).set(H).send({ current: 'secret123', next: 'newsecret456' })
    assert.equal(r.status, 200)
    const fresh = pair(cookieOf(r))
    assert.notEqual(fresh, cookie)
    assert.equal((await api.get('/api/auth/me').set('Cookie', fresh)).status, 200)
    assert.equal((await api.get('/api/auth/me').set('Cookie', cookie)).status, 401)
  })
})

describe('cookie login for the chat socket', () => {
  let cookie
  before(async () => {
    cookie = pair(cookieOf(await api.post('/api/auth/register').send({ name: 'Sam', email: 'sam@test.dev', password: 'secret123' })))
  })
  it('connects with the cookie alone', async () => {
    const s = await connect({ extraHeaders: { cookie } })
    assert.ok(s.connected)
    s.close()
  })
  it('accepts the cookie from our own address', async () => {
    const s = await connect({ extraHeaders: { cookie, origin: `http://localhost:${port}` } })
    assert.ok(s.connected)
    s.close()
  })
  it('refuses the cookie when the page comes from another website', async () => {
    await assert.rejects(connect({ extraHeaders: { cookie, origin: 'https://evil.example' } }), /Unauthorized/)
  })
  it('refuses a connection with no login at all', async () => {
    await assert.rejects(connect({}), /Unauthorized/)
  })
})
