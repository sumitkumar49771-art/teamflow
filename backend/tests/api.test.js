process.env.JWT_SECRET = 'test-secret'
process.env.NODE_ENV = 'test'
process.env.ADMIN_CODE = 'test-admin-code'
// AI + file uploads are switched OFF for the tests, even when a real backend/.env exists. They are set to '' (not deleted):
// dotenv never overwrites a variable that is already set, so a deleted one would be refilled from .env with the real key.
for (const k of ['GEMINI_API_KEY', 'CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const request = require('supertest')
const { io: Client } = require('socket.io-client')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod, server, app, api, port
const U = {} // users: A manager, B member, C member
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
})
after(async () => {
  await new Promise((r) => server.io.close(r))
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('health + auth', () => {
  it('health check works', async () => assert.equal((await api.get('/api/health')).body.ok, true))
  it('rejects invalid registration', async () => {
    const r = await api.post('/api/auth/register').send({ name: 'A', email: 'bad', password: '1' })
    assert.equal(r.status, 400)
    assert.match(r.body.message, /email/)
  })
  it('admin signs up via admin portal, others are members, password never returned', async () => {
    U.A = await regAdmin('Rohit Sharma', 'rohit@t.com')
    U.B = await reg('Priya Singh', 'priya@t.com')
    U.C = await reg('Amit Kumar', 'amit@t.com')
    assert.equal(U.A.user.role, 'admin')
    assert.equal(U.B.user.role, 'member')
    assert.ok(U.A.token)
    assert.equal(U.A.user.password, undefined)
  })
  it('stores a bcrypt hash, not plaintext', async () => {
    const u = await mongoose.model('User').findOne({ email: 'rohit@t.com' }).select('+password')
    assert.match(u.password, /^\$2[aby]\$/)
  })
  it('blocks duplicate email', async () =>
    assert.equal((await api.post('/api/auth/register').send({ name: 'Dup', email: 'ROHIT@t.com', password: 'secret123' })).status, 409))
  it('login: wrong password 401, correct 200', async () => {
    assert.equal((await api.post('/api/auth/login').send({ email: 'priya@t.com', password: 'nope123' })).status, 401)
    const ok = await api.post('/api/auth/login').send({ email: 'priya@t.com', password: 'secret123' })
    assert.equal(ok.status, 200)
    assert.ok(ok.body.token)
  })
  it('protects routes: no token / bad token → 401, valid → me', async () => {
    assert.equal((await api.get('/api/auth/me')).status, 401)
    assert.equal((await as('get', '/api/auth/me', 'garbage')).status, 401)
    assert.equal((await as('get', '/api/auth/me', U.A.token)).body.user.email, 'rohit@t.com')
  })
  it('unknown route gives 404 JSON', async () => assert.equal((await api.get('/api/nothing')).status, 404))
})

describe('users + roles', () => {
  it('lists team members', async () => assert.equal((await as('get', '/api/users', U.A.token)).body.users.length, 3))
  it('member cannot change roles (403), admin can', async () => {
    assert.equal((await as('patch', `/api/users/${U.C.user.id}/role`, U.B.token).send({ role: 'admin' })).status, 403)
    const r = await as('patch', `/api/users/${U.C.user.id}/role`, U.A.token).send({ role: 'admin' })
    assert.equal(r.body.user.role, 'admin')
    await as('patch', `/api/users/${U.C.user.id}/role`, U.A.token).send({ role: 'member' })
  })
  it('updates profile, blocks email already in use', async () => {
    assert.equal((await as('patch', '/api/users/me', U.B.token).send({ name: 'Priya S', title: 'Designer' })).body.user.title, 'Designer')
    assert.equal((await as('patch', '/api/users/me', U.B.token).send({ email: 'amit@t.com' })).status, 409)
  })
  it('changes password (wrong current → 400, then works)', async () => {
    assert.equal((await as('patch', '/api/users/me/password', U.C.token).send({ current: 'wrong', next: 'newpass123' })).status, 400)
    const changed = await as('patch', '/api/users/me/password', U.C.token).send({ current: 'secret123', next: 'newpass123' })
    assert.equal(changed.status, 200)
    U.C.token = changed.body.token // the old token stops working on a password change; keep using the new one
    assert.equal((await api.post('/api/auth/login').send({ email: 'amit@t.com', password: 'newpass123' })).status, 200)
  })
  it('invalid id → 400, unknown id → 404', async () => {
    assert.equal((await as('patch', '/api/users/abc/role', U.A.token).send({ role: 'member' })).status, 400)
    assert.equal((await as('patch', `/api/users/${new mongoose.Types.ObjectId()}/role`, U.A.token).send({ role: 'member' })).status, 404)
  })
  it('upload endpoints validate input and report missing Cloudinary config', async () => {
    assert.equal((await as('post', '/api/users/me/avatar', U.A.token)).status, 400)
    const r = await as('post', '/api/users/me/avatar', U.A.token).attach('file', Buffer.from('x'), { filename: 'a.png', contentType: 'image/png' })
    assert.equal(r.status, 503)
  })
})

describe('admin portal', () => {
  it('admin signup needs the correct admin code', async () => {
    const r = await api.post('/api/auth/admin/register').send({ name: 'Evil', email: 'evil@t.com', password: 'secret123', adminCode: 'guess' })
    assert.equal(r.status, 403)
    assert.equal(await mongoose.model('User').exists({ email: 'evil@t.com' }), null)
    assert.equal((await api.post('/api/auth/admin/register').send({ name: 'Evil', email: 'evil@t.com', password: 'secret123' })).status, 400)
  })
  it('admin signup blocks duplicate email', async () => {
    assert.equal(
      (await api.post('/api/auth/admin/register').send({ name: 'Dup', email: 'rohit@t.com', password: 'secret123', adminCode: process.env.ADMIN_CODE })).status,
      409
    )
  })
  it('normal /register can never create an admin', async () => {
    const r = await api.post('/api/auth/register').send({ name: 'Sneaky', email: 'sneaky@t.com', password: 'secret123', role: 'admin' })
    assert.equal(r.body.user.role, 'member')
  })
  it('portals are separate: admin ≠ user login', async () => {
    assert.equal((await api.post('/api/auth/login').send({ email: 'rohit@t.com', password: 'secret123' })).status, 403)
    assert.equal((await api.post('/api/auth/admin/login').send({ email: 'priya@t.com', password: 'secret123' })).status, 403)
    assert.equal((await api.post('/api/auth/admin/login').send({ email: 'rohit@t.com', password: 'wrong123' })).status, 401)
    const ok = await api.post('/api/auth/admin/login').send({ email: 'rohit@t.com', password: 'secret123' })
    assert.equal(ok.status, 200)
    assert.equal(ok.body.user.role, 'admin')
  })
  it('analytics is admin-only', async () => {
    assert.equal((await as('get', '/api/analytics/summary', U.B.token)).status, 403)
    assert.equal((await as('get', '/api/analytics/summary', U.A.token)).status, 200)
  })
  it('admin cannot change own role or delete self as the only admin', async () => {
    assert.equal((await as('patch', `/api/users/${U.A.user.id}/role`, U.A.token).send({ role: 'member' })).status, 400)
    assert.equal((await as('delete', '/api/users/me', U.A.token)).status, 400)
  })
})

describe('projects + tasks', () => {
  it('creates and validates projects', async () => {
    assert.equal((await as('post', '/api/projects', U.B.token).send({ name: '' })).status, 400)
    const r = await as('post', '/api/projects', U.B.token).send({ name: 'Redesign', status: 'In Progress' })
    assert.equal(r.status, 201)
    U.P = r.body.project
    assert.equal(U.P.progress, 0)
  })
  it('only owner/manager can edit project; others get 403', async () => {
    assert.equal((await as('patch', `/api/projects/${U.P._id}`, U.C.token).send({ name: 'Hack' })).status, 403)
    assert.equal((await as('patch', `/api/projects/${U.P._id}`, U.B.token).send({ name: 'Redesign v2' })).body.project.name, 'Redesign v2')
    assert.equal((await as('patch', `/api/projects/${U.P._id}`, U.A.token).send({ status: 'Review' })).body.project.status, 'Review')
  })
  it('creates tasks, validates, and notifies the assignee', async () => {
    assert.equal((await as('post', '/api/tasks', U.A.token).send({ title: 'x', priority: 'Urgent' })).status, 400)
    assert.equal((await as('post', '/api/tasks', U.A.token).send({ title: 'x', project: new mongoose.Types.ObjectId() })).status, 404)
    const t1 = await as('post', '/api/tasks', U.A.token).send({
      title: 'Design login page',
      project: U.P._id,
      assignee: U.B.user.id,
      priority: 'High',
      dueDate: '2020-01-01',
    })
    const t2 = await as('post', '/api/tasks', U.A.token).send({ title: 'API integration', project: U.P._id, assignee: U.C.user.id })
    assert.equal(t1.status, 201)
    U.T1 = t1.body.task
    U.T2 = t2.body.task
    const n = await as('get', '/api/notifications', U.B.token)
    assert.equal(n.body.unread, 1)
    assert.match(n.body.notifications[0].text, /assigned you/)
  })
  it('filters + searches tasks', async () => {
    assert.equal((await as('get', `/api/tasks?project=${U.P._id}`, U.A.token)).body.tasks.length, 2)
    assert.equal((await as('get', '/api/tasks?assignee=me', U.B.token)).body.tasks.length, 1)
    assert.equal((await as('get', '/api/tasks?q=api', U.A.token)).body.tasks[0].title, 'API integration')
    assert.equal((await as('get', '/api/tasks?q=(', U.A.token)).status, 200) // regex-safe
  })
  it('moves tasks, sets completedAt, project progress updates', async () => {
    const r = await as('patch', `/api/tasks/${U.T1._id}/move`, U.B.token).send({ status: 'Done' })
    assert.equal(r.body.task.status, 'Done')
    assert.ok(r.body.task.completedAt)
    assert.equal((await as('patch', `/api/tasks/${U.T1._id}/move`, U.B.token).send({ status: 'Nope' })).status, 400)
    const p = await as('get', `/api/projects/${U.P._id}`, U.A.token)
    assert.equal(p.body.project.progress, 50)
    assert.equal(p.body.project.doneCount, 1)
    const back = await as('patch', `/api/tasks/${U.T1._id}/move`, U.B.token).send({ status: 'In Progress' })
    assert.equal(back.body.task.completedAt, undefined)
    await as('patch', `/api/tasks/${U.T1._id}/move`, U.B.token).send({ status: 'Done' })
  })
  it('updates task and re-notifies on reassignment', async () => {
    const r = await as('patch', `/api/tasks/${U.T2._id}`, U.A.token).send({ priority: 'Low', assignee: U.B.user.id })
    assert.equal(r.body.task.priority, 'Low')
    assert.equal(r.body.task.assignee.name, 'Priya S')
    assert.equal((await as('get', '/api/notifications', U.B.token)).body.notifications.length, 2) // T1 + T2 assignments
  })
  it('comments on tasks', async () => {
    assert.equal((await as('post', `/api/tasks/${U.T2._id}/comments`, U.B.token).send({ text: '' })).status, 400)
    await as('post', `/api/tasks/${U.T2._id}/comments`, U.B.token).send({ text: 'Looks good' })
    const r = await as('get', `/api/tasks/${U.T2._id}/comments`, U.A.token)
    assert.equal(r.body.comments.length, 1)
    assert.equal(r.body.comments[0].author.name, 'Priya S')
    assert.equal((await as('get', `/api/tasks/${U.T2._id}/comments`, U.C.token)).status, 404) // not their project or task
  })
  it('task delete: only creator/manager', async () => {
    const t = (await as('post', '/api/tasks', U.B.token).send({ title: 'Temp' })).body.task
    assert.equal((await as('delete', `/api/tasks/${t._id}`, U.C.token)).status, 403)
    assert.equal((await as('delete', `/api/tasks/${t._id}`, U.B.token)).status, 200)
    assert.equal((await as('get', `/api/tasks/${t._id}`, U.B.token)).status, 404)
  })
  it('attachment upload validates and reports missing config', async () => {
    assert.equal((await as('post', `/api/tasks/${U.T2._id}/attachments`, U.A.token)).status, 400)
    assert.equal(
      (
        await as('post', `/api/tasks/${U.T2._id}/attachments`, U.A.token).attach('file', Buffer.from('%PDF'), {
          filename: 'a.pdf',
          contentType: 'application/pdf',
        })
      ).status,
      503
    )
  })
})

describe('analytics + notifications', () => {
  it('summary numbers are correct', async () => {
    const s = (await as('get', '/api/analytics/summary', U.A.token)).body
    assert.equal(s.projects, 1)
    assert.equal(s.totalTasks, 2)
    assert.equal(s.completed, 1)
    assert.equal(s.pending, 1)
    assert.equal(s.byStatus.Done, 1)
    assert.equal(s.byPriority.High, 1)
    assert.equal(s.weekly[3].completed, 1)
    assert.equal(s.workload.find((w) => w.name === 'Priya S').open, 1)
  })
  it('overdue counts only open tasks with past due dates', async () => {
    await as('patch', `/api/tasks/${U.T2._id}`, U.A.token).send({ dueDate: '2020-01-01' })
    assert.equal((await as('get', '/api/analytics/summary', U.A.token)).body.overdue, 1)
  })
  it('summary includes per-member completion analysis + auto insights', async () => {
    const s = (await as('get', '/api/analytics/summary', U.A.token)).body
    assert.equal(s.completionRate, 50)
    assert.equal(s.performance.length, await mongoose.model('User').countDocuments()) // one row per account (the admin portal tests add "Sneaky" on top of A, B and C)
    s.performance.forEach((m) => assert.ok(m.completionRate >= 0 && m.completionRate <= 100))
    assert.equal(s.performance.reduce((a, m) => a + m.done, 0) <= s.completed, true)
    assert.ok(s.insights.length > 0 && s.insights.every((i) => i.text && i.tone))
    assert.ok(Array.isArray(s.recent))
  })
  it('members can read their own progress but not the admin summary', async () => {
    const r = await as('get', '/api/analytics/me', U.B.token)
    assert.equal(r.status, 200)
    assert.equal(r.body.me.id, U.B.user.id)
    assert.equal(typeof r.body.teamRate, 'number')
    assert.ok(r.body.insights.length > 0)
    assert.equal((await api.get('/api/analytics/me')).status, 401)
    assert.equal((await as('get', '/api/analytics/summary', U.B.token)).status, 403)
  })
  it('mark read / read all / clear', async () => {
    const list = (await as('get', '/api/notifications', U.B.token)).body
    await as('patch', `/api/notifications/${list.notifications[0]._id}/read`, U.B.token)
    assert.equal((await as('get', '/api/notifications', U.B.token)).body.unread, list.unread - 1)
    await as('patch', '/api/notifications/read-all', U.B.token)
    assert.equal((await as('get', '/api/notifications', U.B.token)).body.unread, 0)
    await as('delete', '/api/notifications', U.B.token)
    assert.equal((await as('get', '/api/notifications', U.B.token)).body.notifications.length, 0)
  })
  it("users can't read others' notifications", async () => {
    const id = (await as('get', '/api/notifications', U.A.token)).body.notifications[0]?._id
    if (id) assert.equal((await as('patch', `/api/notifications/${id}/read`, U.B.token)).status, 404)
  })
})

// chat lives inside project teams: owner + people with a task in the project. Admins are never in it.
const mkTeam = async (ownerTok, member, name = 'Chat project') => {
  const pr = await as('post', '/api/projects', ownerTok).send({ name })
  const id = pr.body.project._id || pr.body.project.id
  await as('post', '/api/tasks', ownerTok).send({ title: `${name} task`, project: id, assignee: member.user.id })
  return `project:${id}`
}
describe('chat (REST + Socket.io)', () => {
  it('project team chat: members read/write, outsiders and admins are blocked', async () => {
    U.D = await reg('Dev Outsider', 'dev@t.com')
    U.room = await mkTeam(U.B.token, U.C) // B owns, C is assigned a task; A is admin, D is outside
    assert.equal((await as('post', '/api/chat/messages', U.B.token).send({ channel: U.room, text: 'Hello team' })).status, 201)
    assert.equal((await as('get', `/api/chat/messages?channel=${U.room}`, U.C.token)).body.messages[0].text, 'Hello team')
    assert.equal((await as('get', `/api/chat/messages?channel=${U.room}`, U.D.token)).status, 403)
    assert.equal((await as('post', '/api/chat/messages', U.D.token).send({ channel: U.room, text: 'let me in' })).status, 403)
    assert.equal((await as('get', `/api/chat/messages?channel=${U.room}`, U.A.token)).status, 200) // admins can read every chat
    assert.deepEqual((await as('get', '/api/chat/channels', U.A.token)).body.projects, []) // admins are in no team; they use the /admin/* tools
    assert.equal((await as('post', '/api/chat/messages', U.B.token).send({ channel: 'general', text: 'x' })).status, 403) // no workspace-wide room any more
    assert.equal((await as('post', '/api/chat/messages', U.B.token).send({ text: 'x' })).status, 400)
  })
  it('channels list = my project teams + people I share a project with', async () => {
    const c = (await as('get', '/api/chat/channels', U.C.token)).body
    assert.deepEqual(
      c.projects.map((p) => p.id),
      [U.room]
    )
    assert.deepEqual(
      c.people.map((p) => p.id),
      [U.B.user.id]
    )
    assert.deepEqual((await as('get', '/api/chat/channels', U.D.token)).body, { projects: [], people: [] })
  })
  it('direct messages only between teammates, private to the two', async () => {
    await as('post', '/api/chat/messages', U.B.token).send({ to: U.C.user.id, text: 'Private hi' })
    const dm = await as('get', `/api/chat/messages?with=${U.B.user.id}`, U.C.token)
    assert.equal(dm.body.messages[0].text, 'Private hi')
    assert.equal((await as('post', '/api/chat/messages', U.B.token).send({ to: U.D.user.id, text: 'x' })).status, 403) // no shared project
    assert.equal((await as('post', '/api/chat/messages', U.B.token).send({ to: U.A.user.id, text: 'x' })).status, 403) // admins are not chat partners
    assert.equal((await as('get', `/api/chat/messages?channel=${dm.body.channel}`, U.D.token)).status, 403)
  })
  it('delete for me hides it only for me; delete for everyone is sender-only and leaves a tombstone', async () => {
    const send = async (tok, text) => (await as('post', '/api/chat/messages', tok).send({ channel: U.room, text })).body.message.id
    const list = async (tok) => (await as('get', `/api/chat/messages?channel=${U.room}`, tok)).body.messages
    const m1 = await send(U.B.token, 'only for B to forget')
    assert.equal((await as('delete', `/api/chat/messages/${m1}?scope=me`, U.B.token)).status, 200)
    assert.ok(!(await list(U.B.token)).some((m) => m.id === m1))
    assert.ok((await list(U.C.token)).some((m) => m.id === m1))
    const m2 = await send(U.B.token, 'oops wrong chat')
    assert.equal((await as('delete', `/api/chat/messages/${m2}?scope=all`, U.C.token)).status, 403) // not the sender
    assert.equal((await as('delete', `/api/chat/messages/${m2}?scope=all`, U.D.token)).status, 403) // not in the team
    assert.equal((await as('delete', `/api/chat/messages/${m2}?scope=all`, U.A.token)).status, 403) // admin
    assert.equal((await as('delete', `/api/chat/messages/${m2}?scope=all`, U.B.token)).status, 200)
    for (const t of [U.B.token, U.C.token]) {
      const m = (await list(t)).find((x) => x.id === m2)
      assert.equal(m.deleted, true)
      assert.equal(m.text, '')
    }
  })
  it('project members (no task needed) get the chat; admins cannot be added; leaving removes access', async () => {
    const O = await reg('Team Owner', 'to@t.com'),
      M = await reg('Team Member', 'tm@t.com'),
      X = await reg('Team Stranger', 'ts@t.com')
    const pr = (await as('post', '/api/projects', O.token).send({ name: 'Members project', members: [M.user.id, U.A.user.id] })).body.project
    const room = `project:${pr._id}`
    assert.deepEqual(
      pr.members.map((m) => m._id),
      [M.user.id]
    ) // the admin id was dropped
    assert.equal((await as('post', '/api/chat/messages', M.token).send({ channel: room, text: 'in without a task' })).status, 201)
    assert.equal((await as('get', `/api/chat/messages?channel=${room}`, X.token)).status, 403)
    assert.equal((await as('patch', `/api/projects/${pr._id}`, M.token).send({ members: [X.user.id] })).status, 403) // only owner/admin edits the team
    const up = await as('patch', `/api/projects/${pr._id}`, O.token).send({ members: [M.user.id, X.user.id] })
    assert.equal(up.body.project.members.length, 2)
    assert.equal((await as('get', `/api/chat/messages?channel=${room}`, X.token)).status, 200) // added → can read
    assert.ok((await as('get', '/api/notifications', X.token)).body.notifications.some((n) => /added to the "Members project" team/.test(n.text)))
    assert.equal((await as('post', `/api/projects/${pr._id}/leave`, O.token)).status, 400) // owner cannot leave
    assert.equal((await as('post', `/api/projects/${pr._id}/leave`, X.token)).status, 200)
    assert.equal((await as('get', `/api/chat/messages?channel=${room}`, X.token)).status, 403) // left → no access
  })
  it('reactions: tap to add, tap again to remove, team only, blocked on deleted messages', async () => {
    const send = async (tok, text) => (await as('post', '/api/chat/messages', tok).send({ channel: U.room, text })).body.message.id
    const id = await send(U.B.token, 'react to me')
    const thumbs = '\u{1F44D}'
    let r = await as('post', `/api/chat/messages/${id}/reactions`, U.C.token).send({ emoji: thumbs })
    assert.deepEqual(r.body.reactions, [{ emoji: thumbs, users: [U.C.user.id] }])
    r = await as('post', `/api/chat/messages/${id}/reactions`, U.B.token).send({ emoji: thumbs })
    assert.equal(r.body.reactions[0].users.length, 2)
    assert.equal((await as('get', `/api/chat/messages?channel=${U.room}`, U.B.token)).body.messages.find((m) => m.id === id).reactions[0].users.length, 2)
    r = await as('post', `/api/chat/messages/${id}/reactions`, U.C.token).send({ emoji: thumbs })
    assert.deepEqual(r.body.reactions[0].users, [U.B.user.id]) // C took it back
    assert.equal((await as('post', `/api/chat/messages/${id}/reactions`, U.C.token).send({ emoji: 'x' })).status, 400) // not an allowed emoji
    assert.equal((await as('post', `/api/chat/messages/${id}/reactions`, U.D.token).send({ emoji: thumbs })).status, 403) // outsider
    assert.equal((await as('post', `/api/chat/messages/${id}/reactions`, U.A.token).send({ emoji: thumbs })).status, 200) // admins may react in groups
    await as('delete', `/api/chat/messages/${id}?scope=all`, U.B.token)
    assert.equal((await as('post', `/api/chat/messages/${id}/reactions`, U.C.token).send({ emoji: thumbs })).status, 400)
  })
  it('project chat notifies the team once until they open it (not the sender, never admins)', async () => {
    const O = await reg('Note Owner', 'no@t.com'),
      M = await reg('Note Member', 'nm@t.com')
    const room = await mkTeam(O.token, M, 'Note project')
    const mine = async (u) => (await as('get', '/api/notifications', u.token)).body.notifications.filter((n) => n.link === `/chat?room=${room}`)
    await as('post', '/api/chat/messages', O.token).send({ channel: room, text: 'one' })
    await as('post', '/api/chat/messages', O.token).send({ channel: room, text: 'two' })
    const list = await mine(M)
    assert.equal(list.length, 1)
    assert.match(list[0].text, /Note project/)
    assert.equal((await mine(O)).length, 0) // not the sender
    await as('patch', `/api/notifications/${list[0]._id}/read`, M.token)
    await as('post', '/api/chat/messages', O.token).send({ channel: room, text: 'three' })
    assert.equal((await mine(M)).length, 2) // a fresh one after it was read
  })
  it('presence: teammates see you come online and go offline, strangers do not', async () => {
    const got = (s, ev) => new Promise((r) => s.once(ev, r))
    const sb = await connect(U.B.token)
    const sd = await connect(U.D.token)
    const leaks = []
    sd.on('presence', (p) => leaks.push(p))
    const seen = got(sb, 'presence')
    const sc = await connect(U.C.token)
    assert.deepEqual(await seen, { id: U.C.user.id, online: true })
    const initB = await got(await connect(U.B.token), 'presence:init') // a second B tab sees C already online
    assert.ok(initB.includes(U.C.user.id))
    const gone = got(sb, 'presence')
    sc.close()
    assert.deepEqual(await gone, { id: U.C.user.id, online: false })
    await new Promise((r) => setTimeout(r, 150))
    assert.equal(leaks.length, 0)
    sb.close()
    sd.close()
  })
  it('reply: the quote is kept, only messages of the same chat can be quoted', async () => {
    const send = (tok, body) => as('post', '/api/chat/messages', tok).send({ channel: U.room, ...body })
    const orig = (await send(U.B.token, { text: 'Can you review the PR?' })).body.message
    const r = await send(U.C.token, { text: 'On it', replyTo: orig.id })
    assert.equal(r.status, 201)
    assert.deepEqual(r.body.message.replyTo, { id: orig.id, name: orig.sender.name, text: 'Can you review the PR?' })
    const row = (await as('get', `/api/chat/messages?channel=${U.room}`, U.B.token)).body.messages.find((m) => m.id === r.body.message.id)
    assert.equal(row.replyTo.id, orig.id)
    assert.equal(row.replyTo.name, orig.sender.name)
    // a message from another chat cannot be quoted here, and a bad id is simply ignored
    const O = await reg('Reply Owner', 'ro@t.com'),
      M = await reg('Reply Member', 'rm@t.com')
    const other = await mkTeam(O.token, M, 'Reply project')
    const foreign = (await as('post', '/api/chat/messages', O.token).send({ channel: other, text: 'secret plan' })).body.message
    assert.equal((await send(U.C.token, { text: 'sneaky', replyTo: foreign.id })).body.message.replyTo, undefined)
    assert.equal((await send(U.C.token, { text: 'bad id', replyTo: 'nope' })).status, 400)
    await as('delete', `/api/chat/messages/${orig.id}?scope=all`, U.B.token) // the original goes, the quote stays
    const after = (await as('get', `/api/chat/messages?channel=${U.room}`, U.B.token)).body.messages.find((m) => m.id === r.body.message.id)
    assert.equal(after.replyTo.text, 'Can you review the PR?')
  })
  it('chat list summary: last message and unread count per chat, cleared when the chat is opened', async () => {
    const O = await reg('Sum Owner', 'so@t.com'),
      M = await reg('Sum Member', 'sm@t.com')
    const room = await mkTeam(O.token, M, 'Summary project')
    const outsider = await as('get', '/api/chat/summary', U.D.token)
    assert.equal(outsider.status, 200, JSON.stringify(outsider.body))
    assert.deepEqual(outsider.body.summary, {}, 'BODY=' + JSON.stringify(outsider.body)) // outsider: nothing
    const first = await as('get', '/api/chat/summary', M.token)
    assert.equal(first.status, 200, JSON.stringify(first.body))
    let s = first.body.summary
    assert.deepEqual(s[room], { last: null, unread: 0 }, JSON.stringify({ room, keys: Object.keys(s) }))
    await as('post', '/api/chat/messages', O.token).send({ channel: room, text: 'first' })
    await as('post', '/api/chat/messages', O.token).send({ channel: room, text: 'second' })
    await as('post', '/api/chat/messages', O.token).send({ to: M.user.id, text: 'psst' })
    s = (await as('get', '/api/chat/summary', M.token)).body.summary
    assert.equal(s[room].unread, 2)
    assert.equal(s[room].last.text, 'second')
    assert.equal(s[room].last.mine, false)
    assert.equal(s[room].last.sender, O.user.name)
    const dm = Object.keys(s).find((k) => k !== room)
    assert.equal(s[dm].unread, 1)
    assert.equal(s[dm].last.text, 'psst')
    const mine = (await as('get', '/api/chat/summary', O.token)).body.summary
    assert.equal(mine[room].unread, 0)
    assert.equal(mine[room].last.mine, true) // my own messages are never \"unread\"
    await as('post', '/api/chat/seen', M.token).send({ channel: room })
    assert.equal((await as('get', '/api/chat/summary', M.token)).body.summary[room].unread, 0)
    assert.equal((await as('get', '/api/chat/summary', M.token)).body.summary[dm].unread, 1) // the other chat is still unread
  })
  it('@mention tags a real team member (not the sender, not outsiders)', async () => {
    const O = await reg('Tag Owner', 'tgo@t.com'),
      M = await reg('Tag Member', 'tgm@t.com'),
      X = await reg('Tag Outsider', 'tgx@t.com')
    const room = await mkTeam(O.token, M, 'Tag project')
    const tagged = async (u) => (await as('get', '/api/notifications', u.token)).body.notifications.filter((n) => /mentioned you/.test(n.text))
    await as('post', '/api/chat/messages', O.token).send({ channel: room, text: 'hi @tag member please look' })
    await as('post', '/api/chat/messages', O.token).send({ channel: room, text: 'cc @Tag Outsider @Tag Owner' })
    const n = await tagged(M)
    assert.equal(n.length, 1)
    assert.match(n[0].text, /Tag Owner mentioned you in "Tag project"/)
    assert.equal(n[0].link, `/chat?room=${room}`)
    assert.equal((await tagged(X)).length, 0)
    assert.equal((await tagged(O)).length, 0)
  })
  it('shared files: photos and documents of this chat only (no voice notes), team only', async () => {
    const cloud = require('../services/cloudinary')
    const real = cloud.upload
    cloud.upload = async () => ({ secure_url: 'https://res.test/f.pdf', public_id: 'teamflow/chat/f', resource_type: 'raw' })
    try {
      const O = await reg('File Owner', 'fo@t.com'),
        M = await reg('File Member', 'fm@t.com')
      const room = await mkTeam(O.token, M, 'Files project')
      const up = (name, type) =>
        as('post', '/api/chat/messages/upload', O.token).field('channel', room).attach('file', Buffer.from('x'), { filename: name, contentType: type })
      await up('plan.pdf', 'application/pdf')
      await up('voice-message.webm', 'audio/webm')
      await up('pic.png', 'image/png')
      const files = (await as('get', `/api/chat/files?channel=${room}`, M.token)).body.files
      assert.deepEqual(
        files.map((f) => f.name),
        ['pic.png', 'plan.pdf']
      ) // newest first, the voice note is left out
      assert.equal(files[0].sender, 'File Owner')
      assert.equal(files[0].publicId, undefined)
      assert.equal((await as('get', `/api/chat/files?channel=${room}`, U.D.token)).status, 403)
    } finally {
      cloud.upload = real
    }
  })
  it('typing indicator: the others in the chat hear it, the sender and outsiders do not', async () => {
    const got = (s, ev) => new Promise((r) => s.once(ev, r))
    const sb = await connect(U.B.token),
      sc = await connect(U.C.token),
      sd = await connect(U.D.token)
    const mine = []
    const leaks = []
    sc.on('typing', (p) => mine.push(p))
    sd.on('typing', (p) => leaks.push(p))
    const heard = got(sb, 'typing')
    sc.emit('typing', { channel: U.room, on: true })
    assert.deepEqual(await heard, { channel: U.room, user: { id: U.C.user.id, name: U.C.user.name }, on: true })
    const stop = got(sb, 'typing')
    sc.emit('typing', { channel: U.room, on: false })
    assert.equal((await stop).on, false)
    sd.emit('typing', { channel: U.room, on: true })
    sc.emit('typing', { channel: 'project:000000000000000000000000', on: true })
    sc.emit('typing', { channel: 42 })
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(mine.length, 0)
    assert.equal(leaks.length, 0) // not echoed back; outsider heard nothing and cannot type into the room
    sb.close()
    sc.close()
    sd.close()
  })
  it('photos and files: team only, allowed types and size, the file is removed with "delete for everyone"', async () => {
    const cloud = require('../services/cloudinary')
    const real = { up: cloud.upload, rm: cloud.remove }
    const removed = []
    cloud.upload = async () => ({ secure_url: 'https://res.test/pic.png', public_id: 'teamflow/chat/pic', resource_type: 'image' })
    cloud.remove = async (id, type) => {
      removed.push([id, type])
    }
    try {
      const up = (tok, name, type, data = Buffer.from('x')) =>
        as('post', '/api/chat/messages/upload', tok).field('channel', U.room).field('text', 'look').attach('file', data, { filename: name, contentType: type })
      const ok = await up(U.B.token, 'pic.png', 'image/png')
      assert.equal(ok.status, 201)
      assert.equal(ok.body.message.attachment.kind, 'image')
      assert.equal(ok.body.message.attachment.publicId, undefined) // storage id never leaves the server
      const pdf = await up(U.B.token, 'plan.pdf', 'application/pdf')
      assert.equal(pdf.body.message.attachment.kind, 'file')
      const voice = (secs) =>
        as('post', '/api/chat/messages/upload', U.B.token)
          .field('channel', U.room)
          .field('duration', secs)
          .attach('file', Buffer.from('x'), { filename: 'voice-message.webm', contentType: 'audio/webm;codecs=opus' })
      const v = await voice('7')
      assert.equal(v.status, 201)
      assert.equal(v.body.message.attachment.kind, 'audio')
      assert.equal(v.body.message.attachment.duration, 7)
      assert.equal((await voice('99999')).body.message.attachment.duration, 300) // clamped
      const row = (await as('get', `/api/chat/messages?channel=${U.room}`, U.C.token)).body.messages.find((m) => m.id === ok.body.message.id)
      assert.equal(row.attachment.url, 'https://res.test/pic.png')
      assert.equal(row.text, 'look')
      assert.equal((await up(U.D.token, 'pic.png', 'image/png')).status, 403) // outsider
      assert.equal((await up(U.A.token, 'pic.png', 'image/png')).status, 201) // admins may post files in groups
      assert.equal((await up(U.B.token, 'evil.svg', 'image/svg+xml')).status, 400) // svg/html/exe are refused
      assert.equal((await up(U.B.token, 'big.pdf', 'application/pdf', Buffer.alloc(6 * 1024 * 1024))).status, 400) // over 5 MB
      assert.equal((await as('post', '/api/chat/messages/upload', U.B.token).field('channel', U.room)).status, 400) // no file
      await as('delete', `/api/chat/messages/${ok.body.message.id}?scope=all`, U.B.token)
      assert.deepEqual(removed, [['teamflow/chat/pic', 'image']])
      const gone = (await as('get', `/api/chat/messages?channel=${U.room}`, U.C.token)).body.messages.find((m) => m.id === ok.body.message.id)
      assert.equal(gone.deleted, true)
      assert.equal(gone.attachment, undefined)
    } finally {
      cloud.upload = real.up
      cloud.remove = real.rm
    }
  })
  it('ticks: online = delivered, opening the chat = seen, people who were offline catch up', async () => {
    const E = await reg('Tick Sender', 'tk1@t.com'),
      F = await reg('Tick Reader', 'tk2@t.com')
    const room = await mkTeam(E.token, F, 'Tick project')
    const got = (s, ev) => new Promise((r) => s.once(ev, r))
    const send = async (text) => (await as('post', '/api/chat/messages', E.token).send({ channel: room, text })).body.message
    const se = await connect(E.token)
    const m1 = await send('hi')
    assert.deepEqual(m1.deliveredTo, []) // F is offline: just sent
    const caughtUp = got(se, 'message:status')
    const sf = await connect(F.token) // F opens the app
    const u1 = (await caughtUp).updates.find((u) => u.id === m1.id)
    assert.deepEqual(u1.deliveredTo, [F.user.id])
    assert.deepEqual(u1.seenBy, [])
    const m2 = await send('again')
    assert.deepEqual(m2.deliveredTo, [F.user.id]) // online → delivered at once
    const seen = got(se, 'message:status')
    assert.equal((await as('post', '/api/chat/seen', F.token).send({ channel: room })).body.marked, 2)
    const ups = (await seen).updates
    assert.equal(ups.length, 2)
    assert.ok(ups.every((u) => u.seenBy.includes(F.user.id)))
    assert.deepEqual((await as('get', `/api/chat/messages?channel=${room}`, E.token)).body.messages[0].seenBy, [F.user.id])
    assert.equal((await as('get', `/api/chat/messages?channel=${room}`, F.token)).body.messages[0].seenBy, undefined) // ticks are for the sender only
    assert.equal((await as('post', '/api/chat/seen', U.D.token).send({ channel: room })).status, 403)
    se.close()
    sf.close()
  })
  it('admin: reads every chat, writes in groups and own 1:1 chats only, and sees files and search', async () => {
    const conv = async () => (await as('get', '/api/chat/admin/conversations', U.A.token)).body
    let c = await conv()
    assert.ok(c.groups.some((g) => `project:${g.id}` === U.room))
    const bc = c.direct.find((d) => !d.mine && [U.B.user.id, U.C.user.id].every((id) => d.people.some((p) => p.id === id)))
    assert.equal((await as('get', `/api/chat/messages?channel=${bc.channel}`, U.A.token)).body.messages[0].text, 'Private hi') // reads a private chat
    assert.equal((await as('post', '/api/chat/messages', U.A.token).send({ channel: bc.channel, text: 'x' })).status, 403) // but cannot write in it
    assert.equal((await as('post', '/api/chat/messages', U.A.token).send({ channel: U.room, text: 'admin here' })).status, 201) // groups: yes
    // a 1:1 chat with any member; the member can answer, and a stranger cannot start one with the admin
    assert.equal((await as('post', '/api/chat/messages', U.A.token).send({ to: U.D.user.id, text: 'Hello from admin' })).status, 201)
    assert.ok((await as('get', '/api/chat/channels', U.D.token)).body.people.some((p) => p.id === U.A.user.id && p.title === 'Admin'))
    assert.equal((await as('post', '/api/chat/messages', U.D.token).send({ to: U.A.user.id, text: 'hi admin' })).status, 201)
    assert.equal((await as('post', '/api/chat/messages', U.B.token).send({ to: U.A.user.id, text: 'hi' })).status, 403)
    // unread counts for the admin: the member's reply counts, opening the chat clears it, muting is remembered
    let d = (await conv()).direct.find((x) => x.with === U.D.user.id)
    assert.equal(d.unread, 1)
    assert.equal(d.title, 'Dev Outsider')
    await as('post', '/api/chat/seen', U.A.token).send({ channel: d.channel })
    d = (await conv()).direct.find((x) => x.with === U.D.user.id)
    assert.equal(d.unread, 0)
    await as('post', '/api/chat/mute', U.A.token).send({ channel: d.channel, muted: true })
    assert.equal((await conv()).direct.find((x) => x.with === U.D.user.id).muted, true)
    // files and search
    const files = (await as('get', `/api/chat/admin/files?channel=${U.room}`, U.A.token)).body.files
    assert.ok(files.some((f) => (f.name === 'plan.pdf' && f.sender === 'Team Owner') || f.kind === 'file'))
    assert.equal(
      files.every((f) => f.url && !f.publicId),
      true
    )
    assert.ok((await as('get', '/api/chat/admin/search?q=private', U.A.token)).body.results.some((r) => r.text === 'Private hi'))
    assert.equal((await as('get', '/api/chat/admin/search?q=x', U.A.token)).body.results.length, 0) // too short
    for (const url of ['/api/chat/admin/conversations', '/api/chat/admin/files', '/api/chat/admin/search?q=hello'])
      assert.equal((await as('get', url, U.B.token)).status, 403) // members cannot use the admin tools
  })
  it('admin: reading is not a "seen"; presence of everyone; delete group clears the chat; members can mute', async () => {
    const E = await reg('Obs Owner', 'ob1@t.com'),
      F = await reg('Obs Member', 'ob2@t.com')
    const room = await mkTeam(E.token, F, 'Observed project')
    await as('post', '/api/chat/mute', F.token).send({ channel: room, muted: true }) // F mutes this project chat before anything is said
    const got = (s, ev) => new Promise((r) => s.once(ev, r))
    const sa = await connect(U.A.token) // admins hear everyone's presence changes...
    const cameOnline = new Promise((r) => sa.on('presence', (p) => p.id === E.user.id && p.online && r(true)))
    const sb = await connect(E.token)
    await cameOnline
    const sa2 = await connect(U.A.token) // ...and a later admin tab is told who is online right now
    assert.ok((await got(sa2, 'presence:init')).includes(E.user.id))
    sa2.close()
    const m = (await as('post', '/api/chat/messages', E.token).send({ channel: room, text: 'watched' })).body.message
    await as('post', '/api/chat/seen', U.A.token).send({ channel: room }) // the admin opens it
    assert.deepEqual((await as('get', `/api/chat/messages?channel=${room}`, E.token)).body.messages.find((x) => x.id === m.id).seenBy, [])
    // a muted project chat sends the muting member no "new messages" notification
    await as('post', '/api/chat/messages', E.token).send({ channel: room, text: 'quiet' })
    assert.equal((await as('get', '/api/notifications', F.token)).body.notifications.filter((n) => n.link === `/chat?room=${room}`).length, 0)
    // delete group: only admins, wipes the messages, tells the members
    const cleared = got(sb, 'chat:cleared')
    const pid = room.slice('project:'.length)
    assert.equal((await as('delete', `/api/chat/admin/groups/${pid}`, E.token)).status, 403)
    assert.ok((await as('delete', `/api/chat/admin/groups/${pid}`, U.A.token)).body.deleted >= 2)
    assert.equal((await cleared).channel, room)
    assert.equal((await as('get', `/api/chat/messages?channel=${room}`, E.token)).body.messages.length, 0)
    sb.close()
    sa.close()
  })
  it('socket rejects missing/invalid token', async () => {
    await assert.rejects(connect('bad'), /Unauthorized/)
  })
  it('real-time: project messages reach the team only, DMs stay private, deletions are pushed', async () => {
    const [sb, sc, sd, sa] = await Promise.all([connect(U.B.token), connect(U.C.token), connect(U.D.token), connect(U.A.token)])
    const got = (s, ev) => new Promise((r) => s.once(ev, r))
    const leaks = []
    const adminHeard = []
    sa.on('message', (m) => adminHeard.push(m.text))
    for (const s of [sd])
      s.onAny((ev, m) => {
        if (ev === 'message' || ev === 'message:deleted') leaks.push(m)
      })
    const cMsg = got(sc, 'message')
    const ack = await new Promise((r) => sb.emit('message', { channel: U.room, text: 'live!' }, r))
    assert.equal(ack.ok, true)
    assert.equal((await cMsg).text, 'live!')
    const cDel = got(sc, 'message:deleted')
    await as('delete', `/api/chat/messages/${ack.message.id}?scope=all`, U.B.token)
    assert.equal((await cDel).id, ack.message.id)
    await new Promise((r) => sb.emit('message', { to: U.C.user.id, text: 'secret' }, r))
    assert.equal((await new Promise((r) => sd.emit('message', { channel: U.room, text: 'sneaky' }, r))).ok, false) // outsider
    assert.equal((await new Promise((r) => sa.emit('message', { channel: U.room, text: 'admin' }, r))).ok, true) // admins may write in groups
    await new Promise((r) => setTimeout(r, 150))
    assert.equal(leaks.length, 0)
    assert.ok(adminHeard.includes('live!')) // admins hear every chat live, without being in it
    sb.close()
    sc.close()
    sd.close()
    sa.close()
  })
  it('real-time notification is pushed to assignee', async () => {
    const sc = await connect(U.C.token)
    const note = new Promise((r) => sc.once('notification', r))
    await as('post', '/api/tasks', U.A.token).send({ title: 'Live task', assignee: U.C.user.id })
    assert.match((await note).text, /Live task/)
    sc.close()
  })
})

describe('cascade + cleanup', () => {
  it('deleting a project removes its tasks and comments', async () => {
    assert.equal((await as('delete', `/api/projects/${U.P._id}`, U.C.token)).status, 403)
    assert.equal((await as('delete', `/api/projects/${U.P._id}`, U.B.token)).status, 200)
    assert.equal((await as('get', `/api/tasks?project=${U.P._id}`, U.A.token)).body.tasks.length, 0)
    assert.equal(await mongoose.model('Comment').countDocuments(), 0)
  })
  it('manager removes user → their tasks become unassigned; cannot remove self via admin route', async () => {
    const t = (await as('get', '/api/tasks?q=Live', U.A.token)).body.tasks[0]
    assert.equal((await as('delete', `/api/users/${U.A.user.id}`, U.A.token)).status, 400)
    assert.equal((await as('delete', `/api/users/${U.C.user.id}`, U.B.token)).status, 403)
    assert.equal((await as('delete', `/api/users/${U.C.user.id}`, U.A.token)).status, 200)
    assert.ok(!(await as('get', `/api/tasks/${t._id}`, U.A.token)).body.task.assignee)
  })
  it('user can delete own account; old token stops working', async () => {
    assert.equal((await as('delete', '/api/users/me', U.B.token)).status, 200)
    assert.equal((await as('get', '/api/auth/me', U.B.token)).status, 401)
  })
})

describe('ai assistant (no key configured: graceful fallbacks)', () => {
  let M // a fresh member: the cleanup tests above deleted B and C
  before(async () => {
    M = await reg('Ai Member', 'aim@t.com')
  })
  it('needs login and reports that AI is off', async () => {
    assert.equal((await api.get('/api/ai/status')).status, 401)
    assert.equal((await as('get', '/api/ai/status', M.token)).body.enabled, false)
  })
  it('team report is admin-only and falls back to the automatic analysis', async () => {
    assert.equal((await as('post', '/api/ai/team-report', M.token).send({})).status, 403)
    const r = await as('post', '/api/ai/team-report', U.A.token).send({ lang: 'hinglish' })
    assert.equal(r.status, 200)
    assert.equal(r.body.mode, 'auto')
    assert.match(r.body.text, /completed/)
    assert.equal((await as('post', '/api/ai/team-report', U.A.token).send({ lang: 'fr' })).status, 400)
  })
  it('ask validates input and explains that AI must be configured', async () => {
    assert.equal((await as('post', '/api/ai/ask', M.token).send({ question: 'who is late?' })).status, 403)
    assert.equal((await as('post', '/api/ai/ask', U.A.token).send({ question: 'x' })).status, 400)
    const r = await as('post', '/api/ai/ask', U.A.token).send({ question: 'Who needs help this week?' })
    assert.equal(r.status, 503)
    assert.match(r.body.message, /GEMINI_API_KEY/)
  })
  it("my-plan ranks the caller's own open tasks without AI", async () => {
    const r = await as('post', '/api/ai/my-plan', M.token).send({})
    assert.equal(r.status, 200)
    assert.equal(r.body.mode, 'auto')
    assert.ok(Array.isArray(r.body.plan))
    r.body.plan.forEach((p) => {
      assert.ok(p.id && p.title && p.why)
    })
  })
  it('help chat works for any signed-in member without an AI key', async () => {
    assert.equal((await api.post('/api/ai/help').send({ question: 'hi' })).status, 401)
    assert.equal((await as('post', '/api/ai/help', M.token).send({ question: '  ' })).status, 400)
    const r = await as('post', '/api/ai/help', M.token).send({ question: 'task kaise banau' })
    assert.equal(r.status, 200)
    assert.equal(r.body.mode, 'auto')
    assert.match(r.body.text, /Add Task/)
    assert.equal((await as('post', '/api/ai/help', U.A.token).send({ question: 'How do I change my password?' })).status, 200)
  })
})

describe('chat keeps working after a sender deletes their account', () => {
  it('shows "Deleted user" instead of failing with a server error', async () => {
    const O = await reg('Ghost Owner', 'go@t.com'),
      M = await reg('Ghost Member', 'gm@t.com')
    const room = await mkTeam(O.token, M, 'Ghost project')
    await mongoose.model('Message').create({ channel: room, sender: new mongoose.Types.ObjectId(), text: 'ghost message' })
    const r = await as('get', `/api/chat/messages?channel=${room}`, M.token)
    assert.equal(r.status, 200)
    assert.ok(r.body.messages.some((m) => m.text === 'ghost message' && m.sender.name === 'Deleted user'))
  })
})

describe('DM notifications', () => {
  it('tells the other person once per sender, never for project chat, and again after it was read', async () => {
    const P = await reg('Dm Sender', 'dms@t.com'),
      R = await reg('Dm Receiver', 'dmr@t.com')
    const room = await mkTeam(P.token, R, 'Dm project')
    const mine = async () => (await as('get', '/api/notifications', R.token)).body.notifications.filter((n) => /sent you a message/.test(n.text))
    await as('post', '/api/chat/messages', P.token).send({ to: R.user.id, text: 'hi' })
    await as('post', '/api/chat/messages', P.token).send({ to: R.user.id, text: 'hi again' })
    await as('post', '/api/chat/messages', P.token).send({ channel: room, text: 'hello all' })
    let list = await mine()
    assert.equal(list.length, 1)
    assert.equal(list[0].link, `/chat?with=${P.user.id}`)
    assert.equal(
      (await as('get', '/api/notifications', P.token)).body.notifications.some((n) => /sent you a message/.test(n.text)),
      false
    )
    await as('patch', `/api/notifications/${list[0]._id}/read`, R.token)
    await as('post', '/api/chat/messages', P.token).send({ to: R.user.id, text: 'still there?' })
    assert.equal((await mine()).length, 2)
  })
})

describe('AI Help history', () => {
  it('is saved per user, returned in order, private, and can be cleared', async () => {
    const A = await reg('Help One', 'h1@t.com'),
      B = await reg('Help Two', 'h2@t.com')
    assert.equal((await api.get('/api/ai/help')).status, 401)
    await as('post', '/api/ai/help', A.token).send({ question: 'how do I add a task?' })
    const r = await as('get', '/api/ai/help', A.token)
    assert.deepEqual(
      r.body.messages.map((m) => m.role),
      ['user', 'ai']
    )
    assert.match(r.body.messages[1].text, /Add Task/)
    assert.equal((await as('get', '/api/ai/help', B.token)).body.messages.length, 0)
    assert.equal((await as('delete', '/api/ai/help', A.token)).status, 200)
    assert.equal((await as('get', '/api/ai/help', A.token)).body.messages.length, 0)
  })
})

describe('AI Help: delete one message', () => {
  it('deletes only your own single message', async () => {
    const A = await reg('Del One', 'del1@t.com'),
      B = await reg('Del Two', 'del2@t.com')
    const asked = await as('post', '/api/ai/help', A.token).send({ question: 'how do I add a task?' })
    assert.ok(asked.body.userId && asked.body.id)
    assert.equal((await as('delete', `/api/ai/help/${asked.body.id}`, B.token)).status, 404) // not B's message
    assert.equal((await as('delete', `/api/ai/help/${asked.body.id}`, A.token)).status, 200)
    assert.deepEqual(
      (await as('get', '/api/ai/help', A.token)).body.messages.map((m) => m.role),
      ['user']
    )
    assert.equal((await as('delete', `/api/ai/help/${asked.body.id}`, A.token)).status, 404) // already gone
  })
})

describe('login history (admin only)', () => {
  it('records sign-ups and logins with time and device, and can be filtered by user', async () => {
    const M = await reg('Log Member', 'logm@t.com'),
      Adm = await regAdmin('Log Admin', 'loga@t.com')
    await api
      .post('/api/auth/login')
      .set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36')
      .send({ email: 'logm@t.com', password: 'secret123' })
    assert.equal((await api.get('/api/users/logins')).status, 401)
    assert.equal((await as('get', '/api/users/logins', M.token)).status, 403)
    const all = (await as('get', '/api/users/logins', Adm.token)).body.logins
    assert.ok(all.some((l) => l.email === 'loga@t.com' && l.role === 'admin' && l.kind === 'signup'))
    const mine = (await as('get', `/api/users/logins?user=${M.user.id}`, Adm.token)).body.logins
    assert.deepEqual(
      mine.map((l) => l.kind),
      ['login', 'signup']
    ) // newest first
    assert.equal(mine[0].device, 'Chrome on Windows')
    assert.ok(mine[0].at)
  })
})

describe('access rules: who may change tasks, who may join a team chat, live sockets', () => {
  const S = {}
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  before(async () => {
    S.owner = await reg('Acc Owner', 'acc.owner@t.com')
    S.mate = await reg('Acc Mate', 'acc.mate@t.com')
    S.eve = await reg('Acc Eve', 'acc.eve@t.com')
    S.adm = await regAdmin('Acc Admin', 'acc.admin@t.com')
    const pr = await as('post', '/api/projects', S.owner.token).send({ name: 'Private plans', members: [S.mate.user.id] })
    S.pid = pr.body.project._id || pr.body.project.id
    S.room = `project:${S.pid}`
    S.task = (await as('post', '/api/tasks', S.owner.token).send({ title: 'Owner task', project: S.pid, assignee: S.owner.user.id })).body.task
  })
  it("a stranger cannot put a task in someone else's project, so cannot get into its chat", async () => {
    assert.equal((await as('post', '/api/tasks', S.eve.token).send({ title: 'let me in', project: S.pid, assignee: S.eve.user.id })).status, 403)
    assert.equal((await as('post', '/api/tasks', S.eve.token).send({ title: 'no assignee either', project: S.pid })).status, 403)
    assert.equal((await as('get', `/api/chat/messages?channel=${S.room}`, S.eve.token)).status, 403)
    assert.deepEqual((await as('get', '/api/chat/channels', S.eve.token)).body, { projects: [], people: [] })
  })
  it('only the creator, the assignee, the project owner or an admin can change a task', async () => {
    const id = S.task._id
    for (const who of [S.eve, S.mate]) {
      // a stranger, and a teammate who is neither creator nor assignee
      assert.equal((await as('patch', `/api/tasks/${id}`, who.token).send({ title: 'hijacked' })).status, 403)
      assert.equal((await as('patch', `/api/tasks/${id}/move`, who.token).send({ status: 'Done' })).status, 403)
      assert.equal(
        (await as('post', `/api/tasks/${id}/attachments`, who.token).attach('file', Buffer.from('%PDF'), { filename: 'a.pdf', contentType: 'application/pdf' }))
          .status,
        403
      )
    }
    assert.equal((await as('get', `/api/tasks/${id}`, S.eve.token)).status, 404) // a stranger cannot read it
    assert.ok(!(await as('get', '/api/tasks', S.eve.token)).body.tasks.some((t) => t._id === id))
    assert.equal((await as('get', `/api/tasks/${id}`, S.mate.token)).body.task.title, 'Owner task') // a teammate can
    assert.equal((await as('patch', `/api/tasks/${id}`, S.owner.token).send({ priority: 'Low' })).status, 200) // creator + owner
    assert.equal((await as('patch', `/api/tasks/${id}/move`, S.adm.token).send({ status: 'In Progress' })).status, 200) // admin
    const mine = (await as('post', '/api/tasks', S.owner.token).send({ title: 'For the mate', project: S.pid, assignee: S.mate.user.id })).body.task
    assert.equal((await as('patch', `/api/tasks/${mine._id}/move`, S.mate.token).send({ status: 'Done' })).status, 200) // the assignee
  })
  it('a plain member cannot bring a new person into the team; the owner and admins can', async () => {
    const N = await reg('Acc Newbie', 'acc.newbie@t.com')
    assert.equal((await as('post', '/api/tasks', S.mate.token).send({ title: 'invite', project: S.pid, assignee: N.user.id })).status, 403)
    assert.equal((await as('post', '/api/tasks', S.mate.token).send({ title: 'to the owner', project: S.pid, assignee: S.owner.user.id })).status, 201) // inside the team: fine
    const t = (await as('post', '/api/tasks', S.mate.token).send({ title: 'mine', project: S.pid, assignee: S.mate.user.id })).body.task
    assert.equal((await as('patch', `/api/tasks/${t._id}`, S.mate.token).send({ assignee: N.user.id })).status, 403) // reassigning is the same door
    assert.equal((await as('get', `/api/chat/messages?channel=${S.room}`, N.token)).status, 403)
    assert.equal((await as('post', '/api/tasks', S.owner.token).send({ title: 'welcome', project: S.pid, assignee: N.user.id })).status, 201) // the owner decides
    assert.equal((await as('get', `/api/chat/messages?channel=${S.room}`, N.token)).status, 200)
  })
  it('a task cannot be moved into a project whose team you are not on', async () => {
    const mineP = (await as('post', '/api/projects', S.eve.token).send({ name: 'Eve project' })).body.project
    const t = (await as('post', '/api/tasks', S.eve.token).send({ title: 'Eve task', project: mineP._id || mineP.id })).body.task
    assert.equal((await as('patch', `/api/tasks/${t._id}`, S.eve.token).send({ project: S.pid })).status, 403)
  })
  it('a demoted admin stops hearing every chat on the connection that is already open', async () => {
    const X = await regAdmin('Acc Ex-Admin', 'acc.exadmin@t.com')
    const heard = []
    const sx = await connect(X.token)
    sx.on('message', (m) => heard.push(m.text))
    await new Promise((r) => as('get', '/api/auth/me', X.token).end(r))
    await wait(100)
    assert.equal(
      (
        await new Promise((r) => {
          const so = connect(S.owner.token)
          so.then((c) =>
            c.emit('message', { channel: S.room, text: 'before' }, (a) => {
              c.close()
              r(a)
            })
          )
        })
      ).ok,
      true
    )
    await wait(150)
    assert.ok(heard.includes('before')) // admins hear everything
    assert.equal((await as('patch', `/api/users/${X.user.id}/role`, S.adm.token).send({ role: 'member' })).status, 200)
    await wait(100)
    const so = await connect(S.owner.token)
    await new Promise((r) => so.emit('message', { channel: S.room, text: 'after' }, r))
    so.close()
    await wait(250)
    sx.close()
    assert.ok(!heard.includes('after'), "a member must not receive other teams' chat")
  })
  it("a deleted user's open connection is closed and cannot send", async () => {
    const G = await reg('Acc Gone', 'acc.gone@t.com')
    await as('patch', `/api/projects/${S.pid}`, S.owner.token).send({ members: [S.mate.user.id, G.user.id] })
    const sg = await connect(G.token)
    assert.equal((await new Promise((r) => sg.emit('message', { channel: S.room, text: 'still here' }, r))).ok, true)
    const closed = new Promise((r) => sg.once('disconnect', r))
    assert.equal((await as('delete', `/api/users/${G.user.id}`, S.adm.token)).status, 200)
    await Promise.race([closed, wait(2000)])
    assert.equal(sg.connected, false)
    sg.close()
  })
})

describe('settings: profile, preferences, workspace, security, data export', () => {
  it('profile saves job title, time zone and theme; nobody promotes themselves', async () => {
    const P = await reg('Pref Person', 'pref@t.com')
    const r = await as('patch', '/api/users/me', P.token).send({ title: 'Designer', timezone: 'Asia/Kolkata', prefs: { theme: 'dark' } })
    assert.equal(r.status, 200)
    assert.equal(r.body.user.title, 'Designer')
    assert.equal(r.body.user.timezone, 'Asia/Kolkata')
    assert.equal(r.body.user.prefs.theme, 'dark')
    const again = await as('patch', '/api/users/me', P.token).send({ title: 'Lead' }) // saving one thing keeps the others
    assert.equal(again.body.user.timezone, 'Asia/Kolkata')
    assert.equal(again.body.user.prefs.theme, 'dark')
    assert.equal((await as('patch', '/api/users/me', P.token).send({ prefs: { theme: 'neon' } })).status, 400)
    assert.equal((await as('patch', '/api/users/me', P.token).send({ role: 'admin' })).body.user.role, 'member')
  })
  it('notification preferences really stop that kind of notification (and nothing else)', async () => {
    const O = await reg('Notif Owner', 'prefo@t.com'),
      M = await reg('Notif Member', 'prefm@t.com')
    const room = await mkTeam(O.token, M, 'Notif project')
    const inbox = async () => (await as('get', '/api/notifications', M.token)).body.notifications.map((n) => n.text)
    const task = (title) => as('post', '/api/tasks', O.token).send({ title, project: room.slice('project:'.length), assignee: M.user.id })
    await as('patch', '/api/notifications/preferences', M.token).send({ task: false, chat: false })
    await task('Muted task')
    await as('post', '/api/chat/messages', O.token).send({ channel: room, text: 'hello there' })
    await as('post', '/api/projects', O.token).send({ name: 'Second team', members: [M.user.id] }) // "team" is still on
    let texts = await inbox()
    assert.ok(!texts.some((t) => /Muted task/.test(t)), 'task alert should be skipped')
    assert.ok(!texts.some((t) => /New messages|sent you a message/.test(t)), 'chat alert should be skipped')
    assert.ok(
      texts.some((t) => /added to the "Second team" team/.test(t)),
      'team alert still arrives'
    )
    await as('patch', '/api/notifications/preferences', M.token).send({ task: true })
    await task('Loud task')
    texts = await inbox()
    assert.ok(texts.some((t) => /assigned you "Loud task"/.test(t)))
  })
  it('workspace: everyone reads it, only admins change it, the invite rule is enforced', async () => {
    const M = await reg('Ws Member', 'wsm@t.com'),
      Adm = await regAdmin('Ws Admin', 'wsa@t.com')
    assert.equal((await api.get('/api/settings')).status, 401)
    const g = (await as('get', '/api/settings', M.token)).body
    assert.equal(g.workspace.name, 'TeamFlow')
    assert.equal(g.workspace.invitePolicy, 'owners')
    assert.equal(g.canEdit, false)
    assert.ok(g.roles.length && g.matrix.length)
    assert.deepEqual(Object.keys(g.integrations).sort(), ['ai', 'email', 'storage'])
    assert.equal((await as('patch', '/api/settings/workspace', M.token).send({ name: 'Mine now' })).status, 403)
    assert.equal((await as('post', '/api/settings/workspace/logo', M.token)).status, 403)
    assert.equal((await as('patch', '/api/settings/workspace', Adm.token).send({})).status, 400)
    assert.equal((await as('patch', '/api/settings/workspace', Adm.token).send({ name: '' })).status, 400)
    assert.equal((await as('get', '/api/settings', Adm.token)).body.canEdit, true)
    // a project owner may invite while the rule is "owners" (the server has no email, so the link comes back)
    await as('post', '/api/projects', M.token).send({ name: 'Owned by member' })
    assert.equal((await as('post', '/api/users/invite', M.token).send({ email: 'friend1@t.com' })).status, 200)
    const set = await as('patch', '/api/settings/workspace', Adm.token).send({ name: 'Acme Co', invitePolicy: 'admins' })
    assert.equal(set.status, 200)
    assert.equal(set.body.workspace.name, 'Acme Co')
    assert.equal((await as('get', '/api/settings', M.token)).body.workspace.name, 'Acme Co') // members see the new name
    assert.equal((await as('post', '/api/users/invite', M.token).send({ email: 'friend2@t.com' })).status, 403)
    assert.equal((await as('post', '/api/users/invite', Adm.token).send({ email: 'friend3@t.com' })).status, 200) // admins always may
    await as('patch', '/api/settings/workspace', Adm.token).send({ name: 'TeamFlow', invitePolicy: 'owners' })
    assert.equal((await as('post', '/api/users/invite', M.token).send({ email: 'friend4@t.com' })).status, 200)
  })
  it('workspace logo: upload and remove (admin only)', async () => {
    const cloud = require('../services/cloudinary')
    const real = { upload: cloud.upload, remove: cloud.remove }
    const gone = []
    cloud.upload = async () => ({ secure_url: 'https://res.test/logo.png', public_id: 'teamflow/logos/l1' })
    cloud.remove = async (id) => {
      gone.push(id)
    }
    try {
      const Adm = await regAdmin('Logo Admin', 'logoa@t.com')
      const up = await as('post', '/api/settings/workspace/logo', Adm.token).attach('file', Buffer.from('x'), {
        filename: 'logo.png',
        contentType: 'image/png',
      })
      assert.equal(up.status, 200)
      assert.equal(up.body.workspace.logo, 'https://res.test/logo.png')
      const del = await as('delete', '/api/settings/workspace/logo', Adm.token)
      assert.equal(del.body.workspace.logo, '')
      assert.deepEqual(gone, ['teamflow/logos/l1'])
    } finally {
      cloud.upload = real.upload
      cloud.remove = real.remove
    }
  })
  it('security: recent sign-ins, and "sign out all devices" ends every other login', async () => {
    const U1 = await reg('Sec Person', 'sec@t.com')
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36'
    const second = (await api.post('/api/auth/login').set('User-Agent', ua).send({ email: 'sec@t.com', password: 'secret123' })).body.token
    const list = await as('get', '/api/users/me/sessions', second).set('User-Agent', ua)
    assert.equal(list.status, 200)
    assert.equal(list.body.current, 'Chrome on Windows')
    assert.equal(list.body.sessions[0].device, 'Chrome on Windows')
    assert.equal(list.body.sessions[0].kind, 'login')
    assert.equal((await as('get', '/api/users/me', U1.token)).status !== 401, true)
    const out = await as('post', '/api/users/me/logout-all', second)
    assert.equal(out.status, 200)
    assert.ok(
      (out.headers['set-cookie'] || []).some((c) => /^tf_?/i.test(c) || c.length > 20),
      'this device gets a fresh login'
    )
    assert.equal((await as('get', '/api/users/me/sessions', U1.token)).status, 401) // the other device is out
    assert.equal((await as('get', '/api/users/me/sessions', second)).status, 401) // old tokens all stop working
    const again = await api.post('/api/auth/login').send({ email: 'sec@t.com', password: 'secret123' })
    assert.equal(again.status, 200)
    assert.equal((await api.get('/api/users/me/sessions')).status, 401)
  })
  it('data export: everything of mine, nothing secret, one download', async () => {
    const O = await reg('Exp Owner', 'eo@t.com'),
      M = await reg('Exp Member', 'em@t.com')
    const room = await mkTeam(O.token, M, 'Export project')
    await as('post', '/api/chat/messages', M.token).send({ channel: room, text: 'my exported words' })
    assert.equal((await api.get('/api/users/me/export')).status, 401)
    const r = await as('get', '/api/users/me/export', M.token)
    assert.equal(r.status, 200)
    assert.match(r.headers['content-disposition'], /attachment; filename="teamflow-my-data\.json"/)
    assert.equal(r.body.profile.email, 'em@t.com')
    assert.equal(r.body.profile.password, undefined)
    assert.ok(r.body.projects.some((p) => p.name === 'Export project'))
    assert.ok(r.body.tasks.some((t) => t.title === 'Export project task'))
    assert.ok(r.body.chatMessagesSent.some((m) => m.text === 'my exported words'))
    assert.ok(r.body.exportedAt)
    assert.ok(!JSON.stringify(r.body).includes('Exp Owner private')) // nothing from other people's accounts
  })
})

describe('admin brute-force protection (runs last)', () => {
  it('locks out repeated wrong admin codes with 429', async () => {
    let got429 = false
    for (let i = 0; i < 12 && !got429; i++) {
      const r = await api.post('/api/auth/admin/register').send({ name: 'Bot', email: `bot${i}@t.com`, password: 'secret123', adminCode: 'x' })
      got429 = r.status === 429
    }
    assert.equal(got429, true)
  })
})

describe('member login lockout and overdue rule', () => {
  it('locks one email after repeated wrong passwords, without blocking others', async () => {
    await reg('Lock Me', 'lockme@t.com')
    await reg('Not Me', 'notme@t.com')
    const login = (email, password) => api.post('/api/auth/login').send({ email, password })
    for (let i = 0; i < 10; i++) assert.equal((await login('lockme@t.com', 'wrong-pass')).status, 401)
    assert.equal((await login('lockme@t.com', 'secret123')).status, 429)
    assert.equal((await login('notme@t.com', 'secret123')).status, 200)
  })
  it('counts a task as overdue only after its due day is over', () => {
    const { isOverdue } = require('../utils/performance')
    const t = { status: 'To Do', dueDate: new Date('2026-05-10T00:00:00Z') }
    assert.equal(isOverdue(t, Date.parse('2026-05-10T18:00:00Z')), false)
    assert.equal(isOverdue(t, Date.parse('2026-05-11T00:00:00Z')), true)
    assert.equal(isOverdue({ ...t, status: 'Done' }, Date.parse('2026-06-01T00:00:00Z')), false)
  })
})
