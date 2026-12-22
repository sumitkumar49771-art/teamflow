// End-to-end: real server + database + sockets. Covers types, filtering, real-time push, read/delete sync, preferences and the scheduled alerts.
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

let mongod, server, app, api, port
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
const until = async (fn, ms = 3000) => {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 40))
  }
}
const list = async (who, q = '') => (await as('get', `/api/notifications${q}`, U[who].token)).body

before(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI)
  else {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
  }
  await mongoose.connection.dropDatabase()
  server = require('../server')
  app = require('../app')
  api = request(app)
  await new Promise((r) => server.listen(0, r))
  port = server.address().port
  U.A = await regAdmin('Rohit Sharma', 'rohit@n.com')
  U.B = await reg('Priya Singh', 'priya@n.com')
  U.C = await reg('Amit Kumar', 'amit@n.com')
})
after(async () => {
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('types and real-time push', () => {
  it('admins are told when a new member joins (team type)', async () => {
    const n = await until(async () => (await list('A')).notifications.find((x) => /joined TeamFlow/.test(x.text)))
    assert.equal(n.type, 'team')
    assert.equal(n.title, 'New Team Member')
    assert.equal(n.read, false)
  })

  it('a task assignment arrives over the socket without a refresh, with type and title', async () => {
    const sock = await connect(U.B.token)
    const got = next(sock, 'notification')
    const p = (await as('post', '/api/projects', U.A.token).send({ name: 'Web App', members: [U.B.user.id, U.C.user.id] })).body.project
    U.P = p._id
    const first = await got // "You were added to the team" arrives first
    assert.equal(first.type, 'team')
    const second = next(sock, 'notification')
    await as('post', '/api/tasks', U.A.token).send({ title: 'API Integration', project: U.P, assignee: U.B.user.id })
    const n = await second
    assert.equal(n.type, 'task')
    assert.equal(n.title, 'Task Assigned')
    assert.match(n.text, /API Integration/)
    sock.close()
  })

  it('finishing a task tells its creator: type task, "Task Completed"', async () => {
    const t = (await list('B')).notifications.length // B was assigned something earlier
    assert.ok(t >= 2)
    const task = (await as('get', '/api/tasks', U.A.token)).body.tasks.find((x) => x.title === 'API Integration')
    await as('patch', `/api/tasks/${task._id}/move`, U.B.token).send({ status: 'Done' })
    const n = await until(async () => (await list('A')).notifications.find((x) => x.title === 'Task Completed'))
    assert.equal(n.type, 'task')
  })

  it('?type= filters the list on the server', async () => {
    const only = (await list('B', '?type=team')).notifications
    assert.ok(only.length >= 1)
    assert.ok(only.every((n) => n.type === 'team'))
    assert.equal((await list('B', '?type=nonsense')).notifications.length, (await list('B')).notifications.length) // unknown type is ignored
  })
})

describe('read / delete are saved and mirrored to other tabs', () => {
  it("marking read is stored and pushed to the person's other connection", async () => {
    const other = await connect(U.B.token)
    const ev = next(other, 'notification:read')
    const unread = (await list('B')).notifications.find((n) => !n.read)
    await as('patch', `/api/notifications/${unread._id}/read`, U.B.token)
    assert.equal((await ev).id, unread._id)
    assert.equal((await list('B')).notifications.find((n) => n._id === unread._id).read, true)
    other.close()
  })

  it("deleting one removes it from the database, is mirrored, and cannot touch someone else's", async () => {
    const mine = (await list('B')).notifications[0]
    assert.equal((await as('delete', `/api/notifications/${mine._id}`, U.C.token)).status, 404) // C cannot delete B's
    const other = await connect(U.B.token)
    const ev = next(other, 'notification:deleted')
    assert.equal((await as('delete', `/api/notifications/${mine._id}`, U.B.token)).status, 200)
    assert.equal((await ev).id, mine._id)
    assert.ok(!(await list('B')).notifications.some((n) => n._id === mine._id))
    assert.equal((await as('delete', `/api/notifications/${mine._id}`, U.B.token)).status, 404) // already gone
    other.close()
  })

  it('mark all read and clear all are mirrored too', async () => {
    const other = await connect(U.C.token)
    const ev = next(other, 'notification:read')
    await as('patch', '/api/notifications/read-all', U.C.token)
    assert.equal((await ev).all, true)
    assert.equal((await list('C')).unread, 0)
    const gone = next(other, 'notification:deleted')
    await as('delete', '/api/notifications', U.C.token)
    assert.equal((await gone).all, true)
    assert.equal((await list('C')).notifications.length, 0)
    other.close()
  })
})

describe('preferences', () => {
  it('everything is on by default and the check needs a login', async () => {
    assert.equal((await api.get('/api/notifications/preferences')).status, 401)
    const p = (await as('get', '/api/notifications/preferences', U.B.token)).body.preferences
    assert.deepEqual(Object.keys(p).sort(), ['automation', 'chat', 'project', 'risk', 'system', 'task', 'team'])
    assert.ok(Object.values(p).every((v) => v === true))
  })

  it('a switched-off type is saved in the database and no longer delivered; other types still are', async () => {
    const r = await as('patch', '/api/notifications/preferences', U.B.token).send({ task: false, bogus: false, risk: 'no' })
    assert.equal(r.body.preferences.task, false)
    assert.equal(r.body.preferences.risk, true) // junk keys / non-booleans are ignored
    assert.equal((await mongoose.model('User').findById(U.B.user.id).lean()).notifPrefs.task, false)
    const before = (await list('B')).notifications.length
    await as('post', '/api/tasks', U.A.token).send({ title: 'Silent task', project: U.P, assignee: U.B.user.id })
    await new Promise((r) => setTimeout(r, 300))
    assert.equal((await list('B')).notifications.length, before) // nothing saved for a task
    await as('patch', '/api/notifications/preferences', U.B.token).send({ task: true })
    await as('post', '/api/tasks', U.A.token).send({ title: 'Loud task', project: U.P, assignee: U.B.user.id })
    await until(async () => (await list('B')).notifications.some((n) => /Loud task/.test(n.text)))
  })
})

describe('scheduled alerts', () => {
  const alerts = () => require('../services/alerts')
  it('a High Risk project alerts owner, members and admins once, not on every pass', async () => {
    const Project = mongoose.model('Project'),
      Task = mongoose.model('Task'),
      N = mongoose.model('Notification')
    const day = 864e5
    const p = await Project.create({ name: 'Mobile App', owner: U.A.user.id, members: [U.B.user.id], dueDate: new Date(Date.now() - 5 * day) })
    for (let i = 0; i < 4; i++)
      await Task.create({
        title: `Late ${i}`,
        project: p._id,
        createdBy: U.A.user.id,
        assignee: U.B.user.id,
        dueDate: new Date(Date.now() - 3 * day),
        createdAt: new Date(Date.now() - 20 * day),
      })
    await alerts().riskScan()
    await alerts().riskScan()
    const rows = await N.find({ type: 'risk', text: /Mobile App/ }).lean()
    assert.ok(rows.length >= 2) // the admin/owner and the member
    assert.equal(new Set(rows.map((r) => String(r.user))).size, rows.length) // one each, no repeat
    assert.ok(rows.every((r) => r.title === 'Project Risk Alert' && r.link === `/projects/${p._id}` && /High Risk \(\d+%\)/.test(r.text)))
  })

  it('a task due tomorrow gives its assignee one "Deadline Reminder" (project type)', async () => {
    const Task = mongoose.model('Task'),
      N = mongoose.model('Notification')
    const t = await Task.create({ title: 'Design UI', project: U.P, createdBy: U.A.user.id, assignee: U.C.user.id, dueDate: new Date(Date.now() + 864e5) })
    await alerts().deadlineScan()
    await alerts().deadlineScan()
    const rows = await N.find({ user: U.C.user.id, text: /Design UI/ }).lean()
    assert.equal(rows.length, 1)
    assert.equal(rows[0].type, 'project')
    assert.equal(rows[0].title, 'Deadline Reminder')
    assert.match(rows[0].text, /due (tomorrow|today)/)
    await Task.updateOne({ _id: t._id }, { status: 'Done' })
  })
})
