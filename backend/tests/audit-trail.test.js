// Audit Trail with a real database: who sees what (admin / project owner / employee), old and new values,
// filters, the chart, security events, CSV + PDF export, and "nothing secret, nothing editable".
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

let mongod, api, admin, owner, mate, outsider, project, task
const bearer = (t) => ({ Authorization: `Bearer ${t}` })
const reg = async (path, body) => (await api.post(path).send({ password: 'secret123', ...body })).body
const idOf = (o) => (o.project || o.task || o).id || (o.project || o.task || o)._id
const get = (url, who) => api.get(url).set(bearer(who.token))
// rows are written just after the answer is sent, so tests wait for them
const waitFor = async (fn) => {
  for (let i = 0; i < 40; i++) {
    const v = await fn()
    if (v) return v
    await new Promise((r) => setTimeout(r, 50))
  }
  return fn()
}
const rows = async (who, q = '') => (await get(`/api/audit?days=1&limit=100${q}`, who)).body.rows
const row = (who, find, q = '') => waitFor(async () => (await rows(who, q)).find(find))

before(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI)
  else {
    mongod = await MongoMemoryServer.create()
    await mongoose.connect(mongod.getUri())
  }
  await mongoose.connection.dropDatabase()
  api = request(require('../app'))
  admin = await reg('/api/auth/admin/register', { name: 'Ada Admin', email: 'ada@t.dev', adminCode: 'test-admin-code' })
  owner = await reg('/api/auth/register', { name: 'Olive Owner', email: 'olive@t.dev' })
  mate = await reg('/api/auth/register', { name: 'Mia Mate', email: 'mia@t.dev' })
  outsider = await reg('/api/auth/register', { name: 'Omar Outsider', email: 'omar@t.dev' })
  project = (
    await api
      .post('/api/projects')
      .set(bearer(owner.token))
      .send({ name: 'AI Innovation', members: [mate.user.id] })
  ).body
  task = (
    await api
      .post('/api/tasks')
      .set(bearer(mate.token))
      .send({ title: 'API Testing', project: idOf(project) })
  ).body
  await api
    .patch(`/api/tasks/${idOf(task)}/move`)
    .set(bearer(mate.token))
    .send({ status: 'In Progress' })
})
after(async () => {
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('who can open it', () => {
  it('needs a login, and has no way to edit or delete a row', async () => {
    assert.equal((await api.get('/api/audit')).status, 401)
    const any = (await rows(admin))[0]
    for (const m of ['patch', 'put', 'delete']) assert.equal((await api[m](`/api/audit/${any.id}`).set(bearer(admin.token))).status, 404)
  })
  it('admin sees the whole system', async () => {
    const r = await row(admin, (x) => x.action === 'Updated Task')
    assert.ok(r)
    assert.equal((await get('/api/audit', admin)).body.scope.level, 'admin')
    assert.ok((await rows(admin)).some((x) => x.user === 'Omar Outsider')) // sign-up of someone with no project
  })
  it('a project owner sees the team activity of their project, not other people', async () => {
    const r = await row(owner, (x) => x.action === 'Updated Task' && x.user === 'Mia Mate')
    assert.ok(r, "the teammate's change in the owner's project")
    assert.equal(r.project.name, 'AI Innovation')
    assert.equal((await get('/api/audit', owner)).body.scope.level, 'manager')
    assert.ok(!(await rows(owner)).some((x) => x.user === 'Omar Outsider'))
  })
  it('an employee sees only their own actions', async () => {
    await row(mate, (x) => x.action === 'Updated Task')
    const mine = await rows(mate)
    assert.equal((await get('/api/audit', mate)).body.scope.level, 'employee')
    assert.ok(mine.length >= 2)
    assert.ok(mine.every((x) => x.user === 'Mia Mate'))
    assert.ok(!mine.some((x) => x.action === 'Created Project')) // the owner's action
    assert.ok(!(await rows(outsider)).some((x) => x.user !== 'Omar Outsider'))
  })
  it("a filter cannot widen the view: asking for somebody else's rows returns nothing", async () => {
    const r = await get(`/api/audit?days=1&user=${owner.user.id}`, outsider)
    assert.equal(r.status, 200)
    assert.equal(r.body.total, 0)
  })
  it('the IP address is shown for own rows and to admins, hidden from a project owner for others', async () => {
    assert.ok((await row(admin, (x) => x.action === 'Updated Task')).ip)
    assert.ok((await row(mate, (x) => x.action === 'Updated Task')).ip)
    assert.equal((await row(owner, (x) => x.action === 'Updated Task' && x.user === 'Mia Mate')).ip, null)
  })
})

describe('what was changed', () => {
  it('a task update keeps the old value, the new value and the project', async () => {
    const r = await row(admin, (x) => x.action === 'Updated Task' && x.changes.length)
    assert.deepEqual(r.changes, [{ field: 'status', from: 'To Do', to: 'In Progress' }])
    assert.equal(r.project.name, 'AI Innovation')
    assert.equal(r.user, 'Mia Mate')
    assert.equal(r.resource, 'Task')
  })
  it('a role change keeps both roles and is a security event', async () => {
    await api.patch(`/api/users/${outsider.user.id}/role`).set(bearer(admin.token)).send({ role: 'admin' })
    await api.patch(`/api/users/${outsider.user.id}/role`).set(bearer(admin.token)).send({ role: 'member' })
    const r = await row(admin, (x) => x.action === 'Changed Role' && x.changes[0]?.to === 'admin')
    assert.deepEqual(r.changes, [{ field: 'role', from: 'member', to: 'admin' }])
    assert.equal(r.security, true)
  })
  it('a created project belongs to itself', async () => {
    const r = await row(owner, (x) => x.action === 'Created Project')
    assert.equal(r.project.name, 'AI Innovation')
  })
})

describe('filters, chart and cards', () => {
  it('filter by project, user and action', async () => {
    const pid = idOf(project)
    assert.ok((await rows(admin, `&project=${pid}`)).every((x) => x.project?.id === pid))
    assert.ok((await rows(admin, `&user=${mate.user.id}`)).every((x) => x.userId === mate.user.id))
    assert.ok((await rows(admin, '&action=Updated Task')).every((x) => x.action === 'Updated Task'))
    assert.ok((await rows(admin, '&action=@security')).every((x) => x.security))
    assert.ok((await rows(admin, '&q=api testing')).length >= 1)
  })
  it('the cards count actions, active users, projects and security events with the options for the filters', async () => {
    const d = (await get('/api/audit?days=30', admin)).body
    assert.ok(d.stats.total.value >= 6)
    assert.ok(d.stats.activeUsers.value >= 3)
    assert.equal(d.stats.projects.value, 1)
    assert.ok(d.stats.security.value >= 1)
    assert.ok(d.options.users.some((u) => u.name === 'Mia Mate'))
    assert.ok(d.options.projects.some((p) => p.name === 'AI Innovation'))
    assert.ok(d.options.actions.includes('Updated Task'))
  })
  it('the chart has one point per day and the top actions add up to a percentage', async () => {
    const o = (await get('/api/audit/overview?days=7', admin)).body
    assert.equal(o.series.length, 7)
    assert.equal(
      o.series.reduce((s, p) => s + p.actions, 0),
      o.total
    )
    assert.ok(o.top.length >= 1 && o.top.length <= 5)
    assert.ok(o.top.every((t) => t.percent >= 0 && t.percent <= 100))
    assert.equal((await get('/api/audit/overview?days=1', admin)).body.series.length, 24)
  })
})

describe('security events', () => {
  it('failed logins are listed, a burst from one address is flagged as suspicious, and the password is never stored', async () => {
    for (let i = 0; i < 5; i++) await api.post('/api/auth/login').send({ email: 'ada@t.dev', password: `Wr0ng-Passw0rd-${i}!` })
    const s = await waitFor(async () => {
      const x = (await get('/api/audit/security?days=1', admin)).body
      return x.failedLogins >= 5 && x
    })
    assert.ok(s.failedLogins >= 5)
    assert.ok(s.permissionChanges >= 2)
    assert.ok(s.suspicious.some((x) => x.type === 'Repeated failed logins'))
    const everything = JSON.stringify([(await get('/api/audit?days=1&limit=100', admin)).body, s])
    assert.ok(!/Wr0ng-Passw0rd|secret123|test-admin-code/.test(everything))
    assert.ok(!(await get('/api/audit/security?days=1', mate)).body.suspicious.length) // admin-only check
  })
})

describe('export', () => {
  it('CSV: a file with old -> new values, and the export itself is logged', async () => {
    const r = await get('/api/audit/export?days=1&format=csv', admin)
    assert.equal(r.status, 200)
    assert.match(r.headers['content-type'], /text\/csv/)
    assert.match(r.headers['content-disposition'], /teamflow-audit-.*\.csv/)
    assert.ok(r.text.includes('status: To Do -> In Progress'))
    assert.ok(r.text.includes('AI Innovation'))
    assert.ok(await row(admin, (x) => x.action === 'Exported audit logs' && /CSV/.test(x.details)))
  })
  it('PDF: a real PDF file', async () => {
    const r = await get('/api/audit/export?days=1&format=pdf', admin)
      .buffer(true)
      .parse((res, cb) => {
        const c = []
        res.on('data', (d) => c.push(d))
        res.on('end', () => cb(null, Buffer.concat(c)))
      })
    assert.equal(r.status, 200)
    assert.match(r.headers['content-type'], /application\/pdf/)
    assert.equal(r.body.subarray(0, 5).toString(), '%PDF-')
  })
  it('a person only exports what they may see', async () => {
    const r = await get('/api/audit/export?days=1&format=csv', mate)
    assert.ok(!r.text.includes('Omar Outsider'))
    assert.ok(r.text.includes('Mia Mate'))
  })
})

describe('nothing is edited or deleted behind the scenes', () => {
  it('the model refuses updates and deletes', async () => {
    const AuditLog = require('../models/AuditLog')
    await assert.rejects(AuditLog.updateOne({}, { $set: { action: 'x' } }), /append-only/)
    await assert.rejects(AuditLog.deleteMany({}), /append-only/)
  })
})
