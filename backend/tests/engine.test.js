const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
process.env.ADMIN_CODE = 'test-admin-code'
const app = require('../app')
const G = require('../utils/graph')
const safeHttp = require('../utils/safeHttp')
const scheduler = require('../services/scheduler')
const emailMod = require('../services/email')

let db, srv, base
const sent = []
emailMod.configured = () => true
emailMod.send = async (m) => {
  sent.push(m)
  return 'stub'
} // no real mail in tests
const call = async (token, method, url, body, raw) => {
  const r = await fetch(base + url, {
    method,
    headers: { ...(!raw && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
    body: raw ? body : body && JSON.stringify(body),
  })
  const text = await r.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = text
  }
  return { code: r.status, data }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const finished = async (filter) => {
  const end = Date.now() + 6000
  for (;;) {
    const r = await require('../models/WorkflowRun').findOne(filter).sort('-startedAt')
    if (r && r.status !== 'running') return r
    if (Date.now() > end) throw new Error('the run did not finish')
    await sleep(40)
  }
}
const until = async (fn) => {
  const end = Date.now() + 6000
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out')
    await sleep(40)
  }
}
// g([[id, type, config]...], [[from, handle, to]...])
const g = (nodes, edges = []) => ({
  nodes: nodes.map(([id, type, config = {}], i) => ({ id, type, x: 0, y: i * 100, config })),
  edges: edges.map(([source, sourceHandle, target], i) => ({ id: `e${i}`, source, sourceHandle, target })),
})

let owner, member, outsider, admin, me, mem, proj, url
const save = (body, token = owner) => call(token, 'POST', url, { name: 'Flow', enabled: true, ...body })
const notes = (u) => require('../models/Notification').find({ user: u._id }).lean()
const records = (wf) => require('../models/WorkflowRecord').find({ workflow: wf }).sort('createdAt').lean()

before(async () => {
  db = await MongoMemoryServer.create()
  await mongoose.connect(db.getUri())
  srv = app.listen(0)
  base = `http://localhost:${srv.address().port}/api`
  const reg = async (name) => (await call(null, 'POST', '/auth/register', { name, email: `${name}@t.com`, password: 'Passw0rd!23' })).data.token
  ;[owner, member, outsider] = [await reg('owner'), await reg('member'), await reg('outsider')]
  admin = (await call(null, 'POST', '/auth/admin/register', { name: 'boss', email: 'boss@t.com', password: 'Passw0rd!23', adminCode: 'test-admin-code' })).data
    .token
  const User = require('../models/User')
  me = await User.findOne({ email: 'owner@t.com' })
  mem = await User.findOne({ email: 'member@t.com' })
  proj = await require('../models/Project').create({ name: 'P', owner: me._id, members: [mem._id] })
  url = `/projects/${proj.id}/workflows`
})
after(async () => {
  srv.close()
  await mongoose.disconnect()
  await db.stop()
})

describe('pure helpers', () => {
  it('templates only read own data, and escape html when asked', () => {
    assert.equal(G.render('Hi {{task.title}}|{{constructor}}|{{task.__proto__}}', { task: { title: 'A' } }), 'Hi A||')
    assert.equal(G.render('{{x}}', { x: '<b>"' }, true), '&lt;b&gt;&quot;')
    assert.deepEqual(G.deep({ n: '{{a}}', s: 'v={{a}}', l: ['{{b}}'] }, { a: 7, b: 'z' }), { n: 7, s: 'v=7', l: ['z'] })
  })
  it('conditions', () => {
    assert.ok(G.test('eq', 'High', 'high') && G.test('contains', 'Fix the bug', 'BUG') && G.test('gt', '10', 2) && G.test('empty', '') && G.test('exists', 0))
    assert.ok(!G.test('gt', 'abc', 1) && !G.test('eq', 'a', 'b'))
  })
  it('daily schedules follow the time zone of the person who set them', () => {
    assert.equal(G.nextRun({ mode: 'daily', at: '09:00', tz: -330 }, new Date('2026-12-14T00:00:00Z')).toISOString(), '2026-12-14T03:30:00.000Z')
    assert.equal(G.nextRun({ mode: 'daily', at: '09:00', tz: -330 }, new Date('2026-12-14T05:00:00Z')).toISOString(), '2026-12-15T03:30:00.000Z')
    assert.equal(G.nextRun({ mode: 'interval', every: 10 }, new Date(0)).getTime(), 600000)
  })
  it('rejects broken graphs', () => {
    const bad = (nodes, edges) =>
      assert.throws(
        () => G.normalize(...Object.values(g(nodes, edges))),
        (e) => e.status === 400
      )
    bad(
      [
        ['a', 'notify'],
        ['b', 'notify'],
      ],
      []
    ) // no trigger
    bad(
      [
        ['t', 'webhook'],
        ['t2', 'form'],
      ],
      []
    ) // two triggers
    bad(
      [
        ['t', 'webhook'],
        ['a', 'notify'],
        ['b', 'notify'],
      ],
      [
        ['t', 'out', 'a'],
        ['a', 'out', 'b'],
        ['b', 'out', 'a'],
      ]
    ) // circle
    bad(
      [
        ['t', 'webhook'],
        ['a', 'notify'],
      ],
      [['a', 'out', 't']]
    ) // into the trigger
    bad(
      [
        ['t', 'webhook'],
        ['a', 'notify'],
      ],
      [['t', 'yes', 'a']]
    ) // unknown output
    bad(
      [
        ['t', 'webhook'],
        ['a', 'nope'],
      ],
      []
    ) // unknown block
  })
  it('old rules become a graph', () => {
    const { nodes, edges } = G.legacyToGraph({
      priority: 'High',
      taskTitle: 'X',
      assignee: '5f0000000000000000000001',
      message: 'm',
      notifyUser: '5f0000000000000000000002',
    })
    assert.deepEqual(
      nodes.map((n) => n.type),
      ['task_done', 'if', 'task', 'notify']
    )
    assert.equal(edges.length, 3)
  })
})

describe('http safety', () => {
  it('refuses private and internal addresses', async () => {
    for (const u of [
      'http://127.0.0.1:9/',
      'http://localhost:9/',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]:9/',
      'http://[::ffff:127.0.0.1]:9/',
      'http://10.1.2.3/',
      'http://192.168.0.1/',
      'ftp://example.com/',
    ])
      await assert.rejects(safeHttp.request({ url: u }), /private|blocked|http/i, u)
  })
  it('can reach a private address only when explicitly allowed', async () => {
    const s = http.createServer((_q, r) => r.end('hello')).listen(0)
    await new Promise((r) => s.on('listening', r))
    const r = await safeHttp.request({ url: `http://127.0.0.1:${s.address().port}/`, allowPrivate: true })
    s.close()
    assert.deepEqual([r.status, r.body], [200, 'hello'])
  })
})

