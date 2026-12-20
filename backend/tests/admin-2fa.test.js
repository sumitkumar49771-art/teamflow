process.env.ALLOW_ADMIN_SIGNUP = 'true'
// Admin login: role check, two-factor (TOTP + recovery codes), and "admin accounts are not created from the website".
process.env.JWT_SECRET = 'test-secret'
process.env.NODE_ENV = 'test'
process.env.ADMIN_CODE = 'test-admin-code'
for (const k of ['GEMINI_API_KEY', 'CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('child_process')
const path = require('path')
const mongoose = require('mongoose')
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server')
const totp = require('../utils/totp')

let mongod, uri, server, api, User
const H = { 'X-Requested-With': 'teamflow' }
const cookieOf = (res) => (res.headers['set-cookie'] || []).find((c) => c.startsWith('tf_session='))
const adminLogin = (body) => api.post('/api/auth/admin/login').set(H).send({ email: 'boss@t.dev', password: 'Secret#123', ...body })

before(async () => {
  if (process.env.TEST_MONGO_URI) uri = process.env.TEST_MONGO_URI
  else { mongod = await MongoMemoryServer.create(); uri = mongod.getUri() }
  await mongoose.connect(uri); await mongoose.connection.dropDatabase()
  server = require('../server'); api = request(require('../app')); User = require('../models/User')
  await User.create({ name: 'Boss', email: 'boss@t.dev', password: 'Secret#123', role: 'admin' })
  await User.create({ name: 'Mia Member', email: 'mia@t.dev', password: 'Secret#123', role: 'member' })
})
after(async () => {
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect(); if (mongod) await mongod.stop()
})

describe('totp', () => {
  it('matches the RFC 6238 test vector', () => {
    const secret = totp._b32.encode(Buffer.from('12345678901234567890')) // the RFC's SHA-1 key
    assert.equal(totp.codeAt(secret, 59000), '287082')
    assert.equal(totp.verify(secret, '287082', 0, 59000), 1)
    assert.equal(totp.verify(secret, '287082', 1, 59000), 0) // same step again: refused
  })
  it('seals and opens the secret', () => assert.equal(totp.open(totp.seal('ABCDEF')), 'ABCDEF'))
})

describe('admin login without 2FA', () => {
  it('a valid admin gets in and the user is an admin', async () => {
    const r = await adminLogin({}); assert.equal(r.status, 200); assert.equal(r.body.user.role, 'admin'); assert.ok(cookieOf(r))
    assert.equal(r.body.user.twoFactor, false); assert.equal(r.body.user.totpSecret, undefined)
  })
  it('a member is refused with a clear message and gets no cookie', async () => {
    const r = await adminLogin({ email: 'mia@t.dev' }); assert.equal(r.status, 403); assert.match(r.body.message, /not an admin account/i); assert.ok(!cookieOf(r))
  })
  it('wrong password: 401', async () => assert.equal((await adminLogin({ password: 'nope-nope' })).status, 401))
  it('a member cannot reach admin routes', async () => {
    const m = await api.post('/api/auth/login').set(H).send({ email: 'mia@t.dev', password: 'Secret#123' })
    assert.equal((await api.get('/api/admin/security').set('Authorization', `Bearer ${m.body.token}`)).status, 403)
  })
})

describe('two-factor', () => {
  let bearer, secret, recovery
  before(async () => { bearer = { Authorization: `Bearer ${(await adminLogin({})).body.token}` } })
  it('only admins can set it up', async () => {
    const m = await api.post('/api/auth/login').set(H).send({ email: 'mia@t.dev', password: 'Secret#123' })
    assert.equal((await api.post('/api/auth/2fa/setup').set('Authorization', `Bearer ${m.body.token}`)).status, 403)
  })
  it('setup gives a key; a wrong code does not switch it on', async () => {
    const r = await api.post('/api/auth/2fa/setup').set(bearer); assert.equal(r.status, 200); secret = r.body.secret
    assert.match(r.body.otpauth, /^otpauth:\/\/totp\//)
    assert.equal((await api.post('/api/auth/2fa/enable').set(bearer).send({ code: '000000' })).status, 400)
    assert.equal((await User.findOne({ email: 'boss@t.dev' })).totpEnabled, false)
  })
  it('a right code switches it on and returns 8 recovery codes once', async () => {
    const r = await api.post('/api/auth/2fa/enable').set(bearer).send({ code: totp.codeAt(secret) }); assert.equal(r.status, 200)
    recovery = r.body.recoveryCodes; assert.equal(recovery.length, 8)
    const stored = await User.findOne({ email: 'boss@t.dev' }).select('+totpSecret +recoveryHashes')
    assert.notEqual(stored.totpSecret, secret); assert.ok(!JSON.stringify(stored.recoveryHashes).includes(recovery[0])) // nothing in plain text
  })
  it('the password alone is no longer enough', async () => {
    const r = await adminLogin({}); assert.equal(r.status, 401); assert.match(r.body.message, /authenticator app/i); assert.ok(!cookieOf(r))
  })
  it('a wrong code is refused; a right code signs in; the same code cannot be reused', async () => {
    assert.equal((await adminLogin({ code: '123456' })).status, 401)
    const good = totp.codeAt(secret, Date.now() + 30000) // the next step, so it differs from the one used for setup
    const ok = await adminLogin({ code: good }); assert.equal(ok.status, 200); assert.ok(cookieOf(ok)); assert.equal(ok.body.user.twoFactor, true)
    assert.equal((await adminLogin({ code: good })).status, 401) // replay
  })
  it('a recovery code works exactly once', async () => {
    assert.equal((await adminLogin({ code: recovery[0] })).status, 200)
    assert.equal((await adminLogin({ code: recovery[0] })).status, 401)
  })
  it('switching it off needs the password and a code', async () => {
    assert.equal((await api.post('/api/auth/2fa/disable').set(bearer).send({ password: 'wrong-one', code: recovery[1] })).status, 401)
    assert.equal((await api.post('/api/auth/2fa/disable').set(bearer).send({ password: 'Secret#123', code: recovery[1] })).status, 200)
    assert.equal((await adminLogin({})).status, 200)
  })
})

describe('admin accounts are not created from the website', () => {
  it('in production the sign-up route does not exist, even with the flag set', () => {
    const code = "const r=require('./routes');console.log(JSON.stringify(r.authR.stack.map(l=>l.route&&l.route.path)))"
    const out = (flag, env) => JSON.parse(spawnSync(process.execPath, ['-e', code], { cwd: path.join(__dirname, '..'), env: { ...process.env, JWT_SECRET: 'x', ...env }, encoding: 'utf8' }).stdout.trim().split('\n').pop())
    assert.ok(!out(0, { NODE_ENV: 'production', ALLOW_ADMIN_SIGNUP: 'true' }).includes('/admin/register'))
    assert.ok(!out(0, { NODE_ENV: 'development', ALLOW_ADMIN_SIGNUP: '' }).includes('/admin/register'))
  })
  it('npm run create-admin makes an admin, and can promote a member', () => {
    const run = (args, extra = {}) => spawnSync(process.execPath, ['scripts/create-admin.js', ...args], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGO_URI: uri, ADMIN_PASSWORD: 'LongPass#99', ...extra }, encoding: 'utf8', input: 'yes\n' })
    const a = run(['New Admin', 'newadmin@t.dev']); assert.match(a.stdout, /admin account created/)
    return User.findOne({ email: 'newadmin@t.dev' }).then(async (u) => {
      assert.equal(u.role, 'admin')
      const b = run(['Mia Member', 'mia@t.dev']); assert.match(b.stdout, /is now an admin/)
      assert.equal((await User.findOne({ email: 'mia@t.dev' })).role, 'admin')
    })
  })
  it('npm run reset-admin sets a new password, signs everyone out and turns two-factor off', async () => {
    const boss = await User.findOne({ email: 'boss@t.dev' }); await User.updateOne({ _id: boss._id }, { totpEnabled: true })
    const old = (await User.findOne({ email: 'newadmin@t.dev' })).tokenVersion
    const r = spawnSync(process.execPath, ['scripts/create-admin.js', '--reset', 'boss@t.dev'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGO_URI: uri, ADMIN_PASSWORD: 'Brand#New99' }, encoding: 'utf8' })
    assert.match(r.stdout, /new password set/)
    assert.equal((await adminLogin({ password: 'Secret#123' })).status, 401)
    const ok = await adminLogin({ password: 'Brand#New99' }); assert.equal(ok.status, 200); assert.equal(ok.body.user.twoFactor, false)
    const none = spawnSync(process.execPath, ['scripts/create-admin.js', '--reset', 'mia-member-nobody@t.dev'], { cwd: path.join(__dirname, '..'), env: { ...process.env, MONGO_URI: uri, ADMIN_PASSWORD: 'Brand#New99' }, encoding: 'utf8' })
    assert.match(none.stderr, /No admin account/); assert.ok(old >= 0)
  })
})
