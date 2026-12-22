// Audit trail, Security overview, System status and Risk history.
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

let mongod, api, admin, member, other, project
const bearer = (t) => ({ Authorization: `Bearer ${t}` })
const reg = async (path, body) => (await api.post(path).send({ password: 'secret123', ...body })).body
const idOf = (o) => (o.project || o.task || o).id || (o.project || o.task || o)._id
// the audit row is written just AFTER the answer is sent (it must never slow a request down), so tests wait for it
const waitFor = async (fn) => {
  for (let i = 0; i < 40; i++) {
    const v = await fn()
    if (v) return v
    await new Promise((r) => setTimeout(r, 50))
  }
  return fn()
}
const row = (find, q = '') => waitFor(async () => (await audit(q)).rows.find(find))
const get = (url, who) => api.get(url).set(bearer(who.token))
const audit = async (q = '') => (await get(`/api/admin/audit?days=1${q}`, admin)).body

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
  other = await reg('/api/auth/register', { name: 'Omar Other', email: 'omar@t.dev' })
})
after(async () => {
  await mongoose.disconnect()
  if (mongod) await mongod.stop()
})

describe('admin-only pages', () => {
  for (const url of ['/api/admin/audit', '/api/admin/audit/export', '/api/admin/security', '/api/admin/system']) {
    it(`${url}: member 403, nobody 401, admin 200`, async () => {
      assert.equal((await get(url, member)).status, 403)
      assert.equal((await api.get(url)).status, 401)
      assert.equal((await get(url, admin)).status, 200)
    })
  }
})

