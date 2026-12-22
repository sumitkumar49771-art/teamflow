// End-to-end: real server + database. Covers the sign-out row in the Audit Trail and the automatic admin alert for suspicious activity.
process.env.JWT_SECRET = 'a-long-random-test-secret-0123456789abcdef'
process.env.ADMIN_CODE = 'test-admin-code'
process.env.NODE_ENV = 'test'
process.env.GITHUB_REPO = ''
for (const k of ['GEMINI_API_KEY', 'CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const request = require('supertest')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod, api, admin, member
const bearer = (t) => ({ Authorization: `Bearer ${t}` })
const reg = async (path, body) => (await api.post(path).send({ password: 'secret123', ...body })).body
const waitFor = async (fn) => {
  for (let i = 0; i < 40; i++) {
    const v = await fn()
    if (v) return v
    await new Promise((r) => setTimeout(r, 50))
  }
  return fn()
}

before(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI)
  else {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
  }
  await mongoose.connection.dropDatabase()
  api = request(require('../app'))
  admin = await reg('/api/auth/admin/register', { name: 'Ada Admin', email: 'ada@t.dev', adminCode: 'test-admin-code' })
  member = await reg('/api/auth/register', { name: 'Mia Member', email: 'mia@t.dev' })
})
after(async () => {
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('sign-out is recorded', () => {
  it('writes a "Signed out" row for the person who signed out', async () => {
    const { CSRF_HEADER, CSRF_VALUE } = require('../utils/http')
    const res = await api.post('/api/auth/logout').set(bearer(member.token)).set(CSRF_HEADER, CSRF_VALUE)
    assert.equal(res.status, 200)
    const rows = await waitFor(async () => {
      const r = (await api.get('/api/audit?days=1&limit=100').set(bearer(member.token))).body.rows
      return r.find((x) => x.action === 'Signed out') && r
    })
    const mine = rows.find((x) => x.action === 'Signed out')
    assert.ok(mine, 'the member sees their own sign-out')
    assert.equal(mine.user, 'Mia Member')
    assert.ok(mine.ip, 'a person sees the IP of their own action')
  })
  it('still signs out, and writes nothing, when the token is not valid', async () => {
    const { CSRF_HEADER, CSRF_VALUE } = require('../utils/http')
    const before = await mongoose.model('AuditLog').countDocuments({ action: 'Signed out' })
    const res = await api.post('/api/auth/logout').set('Authorization', 'Bearer not-a-real-token').set(CSRF_HEADER, CSRF_VALUE)
    assert.equal(res.status, 200)
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(await mongoose.model('AuditLog').countDocuments({ action: 'Signed out' }), before)
  })
})

describe('suspicious activity alerts the admins', () => {
  it('sends one alert for 5 failed logins from one address, and does not repeat it', async () => {
    const AuditLog = mongoose.model('AuditLog'),
      Notification = mongoose.model('Notification')
    const now = Date.now()
    for (let i = 0; i < 6; i++)
      await AuditLog.create({ at: new Date(now - i * 60e3), action: 'Failed login', module: 'Security', userName: `x${i}@t.dev`, ip: '203.0.113.9' })
    const alerts = require('../services/alerts')
    await alerts.securityScan(now)
    await alerts.securityScan(now + 60e3)
    const got = await Notification.find({ user: admin.user.id, text: /^Security alert: repeated failed logins from 203\.0\.113\.9/ }).lean()
    assert.equal(got.length, 1, 'announced once, not on every pass')
    assert.equal(got[0].title, 'Security Alert')
    assert.equal(await Notification.countDocuments({ user: member.user.id, text: /^Security alert/ }), 0, 'members are not told')
  })
  it('stays quiet for a few failed logins', async () => {
    const AuditLog = mongoose.model('AuditLog'),
      Notification = mongoose.model('Notification')
    const now = Date.now()
    for (let i = 0; i < 3; i++)
      await AuditLog.create({ at: new Date(now), action: 'Failed login', module: 'Security', userName: 'y@t.dev', ip: '198.51.100.4' })
    await require('../services/alerts').securityScan(now)
    assert.equal(await Notification.countDocuments({ text: /198\.51\.100\.4/ }), 0)
  })
})