describe('automations really run', () => {
  it('webhook: condition, saved record, notification; wrong or switched-off address gives 404', async () => {
    const r = await save(
      g(
        [
          ['t', 'webhook'],
          ['c', 'if', { field: 'trigger.body.amount', op: 'gt', value: '100' }],
          ['d', 'database', { table: 'Big Orders', data: '{"who":"{{trigger.body.name}}","amount":"{{trigger.body.amount}}"}' }],
          ['n', 'notify', { message: 'Big order from {{trigger.body.name}}', user: String(mem._id) }],
        ],
        [
          ['t', 'out', 'c'],
          ['c', 'yes', 'd'],
          ['d', 'out', 'n'],
        ]
      )
    )
    assert.equal(r.code, 200, JSON.stringify(r.data))
    const wf = r.data
    const hit = (token, body) => call(null, 'POST', `/hooks/${token}`, body)
    const a = await hit(wf.hookToken, { amount: 500, name: 'Ann' })
    assert.equal(a.code, 202)
    assert.equal((await finished({ _id: a.data.run })).status, 'success')
    assert.deepEqual(
      (await records(wf._id)).map((x) => [x.table, JSON.parse(x.json)]),
      [['big_orders', { who: 'Ann', amount: 500 }]]
    )
    assert.equal((await notes(mem)).filter((n) => /Big order from Ann/.test(n.text)).length, 1)
    const b = await hit(wf.hookToken, { amount: 5, name: 'Bob' })
    await finished({ _id: b.data.run })
    assert.equal((await records(wf._id)).length, 1) // the "no" side has nothing connected
    assert.equal((await hit('nope', {})).code, 404)
    await save({ ...g([['t', 'webhook']]), _id: wf._id, enabled: false })
    assert.equal((await hit(wf.hookToken, {})).code, 404)
  })

  it('task done: emails the assignee once (html escaped), skips low priority, never repeats for a reopened task', async () => {
    sent.length = 0
    const wf = (
      await save(
        g(
          [
            ['t', 'task_done'],
            ['c', 'if', { field: 'task.priority', op: 'eq', value: 'High' }],
            ['e', 'email', { to: '{{task.assignee.email}}', subject: 'Done: {{task.title}}', body: '<p>{{task.title}}</p>' }],
          ],
          [
            ['t', 'out', 'c'],
            ['c', 'yes', 'e'],
          ]
        )
      )
    ).data
    const mk = async (title, priority) => (await call(owner, 'POST', '/tasks', { title, project: proj.id, assignee: String(mem._id), priority })).data.task._id
    const high = await mk('Ship <b>it</b>', 'High'),
      low = await mk('Tidy', 'Low')
    for (const id of [high, low]) assert.equal((await call(owner, 'PATCH', `/tasks/${id}`, { status: 'Done' })).code, 200)
    for (const s of ['To Do', 'Done']) await call(owner, 'PATCH', `/tasks/${high}`, { status: s })
    assert.equal(sent.length, 1)
    assert.deepEqual([sent[0].to, sent[0].subject, sent[0].html], [['member@t.com'], 'Done: Ship <b>it</b>', '<p>Ship &lt;b&gt;it&lt;/b&gt;</p>'])
    assert.equal((await require('../models/Workflow').findById(wf._id)).runs, 2)
  })

  it('task created trigger creates a follow-up task', async () => {
    await save(
      g(
        [
          ['t', 'task_created'],
          ['a', 'task', { title: 'Review: {{task.title}}', assignee: String(me._id), dueDays: 2 }],
        ],
        [['t', 'out', 'a']]
      )
    )
    await call(owner, 'POST', '/tasks', { title: 'Write docs', project: proj.id, assignee: String(mem._id) })
    const t = await require('../models/Task').findOne({ title: 'Review: Write docs' })
    assert.ok(t)
    assert.equal(String(t.assignee), String(me._id))
    assert.equal(await require('../models/Task').countDocuments({ title: /^Review: Review:/ }), 0) // created tasks do not trigger more automations
  })

  it('loop repeats per item, then wait pauses until the scheduler resumes it', async () => {
    const wf = (
      await save(
        g(
          [
            ['t', 'webhook'],
            ['l', 'loop', { mode: 'list', source: 'trigger.body.items' }],
            ['d', 'database', { table: 'items', data: '{"item":"{{item}}","n":"{{index}}"}' }],
            ['w', 'wait', { amount: 1, unit: 'minutes' }],
            ['z', 'database', { table: 'after', data: '{"after":"{{trigger.body.name}}"}' }],
          ],
          [
            ['t', 'out', 'l'],
            ['l', 'each', 'd'],
            ['l', 'done', 'w'],
            ['w', 'out', 'z'],
          ]
        )
      )
    ).data
    const r = await call(null, 'POST', `/hooks/${wf.hookToken}`, { items: ['a', 'b', 'c'], name: 'Zed' })
    assert.equal((await finished({ _id: r.data.run })).status, 'waiting')
    assert.deepEqual(
      (await records(wf._id)).map((x) => JSON.parse(x.json).item),
      ['a', 'b', 'c']
    )
    await require('../models/WorkflowJob').updateMany({}, { resumeAt: new Date(0) })
    await scheduler.tick()
    assert.equal((await finished({ _id: r.data.run })).status, 'success')
    assert.deepEqual((await records(wf._id)).map((x) => x.table).slice(-1), ['after'])
  })

  it('schedule: fires when due, then moves to the next time', async () => {
    const Workflow = require('../models/Workflow')
    const wf = (
      await save(
        g(
          [
            ['t', 'schedule', { mode: 'interval', every: 30 }],
            ['n', 'notify', { message: 'Time for the report', user: String(mem._id) }],
          ],
          [['t', 'out', 'n']]
        )
      )
    ).data
    assert.ok(new Date(wf.nextRunAt) > new Date())
    await Workflow.updateOne({ _id: wf._id }, { nextRunAt: new Date(Date.now() - 1000) })
    await scheduler.tick()
    const run = await until(() => require('../models/WorkflowRun').findOne({ workflow: wf._id, status: 'success' }))
    assert.equal(run.trigger, 'schedule')
    assert.ok((await Workflow.findById(wf._id)).nextRunAt > new Date())
    assert.ok((await notes(mem)).some((n) => n.text === 'Time for the report'))
  })

  it('http: fills in the call from the data, and cannot reach private addresses by default', async () => {
    let got
    const s = http
      .createServer((q, r) => {
        let b = ''
        q.on('data', (c) => (b += c))
        q.on('end', () => {
          got = { url: q.url, key: q.headers['x-key'], body: JSON.parse(b) }
          r.end('{"ok":true}')
        })
      })
      .listen(0)
    await new Promise((r) => s.on('listening', r))
    const cfg = {
      method: 'POST',
      url: `http://127.0.0.1:${s.address().port}/in?who={{trigger.body.name}}`,
      headers: '{"X-Key":"k-{{trigger.body.name}}"}',
      body: '{"n":"{{trigger.body.amount}}","msg":"hi {{trigger.body.name}}"}',
    }
    const wf = (
      await save(
        g(
          [
            ['t', 'webhook'],
            ['h', 'http', cfg],
            ['d', 'database', { data: '{"status":"{{http.status}}","ok":"{{http.body.ok}}"}' }],
          ],
          [
            ['t', 'out', 'h'],
            ['h', 'out', 'd'],
          ]
        )
      )
    ).data
    const fire = async () => await finished({ _id: (await call(null, 'POST', `/hooks/${wf.hookToken}`, { name: 'Ann', amount: 7 })).data.run })
    process.env.ALLOW_PRIVATE_HTTP = 'true'
    const ok = await fire()
    delete process.env.ALLOW_PRIVATE_HTTP
    assert.equal(ok.status, 'success')
    s.close()
    assert.deepEqual(got, { url: '/in?who=Ann', key: 'k-Ann', body: { n: 7, msg: 'hi Ann' } })
    assert.deepEqual(JSON.parse((await records(wf._id))[0].json), { status: 200, ok: true })
    const blocked = await fire()
    assert.equal(blocked.status, 'failed')
    assert.match(blocked.steps.find((x) => x.status === 'failed').message, /private/)
  })

  it('form: serves an escaped page and runs on submit', async () => {
    const wf = (
      await save(
        g(
          [
            ['t', 'form', { title: 'Leave <request>', fields: 'Full name\nReason <script>' }],
            ['d', 'database', { table: 'requests', data: '{"name":"{{trigger.fields.full_name}}","why":"{{trigger.fields.reason_script}}"}' }],
          ],
          [['t', 'out', 'd']]
        )
      )
    ).data
    const page = await call(null, 'GET', `/forms/${wf.hookToken}`)
    assert.equal(page.code, 200)
    assert.match(page.data, /Full name/)
    assert.ok(!page.data.includes('<script>') && page.data.includes('Reason &lt;script&gt;') && page.data.includes('Leave &lt;request&gt;'))
    const post = await fetch(`${base}/forms/${wf.hookToken}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'full_name=Asha&reason_script=Trip&extra=ignored',
    })
    assert.equal(post.status, 200)
    assert.match(await post.text(), /Thank you/)
    await until(async () => (await records(wf._id)).length)
    assert.deepEqual(JSON.parse((await records(wf._id))[0].json), { name: 'Asha', why: 'Trip' })
    assert.equal((await call(null, 'GET', '/forms/unknown')).code, 404)
  })

  it('sign-up trigger is admin only, and fires for new users', async () => {
    const flow = g(
      [
        ['t', 'user_signup'],
        ['n', 'notify', { message: 'New user: {{user.name}}', user: String(me._id) }],
      ],
      [['t', 'out', 'n']]
    )
    assert.equal((await save(flow, owner)).code, 403)
    assert.equal((await save(flow, admin)).code, 200)
    await call(null, 'POST', '/auth/register', { name: 'newbie', email: 'newbie@t.com', password: 'Passw0rd!23' })
    await until(async () => (await notes(me)).some((n) => n.text === 'New user: newbie'))
  })

  it('test run really runs the blocks and returns the log', async () => {
    const wf = (
      await save(
        g(
          [
            ['t', 'task_done'],
            ['n', 'notify', { message: 'Test: {{task.title}}', user: String(mem._id) }],
          ],
          [['t', 'out', 'n']]
        ),
        owner
      )
    ).data
    const r = await call(owner, 'POST', `${url}/${wf._id}/run`)
    assert.equal(r.code, 200)
    assert.deepEqual([r.data.run.status, r.data.run.test, r.data.run.steps.map((s) => s.status)], ['success', true, ['ok']])
    assert.ok((await notes(mem)).some((n) => n.text === 'Test: Sample task'))
    const runs = await call(owner, 'GET', `${url}/${wf._id}/runs`)
    assert.equal(runs.data.runs[0]._id, r.data.run._id)
  })
})

describe('rules and access', () => {
  it('only editors see tokens, runs and records; only editors change anything', async () => {
    const wf = (await save(g([['t', 'webhook']]))).data
    const asMember = await call(member, 'GET', url)
    assert.equal(asMember.code, 200)
    assert.ok(asMember.data.rules.every((r) => !r.hookToken))
    assert.ok((await call(owner, 'GET', url)).data.rules.some((r) => r.hookToken))
    for (const [m, u] of [
      ['GET', `${url}/${wf._id}/runs`],
      ['GET', `${url}/${wf._id}/records`],
      ['POST', `${url}/${wf._id}/run`],
      ['POST', `${url}/${wf._id}/token`],
    ]) {
      assert.equal((await call(member, m, u)).code, 403, u)
      assert.equal((await call(outsider, m, u)).code, 403, u)
    }
    assert.equal((await save(g([['t', 'webhook']]), member)).code, 403)
    const fresh = await call(owner, 'POST', `${url}/${wf._id}/token`)
    assert.notEqual(fresh.data.hookToken, wf.hookToken)
    assert.equal((await call(null, 'POST', `/hooks/${wf.hookToken}`, {})).code, 404) // the old address stops working
  })
  it('refuses to publish unfinished or unsafe automations, but keeps drafts', async () => {
    const half = g(
      [
        ['t', 'webhook'],
        ['n', 'notify', { message: 'hi' }],
      ],
      [['t', 'out', 'n']]
    )
    const r = await save(half)
    assert.equal(r.code, 400)
    assert.match(r.data.message, /choose who to notify/)
    assert.equal((await save({ ...half, enabled: false })).code, 200)
    assert.equal(
      (
        await save(
          g(
            [
              ['t', 'webhook'],
              ['n', 'notify', { message: 'hi', user: String((await require('../models/User').findOne({ email: 'outsider@t.com' }))._id) }],
            ],
            [['t', 'out', 'n']]
          )
        )
      ).code,
      400
    ) // not on the team
    emailMod.configured = () => false
    const mail = g(
      [
        ['t', 'webhook'],
        ['e', 'email', { to: 'a@b.co', subject: 's', body: 'b' }],
      ],
      [['t', 'out', 'e']]
    )
    assert.match((await save(mail)).data.message, /Email is not set up/)
    emailMod.configured = () => true
  })
  it('rules from the first editor still run, and are shown as blocks', async () => {
    const r = await call(owner, 'POST', url, { name: 'Old', enabled: true, priority: 'Low', taskTitle: 'Old follow-up', assignee: String(me._id) })
    assert.equal(r.code, 200)
    const list = (await call(owner, 'GET', url)).data.rules.find((x) => x.name === 'Old')
    assert.deepEqual([list.legacy, list.nodes.map((n) => n.type)], [true, ['task_done', 'if', 'task']])
    const t = await require('../models/Task').create({ title: 'Small', project: proj._id, createdBy: me._id, priority: 'Low' })
    await call(owner, 'PATCH', `/tasks/${t.id}`, { status: 'Done' })
    assert.equal(await require('../models/Task').countDocuments({ title: 'Old follow-up' }), 1)
  })
})