describe('audit trail', () => {
  it('sign-up and sign-in are recorded under Security, with the device and address', async () => {
    const { rows } = await audit('&module=Security')
    const hit = rows.find((r) => r.action === 'Signed up' && r.user === 'Mia Member')
    assert.ok(hit, 'sign-up row')
    assert.ok(hit.ip)
    assert.match(hit.details, /\w/)
  })
  it('creating a project and a task writes rows with the person, action, module and name', async () => {
    project = (await api.post('/api/projects').set(bearer(member.token)).send({ name: 'Website Redesign' })).body
    const task = (
      await api
        .post('/api/tasks')
        .set(bearer(member.token))
        .send({ title: 'Design the home page', project: idOf(project) })
    ).body
    const p = await row((r) => r.action === 'Created Project' && r.details === 'Website Redesign')
    assert.equal(p.user, 'Mia Member')
    assert.equal(p.module, 'Projects')
    assert.equal(p.details, 'Website Redesign')
    assert.equal(p.role, 'member')
    assert.ok(await row((r) => r.action === 'Created Task' && r.details === 'Design the home page'))
    // moving the task names it and the new status
    await api
      .patch(`/api/tasks/${idOf(task)}/move`)
      .set(bearer(member.token))
      .send({ status: 'Done' })
    assert.ok(await row((r) => r.action === 'Updated Task' && r.details === 'Design the home page: status → Done'))
  })
  it('a refused request writes nothing', async () => {
    await new Promise((r) => setTimeout(r, 300)) // let earlier rows land first
    const before = (await audit()).total
    await api.delete(`/api/projects/${idOf(project)}`).set(bearer(other.token)) // not the owner: 403
    await new Promise((r) => setTimeout(r, 300))
    assert.equal((await audit()).total, before)
  })
  it('a deleted project is still named in the row', async () => {
    const p = (await api.post('/api/projects').set(bearer(member.token)).send({ name: 'Temporary' })).body
    assert.equal((await api.delete(`/api/projects/${idOf(p)}`).set(bearer(member.token))).status, 200)
    assert.ok(await row((r) => r.action === 'Deleted Project' && r.details === 'Temporary'))
  })
  it('changing a role is a security event that names both sides', async () => {
    assert.equal((await api.patch(`/api/users/${other.user.id}/role`).set(bearer(admin.token)).send({ role: 'admin' })).status, 200)
    await api.patch(`/api/users/${other.user.id}/role`).set(bearer(admin.token)).send({ role: 'member' })
    const hit = await row((r) => r.action === 'Changed Role' && r.details === 'Omar Other → admin', '&module=Security')
    assert.ok(hit)
    assert.equal(hit.user, 'Ada Admin')
  })
  it('a failed login is recorded with the e-mail that was tried, and counted in the cards', async () => {
    await api.post('/api/auth/login').send({ email: 'mia@t.dev', password: 'wrong-password' })
    const d = await audit('&q=Failed')
    const bad = d.rows.find((r) => r.action === 'Failed login')
    assert.ok(bad)
    assert.equal(bad.user, 'mia@t.dev')
    assert.equal(bad.userId, null)
    assert.equal(bad.module, 'Security')
    assert.ok(d.stats.failedLogins.value >= 1)
  })
  it('filters by module, searches text, and pages', async () => {
    const tasks = await audit('&module=Tasks')
    assert.ok(tasks.rows.length && tasks.rows.every((r) => r.module === 'Tasks'))
    assert.ok((await audit('&q=redesign')).rows.every((r) => /redesign/i.test(`${r.user} ${r.action} ${r.details} ${r.module}`)))
    const paged = await audit('&limit=2&page=2')
    assert.equal(paged.page, 2)
    assert.ok(paged.rows.length <= 2)
    assert.ok(paged.pages >= 2)
    assert.ok(paged.modules.includes('Projects'))
    for (const k of ['total', 'security', 'activeUsers', 'failedLogins']) assert.equal(typeof paged.stats[k].value, 'number')
    assert.equal((await audit('&q=.*')).total, 0, 'a search is text, not a pattern')
  })
  it('CSV export: a download, with formulas switched off', async () => {
    await api.post('/api/projects').set(bearer(member.token)).send({ name: '=HYPERLINK("http://evil.example")' })
    await row((x) => x.details.startsWith('=HYPERLINK'))
    const r = await get('/api/admin/audit/export?days=1', admin)
    assert.match(r.headers['content-type'], /text\/csv/)
    assert.match(r.headers['content-disposition'], /attachment; filename="teamflow-audit-\d{4}-\d{2}-\d{2}\.csv"/)
    assert.ok(r.text.startsWith('\ufeff"Time (UTC)","User","Role","Action","Module","Details","IP address"'))
    assert.ok(r.text.includes(`"'=HYPERLINK(""http://evil.example"")"`))
    assert.ok(!r.text.includes(',"=HYPERLINK'))
  })
})

describe('security overview', () => {
  let s
  before(async () => {
    s = (await get('/api/admin/security', admin)).body
  })
  it('lists the roles with real user counts', () => {
    const ids = s.roles.map((r) => r.id)
    assert.deepEqual(ids, ['admin', 'member'])
    assert.equal(s.roles[0].users, 1 + 0)
    assert.equal(s.roles[1].users, 2)
  })
  it('the matrix agrees with what the server really enforces for the admin-only rows', async () => {
    const adminOnly = s.matrix.filter((m) => m.member[0] === 'none' && m.admin[0] === 'full')
    assert.ok(adminOnly.length >= 5)
    // each of these rows is backed by a guard; prove three of them
    assert.equal((await api.patch(`/api/users/${other.user.id}/role`).set(bearer(member.token)).send({ role: 'admin' })).status, 403)
    assert.equal((await get('/api/analytics/summary', member)).status, 403)
    assert.equal((await get('/api/users/logins', member)).status, 403)
    assert.ok(s.matrix.every((m) => ['full', 'own', 'none'].includes(m.admin[0]) && ['full', 'own', 'none'].includes(m.member[0])))
  })
  it('settings checks report pass or fail, and never the secrets themselves', () => {
    const c = Object.fromEntries(s.status.checks.map((x) => [x.id, x.ok]))
    assert.equal(c.jwt, true)
    assert.equal(c.admin, true)
    assert.equal(c.https, false)
    assert.equal(c.db, true)
    assert.equal(s.status.secure, false)
    assert.ok(s.status.issues >= 1)
    const text = JSON.stringify(s)
    assert.ok(!text.includes(process.env.JWT_SECRET))
    assert.ok(!text.includes(process.env.ADMIN_CODE))
  })
  it('shows sign-ins and failed logins of the last 24 hours, users with last sign-in, and security events', () => {
    assert.ok(s.status.signedIn24h >= 3)
    assert.ok(s.status.failedLogins24h >= 1)
    assert.ok(s.users.find((u) => u.email === 'mia@t.dev').lastSignIn)
    assert.ok(s.events.length && s.events.every((e) => e.module === 'Security'))
    assert.ok(s.roleChanges.length)
  })
})

