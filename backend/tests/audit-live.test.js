// End-to-end: real server + database + sockets. A new Audit Trail row sends a data-free "audit:new" ping, only to the people who may read it:
// admins, the person who acted and the owner of the project. Nobody else hears anything.
process.env.JWT_SECRET = 'test-secret'
process.env.NODE_ENV = 'test'
process.env.ADMIN_CODE = 'test-admin-code'
for (const k of ['GEMINI_API_KEY', 'CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const request = require('supertest')
const { io: Client } = require('socket.io-client')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod, server, api, port
const U = {}
const as = (m, p, t) => api[m](p).set('Authorization', `Bearer ${t}`)
const reg = async (name, email) => (await api.post('/api/auth/register').send({ name, email, password: 'secret123' })).body
const regAdmin = async (name, email) =>
  (await api.post('/api/auth/admin/register').send({ name, email, password: 'secret123', adminCode: process.env.ADMIN_CODE })).body
const connect = (token) =>
  new Promise((res, rej) => {
    const s = Client(`http://localhost:${port}`, { auth: { token }, reconnection: false })
    s.on('connect', () => res(s))
    s.on('connect_error', rej)
  })
const next = (s, ev, ms = 3000) =>
  new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`no "${ev}" event`)), ms)
    s.once(ev, (d) => {
      clearTimeout(t)
      res(d)
    })
  })
// resolves true if the event arrives, false if nothing came within `ms`
const heard = (s, ev, ms = 700) =>
  new Promise((res) => {
    const t = setTimeout(() => res(false), ms)
    s.once(ev, () => {
      clearTimeout(t)
      res(true)
    })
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
  U.A = await regAdmin('Ada Admin', 'ada@l.dev')
  U.B = await reg('Olive Owner', 'olive@l.dev')
  U.C = await reg('Omar Outsider', 'omar@l.dev')
})
after(async () => {
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('live Audit Trail', () => {
  it('pings the admin and the person who acted, with no data, and not an outsider', async () => {
    const [admin, owner, outsider] = await Promise.all([connect(U.A.token), connect(U.B.token), connect(U.C.token)])
    const toAdmin = next(admin, 'audit:new'),
      toOwner = next(owner, 'audit:new'),
      toOutsider = heard(outsider, 'audit:new')
    await as('post', '/api/projects', U.B.token).send({ name: 'Live Project' })
    const [a, o] = await Promise.all([toAdmin, toOwner])
    assert.deepEqual(Object.keys(a), ['at'], 'the ping carries only a time, never a row')
    assert.deepEqual(Object.keys(o), ['at'])
    assert.equal(await toOutsider, false, 'someone with no part in it hears nothing')
    admin.close()
    owner.close()
    outsider.close()
  })

  it('the owner of a project hears what a teammate does in it', async () => {
    const p = (await as('post', '/api/projects', U.B.token).send({ name: 'Team Project', members: [U.C.user.id] })).body.project
    const owner = await connect(U.B.token),
      mate = await connect(U.C.token)
    const toOwner = next(owner, 'audit:new'),
      toMate = next(mate, 'audit:new')
    await as('post', '/api/tasks', U.C.token).send({ title: 'Live task', project: p._id })
    await Promise.all([toOwner, toMate])
    owner.close()
    mate.close()
  })

  it('a ping makes the new row readable through the normal API, with the permission rules', async () => {
    const rows = (await as('get', '/api/audit?days=1&limit=100', U.C.token)).body.rows
    assert.ok(rows.length > 0 && rows.every((r) => r.user === 'Omar Outsider'), 'a member who owns no project sees only their own rows')
  })
})
