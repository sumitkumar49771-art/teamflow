// Pure maths first (fixed clock, no database), then the API with a real database: visibility, filters, exports.
process.env.JWT_SECRET = 'test-secret'
process.env.NODE_ENV = 'test'
process.env.ADMIN_CODE = 'test-admin-code'
for (const k of ['GEMINI_API_KEY', 'CLOUDINARY_URL', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) process.env[k] = ''
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { buildAnalytics } = require('../utils/analytics')

const NOW = Date.UTC(2026, 11, 20, 12) // Sun 20 Dec 2026, noon UTC
const at = (daysAgo, h = 9) => new Date(Date.UTC(2026, 11, 20 - daysAgo, h))
const users = [
  { _id: 'u1', name: 'Sumit', createdAt: at(60) },
  { _id: 'u2', name: 'Priya', createdAt: at(2) },
  { _id: 'u3', name: 'Amit', createdAt: at(50) },
]
const projects = [
  { _id: 'p1', name: 'Web App', status: 'In Progress', owner: 'u1', members: ['u2'], createdAt: at(40), dueDate: at(-20) },
  { _id: 'p2', name: 'Mobile App', status: 'In Progress', owner: 'u1', members: ['u3'], createdAt: at(5), dueDate: at(10) }, // created in the last 30 days, already late
]
let n = 0
const task = (o) => ({ _id: `t${++n}`, title: `Task ${n}`, status: 'To Do', priority: 'Medium', createdBy: 'u1', createdAt: at(20), ...o })
const tasks = [
  task({ project: 'p1', assignee: 'u1', status: 'Done', createdAt: at(25), completedAt: at(3), dueDate: at(2) }), // done 3 days ago, on time
  task({ project: 'p1', assignee: 'u1', status: 'Done', createdAt: at(25), completedAt: at(10), dueDate: at(12), priority: 'High' }), // done 10 days ago, 2 days late
  task({ project: 'p1', assignee: 'u2', status: 'Done', createdAt: at(50), completedAt: at(45) }), // before the 30-day window, in the previous 30 days? (45 days ago: yes)
  task({ project: 'p1', assignee: 'u2', status: 'In Progress', dueDate: at(1) }), // overdue (due 19 Dec, over by 20 Dec noon)
  task({ project: 'p1', assignee: 'u2', status: 'Review' }),
  task({ project: 'p2', assignee: 'u3', status: 'To Do', priority: 'High', dueDate: at(8) }), // overdue
  task({ project: 'p2', assignee: 'u3', status: 'To Do', priority: 'High', dueDate: at(8) }), // overdue
  task({ project: 'p2', assignee: 'u3', status: 'To Do', priority: 'Low', dueDate: at(-5) }), // not due yet
]
const run = (o = {}) => buildAnalytics({ tasks, projects, users, now: NOW, days: 30, ...o })

describe('analytics maths', () => {
  const a = run()
  it('the four cards come from the records', () => {
    assert.equal(a.cards.projects.value, 2)
    assert.equal(a.cards.projects.delta, 1) // Mobile App is new in the period
    assert.equal(a.cards.completed.value, 2)
    assert.equal(a.cards.completed.delta, 1) // 2 now vs 1 (45 days ago) in the 30 days before
    assert.equal(a.cards.pending.value, 5)
    assert.equal(a.cards.overdue.value, 3)
    assert.equal(a.cards.overdue.good, false) // more late work than at the start of the period
    assert.equal(a.cards.completed.spark.length, 8)
    assert.equal(
      a.cards.completed.spark.reduce((x, y) => x + y, 0),
      2
    )
  })
  it('progress is Done / In Progress+Review / To Do of the same tasks', () => {
    assert.deepEqual([a.progress.completed, a.progress.inProgress, a.progress.notStarted, a.progress.total], [3, 2, 3, 8])
    assert.equal(a.progress.percent, 38)
    assert.equal(a.progress.byProject.find((p) => p.name === 'Web App').percent, 60)
  })
  it('distribution by priority and status adds up', () => {
    const hi = a.distribution.byPriority.find((p) => p.priority === 'High')
    assert.equal(hi.total, 3)
    assert.equal(hi['To Do'], 2)
    assert.equal(hi.Done, 1)
    assert.equal(
      a.distribution.byStatus.reduce((s, x) => s + x.total, 0),
      tasks.length
    )
  })
  it('team performance credits the assignee', () => {
    const sumit = a.team.find((m) => m.name === 'Sumit')
    const amit = a.team.find((m) => m.name === 'Amit')
    assert.equal(sumit.assigned, 2)
    assert.equal(sumit.done, 2)
    assert.equal(sumit.rate, 100)
    assert.equal(sumit.onTimeRate, 50)
    assert.equal(amit.done, 0)
    assert.equal(amit.overdue, 2)
    assert.equal(a.team[0].name, 'Sumit') // most completed in the period first
  })
  it('daily / weekly / monthly trend counts tasks created and completed in each slice', () => {
    const d = run({ granularity: 'day' }).trend.points
    assert.equal(d.length, 30)
    assert.equal(
      d.reduce((s, p) => s + p.completed, 0),
      2
    ) // only the two inside the last 30 days
    assert.equal(d[d.length - 1].label, '20 Dec')
    assert.equal(d[d.length - 4].label, '17 Dec')
    assert.equal(d[d.length - 4].completed, 1) // finished 3 days ago
    const w = run({ granularity: 'week' }).trend.points
    assert.equal(w.length, 5)
    assert.equal(
      w.reduce((s, p) => s + p.completed, 0),
      2
    )
    const m = run({ granularity: 'month' }).trend.points
    assert.equal(m.length, 6)
    assert.equal(m[m.length - 1].completed, 2) // both in December
  })
  it('compares this month so far with last month', () => {
    assert.equal(a.compare.current.completed, 2)
    assert.equal(a.compare.previous.completed, 1) // one task was finished in November
    assert.equal(a.compare.change.completed, 100)
    assert.equal(run({ tasks: tasks.filter((t) => t.completedAt && new Date(t.completedAt) > new Date(Date.UTC(2026, 11, 1))) }).compare.change.completed, null) // nothing last month: no % change can be given
    assert.match(a.compare.current.label, /Dec 2026/)
    assert.equal(a.compare.current.projectsCreated, 1)
  })
  it('insights quote real numbers and never invent a goal', () => {
    const text = a.insights.map((i) => i.text).join(' | ')
    assert.match(text, /higher than the previous 30 days \(2 vs 1/) // 100% higher
    assert.match(text, /3 tasks are overdue, most of them \(2\) in Mobile App/)
    assert.ok(!/goal|quarter/i.test(text))
  })
  it('recent activity is real events, newest first', () => {
    assert.ok(a.recent.length > 0 && a.recent.length <= 8)
    assert.ok(a.recent.every((e, i) => i === 0 || a.recent[i - 1].at >= e.at))
    assert.ok(a.recent.some((e) => e.kind === 'member' && /Priya/.test(e.text)))
  })
  it('an empty workspace is all zeros with an honest message', () => {
    const e = buildAnalytics({ tasks: [], projects: [], users: [], now: NOW, days: 7 })
    assert.equal(e.cards.completed.value, 0)
    assert.equal(e.progress.percent, 0)
    assert.equal(e.trend.points.length, 7)
    assert.match(e.insights[0].text, /No tasks/)
  })
  it('bad range / granularity fall back to safe defaults', () => {
    const b = run({ days: '9999', granularity: 'hourly' })
    assert.equal(b.meta.days, 30)
    assert.equal(b.meta.granularity, 'week')
  })
})

describe('analytics API', () => {
  const mongoose = require('mongoose')
  const request = require('supertest')
  const { MongoMemoryServer } = require('mongodb-memory-server')
  let mongod, server, api
  const U = {}
  const get = (p, t) => api.get(p).set('Authorization', `Bearer ${t}`)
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
    const reg = async (name, email) => (await api.post('/api/auth/register').send({ name, email, password: 'secret123' })).body
    U.A = (await api.post('/api/auth/admin/register').send({ name: 'Rohit', email: 'r@a.com', password: 'secret123', adminCode: process.env.ADMIN_CODE })).body
    U.B = await reg('Priya', 'p@a.com')
    U.C = await reg('Outsider', 'o@a.com')
    const Project = mongoose.model('Project'),
      Task = mongoose.model('Task')
    U.p1 = await Project.create({ name: 'Visible', owner: U.A.user.id, members: [U.B.user.id] })
    U.p2 = await Project.create({ name: 'Hidden', owner: U.A.user.id })
    const mk = (o) => Task.create({ title: 'T', createdBy: U.A.user.id, ...o })
    await mk({ project: U.p1._id, assignee: U.B.user.id, status: 'Done', completedAt: new Date() })
    await mk({ project: U.p1._id, assignee: U.B.user.id })
    await mk({ project: U.p2._id, assignee: U.A.user.id })
  })
  after(async () => {
    await new Promise((r) => server.io.close(r))
    await mongoose.disconnect()
    if (mongod) await mongod.stop()
  })

  it('needs a login', async () => assert.equal((await api.get('/api/analytics/overview')).status, 401))
  it('admin sees the whole workspace, a member only what they may see', async () => {
    const a = (await get('/api/analytics/overview?days=30', U.A.token)).body,
      b = (await get('/api/analytics/overview?days=30', U.B.token)).body
    assert.equal(a.progress.total, 3)
    assert.equal(a.cards.projects.value, 2)
    assert.equal(b.progress.total, 2)
    assert.equal(b.cards.projects.value, 1)
    assert.ok(!b.filters.projects.some((p) => p.name === 'Hidden'))
    const c = (await get('/api/analytics/overview', U.C.token)).body
    assert.equal(c.progress.total, 0)
    assert.equal(c.cards.projects.value, 0) // sees nothing of others
  })
  it('project and member filters narrow the numbers; a hidden project is refused', async () => {
    const a = (await get(`/api/analytics/overview?project=${U.p1._id}`, U.A.token)).body
    assert.equal(a.progress.total, 2)
    assert.equal(a.meta.projectName, 'Visible')
    const m = (await get(`/api/analytics/overview?member=${U.B.user.id}`, U.A.token)).body
    assert.equal(m.progress.total, 2)
    assert.equal(m.meta.memberName, 'Priya')
    assert.equal((await get(`/api/analytics/overview?project=${U.p2._id}`, U.B.token)).status, 404)
    assert.equal((await get('/api/analytics/overview?project=nope', U.A.token)).status, 404)
  })
  it('exports a real PDF and a real Excel file', async () => {
    const bin = (res, cb) => {
      const ch = []
      res.on('data', (c) => ch.push(c))
      res.on('end', () => cb(null, Buffer.concat(ch)))
    }
    const pdf = await get('/api/analytics/export?format=pdf', U.A.token).buffer(true).parse(bin)
    assert.equal(pdf.status, 200)
    assert.match(pdf.headers['content-type'], /pdf/)
    assert.equal(pdf.body.slice(0, 5).toString(), '%PDF-')
    const x = await get('/api/analytics/export?format=xlsx&days=7', U.A.token).buffer(true).parse(bin)
    assert.equal(x.status, 200)
    assert.match(x.headers['content-type'], /spreadsheetml/)
    assert.equal(x.body.slice(0, 2).toString(), 'PK') // an .xlsx is a zip
    const ExcelJS = require('exceljs')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(x.body)
    assert.deepEqual(wb.worksheets.map((w) => w.name).slice(0, 2), ['Summary', 'Projects'])
    assert.equal(wb.getWorksheet('Summary').getRow(4).getCell(2).value, 2)
    assert.equal((await get('/api/analytics/export?format=doc', U.A.token)).status, 400)
  })
  it('AI summary falls back to the rule-based insights when no AI key is set', async () => {
    const r = await api.post('/api/analytics/ai-summary').set('Authorization', `Bearer ${U.A.token}`).send({ days: 30 })
    assert.equal(r.status, 200)
    assert.equal(r.body.mode, 'auto')
    assert.ok(r.body.text.length > 10)
  })
})