describe('system status', () => {
  it('reports real health, services, request metrics, and says tests are not connected when no repository is set', async () => {
    const r = (await get('/api/admin/system', admin)).body
    assert.ok(r.uptimeSeconds >= 0)
    assert.match(r.nodeVersion, /^v\d+/)
    const svc = Object.fromEntries(r.services.map((x) => [x.name, x.state]))
    assert.equal(svc.Backend, 'healthy')
    assert.equal(svc.Database, 'healthy')
    assert.equal(svc['AI services'], 'off')
    assert.equal(svc['File uploads'], 'off')
    assert.ok(r.metrics.requests >= 1, 'earlier requests were counted')
    assert.equal(r.metrics.series.length, 15)
    assert.equal(r.ci.configured, false)
  })
  it('a malformed GITHUB_REPO is refused instead of being put into a URL', async () => {
    process.env.GITHUB_REPO = '../../evil'
    try {
      assert.equal((await get('/api/admin/system', admin)).body.ci.configured, false)
    } finally {
      process.env.GITHUB_REPO = ''
    }
  })
})

describe('risk history', () => {
  it('returns weekly points, the current level, an insight and the reasons', async () => {
    await api
      .post('/api/tasks')
      .set(bearer(member.token))
      .send({ title: 'Late one', project: idOf(project), dueDate: '2020-01-01' })
    const r = (await get('/api/analytics/risk-history?months=3', member)).body
    assert.equal(r.months, 3)
    assert.ok(r.points.length >= 13)
    assert.match(r.points.at(-1).date, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(['Low', 'Medium', 'High', 'Not enough data'].includes(r.current.level))
    assert.equal(typeof r.insight, 'string')
    assert.equal(r.activeProjects, 1)
    assert.equal(r.highest.name, 'Website Redesign')
    assert.ok(r.factors[0].reason)
  })
  it('a person sees only their own projects; an admin sees all; a bad project filter is empty', async () => {
    assert.equal((await get('/api/analytics/risk-history', other)).body.activeProjects, 0)
    assert.equal((await get('/api/analytics/risk-history', other)).body.current.score, null)
    assert.ok((await get('/api/analytics/risk-history', admin)).body.activeProjects >= 1)
    assert.equal((await get('/api/analytics/risk-history?project=000000000000000000000000', admin)).body.activeProjects, 0)
  })
  it('months is limited to 1 to 12', async () => {
    assert.equal((await get('/api/analytics/risk-history?months=99', admin)).body.months, 12)
    assert.equal((await get('/api/analytics/risk-history?months=-5', admin)).body.months, 1)
  })
})

describe('moving a task', () => {
  it('is recorded only when the status really changes', async () => {
    const task = idOf((await api.post('/api/tasks').set(bearer(admin.token)).send({ title: 'Move me' })).body)
    const move = (status) => api.patch(`/api/tasks/${task}/move`).set(bearer(admin.token)).send({ status })
    const moves = async () => (await audit('&q=Move me')).rows.filter((r) => r.details.includes('status'))
    assert.equal((await move('To Do')).status, 200)
    assert.equal((await move('Done')).status, 200)
    await waitFor(async () => (await moves()).length)
    assert.deepEqual(
      (await moves()).map((r) => r.details),
      ['Move me: status → Done']
    )
  })
})
