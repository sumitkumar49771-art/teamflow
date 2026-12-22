// The triggers and blocks behind the "Workflow Automation" screen: moved to Review, all tasks done, deadline near,
// new project, assign, change status, update project status, and the project history list.
const { describe, it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
process.env.ADMIN_CODE = 'test-admin-code'
const app = require('../app')
const G = require('../utils/graph')
const engine = require('../services/engine')

let db, srv, base, owner, member, outsider, me, mem
const call = async (token, method, url, body) => {
  const r = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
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
const g = (nodes, edges = []) => ({
  nodes: nodes.map(([id, type, config = {}], i) => ({ id, type, x: 0, y: i * 100, config })),
  edges: edges.map(([source, sourceHandle, target], i) => ({ id: `e${i}`, source, sourceHandle, target })),
})
const chain = (...blocks) =>
  g(
    blocks.map(([t, c], i) => [`n${i}`, t, c]),
    blocks.slice(1).map((_b, i) => [`n${i}`, 'out', `n${i + 1}`])
  )
const M = (n) => require(`../models/${n}`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn) => {
  const end = Date.now() + 6000
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out')
    await sleep(40)
  }
}
const notes = (u, re) =>
  M('Notification')
    .find({ user: u._id })
    .lean()
    .then((l) => l.filter((n) => re.test(n.text)))
// a fresh project per test, so automations of one test never run in another
const newProject = async (name) => {
  const p = await M('Project').create({ name, owner: me._id, members: [mem._id] })
  return { p, url: `/projects/${p.id}/workflows` }
}
const rule = (url, name, body, token = owner) => call(token, 'POST', url, { name, enabled: true, ...body })
const task = (p, extra = {}) => call(owner, 'POST', '/tasks', { title: 'T', project: p.id, assignee: String(mem._id), ...extra }).then((r) => r.data.task)

before(async () => {
  db = await MongoMemoryServer.create()
  await mongoose.connect(db.getUri())
  srv = app.listen(0)
  base = `http://localhost:${srv.address().port}/api`
  const reg = async (name) => (await call(null, 'POST', '/auth/register', { name, email: `${name}@t.com`, password: 'Passw0rd!23' })).data.token
  ;[owner, member, outsider] = [await reg('owner'), await reg('member'), await reg('outsider')]
  const User = M('User')
  me = await User.findOne({ email: 'owner@t.com' })
  mem = await User.findOne({ email: 'member@t.com' })
})
after(async () => {
  srv.close()
  await mongoose.disconnect()
  await db.stop()
})

describe('block rules', () => {
  it('accepts the new blocks and the lead / assignee roles', () => {
    const ok = chain(
      ['task_review'],
      ['notify', { message: 'Review {{task.title}}', user: '@lead' }],
      ['assign', { user: '@assignee' }],
      ['task_status', { status: 'Done' }],
      ['project_status', { status: 'On Track' }]
    )
    const { nodes } = G.normalize(ok.nodes, ok.edges)
    assert.equal(G.firstProblem(nodes), '')
    assert.equal(G.clean('task_status', { status: 'nonsense' }).status, 'Review')
    assert.equal(G.clean('deadline_near', { days: 99 }).days, 30)
  })
  it('refuses task blocks on triggers that have no task, but allows project blocks', () => {
    const bad = (blocks) => G.firstProblem(G.normalize(...Object.values(chain(...blocks))).nodes)
    assert.match(bad([['webhook'], ['assign', { user: '@lead' }]]), /needs a trigger that has a task/)
    assert.match(bad([['all_tasks_done'], ['notify', { message: 'x', user: '@assignee' }]]), /only exists when the trigger has a task/)
    assert.match(bad([['all_tasks_done'], ['task_status', { status: 'Done' }]]), /needs a trigger that has a task/)
    assert.equal(bad([['all_tasks_done'], ['project_status', { status: 'Completed' }]]), '')
    assert.equal(bad([['project_created'], ['task', { title: 'Kickoff', assignee: '@lead' }]]), '')
  })
})

describe('triggers really run', () => {
  it('task moved to Review notifies the lead, once per move', async () => {
    const { p, url } = await newProject('Review flow')
    const r = await rule(url, 'Review ping', chain(['task_review'], ['notify', { message: '"{{task.title}}" is ready for review', user: '@lead' }]))
    assert.equal(r.code, 200, JSON.stringify(r.data))
    const t = await task(p, { title: 'Landing page' })
    await call(owner, 'PATCH', `/tasks/${t._id}`, { status: 'Review' })
    await call(owner, 'PATCH', `/tasks/${t._id}`, { title: 'Landing page v2' }) // an edit while in Review is not a move
    assert.equal((await notes(me, /Landing page" is ready/)).length, 1)
    await call(owner, 'PATCH', `/tasks/${t._id}`, { status: 'In Progress' })
    await call(owner, 'PATCH', `/tasks/${t._id}`, { status: 'Review' })
    assert.equal((await notes(me, /is ready for review/)).length, 2)
    assert.equal((await call(owner, 'GET', url)).data.rules[0].createdBy.name, 'owner')
  })

  it('all tasks completed sets the project to Completed, only when the last task is done', async () => {
    const { p, url } = await newProject('Finish line')
    await rule(url, 'Close project', chain(['all_tasks_done'], ['project_status', { status: 'Completed' }]))
    const [a, b] = [await task(p, { title: 'A' }), await task(p, { title: 'B' })]
    await call(owner, 'PATCH', `/tasks/${a._id}`, { status: 'Done' })
    assert.equal((await M('Project').findById(p._id)).status, 'Planning')
    await call(owner, 'PATCH', `/tasks/${b._id}`, { status: 'Done' })
    assert.equal((await M('Project').findById(p._id)).status, 'Completed')
    const runs = await M('WorkflowRun').find({ project: p._id })
    assert.equal(runs.length, 1)
    assert.equal(runs[0].summary, 'All 2 tasks done')
    await call(owner, 'PATCH', `/tasks/${b._id}`, { description: 'edited' })
    assert.equal(await M('WorkflowRun').countDocuments({ project: p._id }), 1) // an edit is not a finish
  })

  it('deadline near: reminds the assignee once per task, ignores far and finished tasks, and again after a new deadline', async () => {
    const { p, url } = await newProject('Deadlines')
    await rule(
      url,
      'Reminder',
      chain(['deadline_near', { days: 2 }], ['notify', { message: '"{{task.title}}" is due in {{daysLeft}} day(s)', user: '@assignee' }])
    )
    const day = 864e5,
      at = (d) => new Date(Date.now() + d * day).toISOString()
    const soon = await task(p, { title: 'Soon', dueDate: at(1) })
    await task(p, { title: 'Far', dueDate: at(10) })
    const done = await task(p, { title: 'Finished', dueDate: at(1) })
    await call(owner, 'PATCH', `/tasks/${done._id}`, { status: 'Done' })
    await engine.dueScan()
    await engine.dueScan()
    const got = await notes(mem, /is due in/)
    assert.deepEqual(
      got.map((n) => n.text),
      ['"Soon" is due in 1 day(s)']
    )
    await call(owner, 'PATCH', `/tasks/${soon._id}`, { dueDate: at(2) })
    await engine.dueScan()
    assert.equal((await notes(mem, /"Soon" is due/)).length, 2)
  })

  it('new project: the owner’s other projects fill the new one with default tasks, and nobody else’s do', async () => {
    const { url } = await newProject('Template project')
    const r = await rule(
      url,
      'Default tasks',
      chain(
        ['project_created'],
        ['task', { title: 'Kickoff for {{project.name}}', assignee: '@lead', dueDays: 1 }],
        ['task', { title: 'Define scope', assignee: '@lead', dueDays: 3 }]
      )
    )
    assert.equal(r.code, 200, JSON.stringify(r.data))
    const made = await call(owner, 'POST', '/projects', { name: 'Brand new' })
    assert.equal(made.code, 201)
    const tasks = await M('Task').find({ project: made.data.project._id }).sort('title').lean()
    assert.deepEqual(
      tasks.map((t) => t.title),
      ['Define scope', 'Kickoff for Brand new']
    )
    assert.ok(tasks.every((t) => String(t.assignee) === String(me._id)))
    assert.equal(made.data.project.taskCount, 2)
    const other = await call(outsider, 'POST', '/projects', { name: 'Not mine' })
    assert.equal(await M('Task').countDocuments({ project: other.data.project._id }), 0)
  })

  it('assign + change status: a created task goes to the lead and straight to Review, which starts the next automation', async () => {
    const { p, url } = await newProject('Chain')
    await rule(url, 'Assign', chain(['task_created'], ['assign', { user: '@lead' }], ['task_status', { status: 'Review' }]))
    await rule(url, 'Ping', chain(['task_review'], ['notify', { message: 'Check {{task.title}}', user: '@lead' }]))
    const t = await task(p, { title: 'Chained' })
    const now = await M('Task').findById(t._id)
    assert.equal(String(now.assignee), String(me._id))
    assert.equal(now.status, 'Review')
    assert.equal((await notes(me, /^Check Chained$/)).length, 1)
  })

  it('"task done → move to Review" works, and a loop of automations cannot run away', async () => {
    const { p, url } = await newProject('Loopy')
    await rule(url, 'Done to Review', chain(['task_done'], ['task_status', { status: 'Review' }]))
    await rule(url, 'Review to Done', chain(['task_review'], ['task_status', { status: 'Done' }]))
    const t = await task(p, { title: 'Ping pong' })
    await call(owner, 'PATCH', `/tasks/${t._id}`, { status: 'Done' })
    const end = await M('Task').findById(t._id)
    assert.ok(['Review', 'Done'].includes(end.status))
    assert.ok((await M('WorkflowRun').countDocuments({ project: p._id })) <= 8) // stopped by "once per task" and the depth limit
  })

  it('test run does not touch a real task, and project status changes for real', async () => {
    const { p, url } = await newProject('Test run')
    const wf = (await rule(url, 'Try', chain(['task_created'], ['assign', { user: '@lead' }], ['project_status', { status: 'On Track' }]))).data
    const run = (await call(owner, 'POST', `${url}/${wf._id}/run`)).data.run
    assert.equal(run.status, 'success', JSON.stringify(run.steps))
    assert.match(run.steps[0].message, /no real task/)
    assert.equal((await M('Project').findById(p._id)).status, 'On Track')
  })
})

describe('test run of role-based rules', () => {
  it('a deadline reminder to "the task assignee" works in a test run (the sample task has an assignee)', async () => {
    const { url } = await newProject('Sample')
    const wf = (await rule(url, 'Reminder', chain(['deadline_near', { days: 2 }], ['notify', { message: 'Due soon', user: '@assignee' }]))).data
    const run = (await call(owner, 'POST', `${url}/${wf._id}/run`)).data.run
    assert.equal(run.status, 'success', JSON.stringify(run.steps))
  })
})

describe('preview', () => {
  const prev = (url, body, token = owner) => call(token, 'POST', `${url}/preview`, body, token)
  it('says what each block would do, follows If / else with the sample, and changes nothing', async () => {
    const { p, url } = await newProject('Preview')
    const flow = g(
      [
        ['t', 'task_review'],
        ['c', 'if', { field: 'task.priority', op: 'eq', value: 'High' }],
        ['n', 'notify', { message: 'Check {{task.title}}', user: '@lead' }],
        ['s', 'project_status', { status: 'Completed' }],
        ['w', 'wait', { amount: 2, unit: 'hours' }],
        ['k', 'task', { title: 'Follow up {{task.title}}', assignee: '@assignee', dueDays: 3 }],
      ],
      [
        ['t', 'out', 'c'],
        ['c', 'yes', 'n'],
        ['n', 'out', 's'],
        ['s', 'out', 'w'],
        ['w', 'out', 'k'],
      ]
    )
    const r = await prev(url, flow)
    assert.equal(r.code, 200, JSON.stringify(r.data))
    assert.equal(r.data.ready, true)
    assert.deepEqual(
      r.data.steps.map((s) => s.type),
      ['task_review', 'if', 'notify', 'project_status', 'wait', 'task']
    )
    const text = r.data.steps.map((s) => s.message).join('\n')
    assert.match(text, /task\.priority \(“High” in this sample\) is High: yes/)
    assert.match(text, /notify the project lead \(owner\): “Check Sample task”/)
    assert.match(text, /from Planning to Completed/)
    assert.match(text, /pause this path for 2 hours/)
    assert.match(text, /task “Follow up Sample task” for the task assignee/)
    // a Low priority sample stops at the condition
    const low = (await prev(url, { ...flow, sample: { priority: 'Low' } })).data
    assert.deepEqual(
      low.steps.map((s) => s.type),
      ['task_review', 'if']
    )
    assert.match(low.steps[1].message, /no, stops/)
    // nothing happened
    assert.equal(await M('Task').countDocuments({ project: p._id }), 0)
    assert.equal((await M('Project').findById(p._id)).status, 'Planning')
    assert.equal(await M('Notification').countDocuments({ text: /Check Sample task/ }), 0)
    assert.equal(await M('WorkflowRun').countDocuments({ project: p._id }), 0)
    assert.equal(await M('Workflow').countDocuments({ project: p._id }), 0)
    assert.equal(await M('WorkflowJob').countDocuments({ project: p._id }), 0)
  })
  it('flags unfinished blocks, shows loops once, and refuses members and bad graphs', async () => {
    const { url } = await newProject('Preview 2')
    const bad = (
      await prev(
        url,
        g(
          [
            ['t', 'task_created'],
            ['n', 'notify', { message: '', user: '' }],
          ],
          [['t', 'out', 'n']]
        )
      )
    ).data
    assert.equal(bad.ready, false)
    assert.match(bad.problem, /write a message/)
    assert.equal(bad.steps[1].status, 'warn')
    const loop = (
      await prev(
        url,
        g(
          [
            ['t', 'webhook'],
            ['l', 'loop', { mode: 'list', source: 'trigger.body.items' }],
            ['d', 'database', { table: 'x', data: '{"i":"{{item}}"}' }],
          ],
          [
            ['t', 'out', 'l'],
            ['l', 'each', 'd'],
          ]
        )
      )
    ).data
    assert.match(loop.steps[1].message, /repeat 3 time/)
    assert.equal(loop.steps.length, 3)
    assert.equal((await prev(url, g([['t', 'webhook']]), member)).code, 403)
    assert.equal((await prev(url, g([['a', 'notify']]))).code, 400)
  })
})

describe('execution history', () => {
  it('lists the runs of the whole project for editors, with names, counts and filters', async () => {
    const { p, url } = await newProject('History')
    const a = (await rule(url, 'First', chain(['task_created'], ['notify', { message: 'hi', user: '@lead' }]))).data
    await rule(url, 'Second', chain(['task_created'], ['task', { title: 'x', assignee: String(mem._id) }]))
    await task(p)
    const h = (await call(owner, 'GET', `/projects/${p.id}/workflow-runs`)).data
    assert.equal(h.total, 2)
    assert.deepEqual(h.runs.map((r) => r.workflowName).sort(), ['First', 'Second'])
    assert.equal(h.stats.success, 2)
    const only = (await call(owner, 'GET', `/projects/${p.id}/workflow-runs?rule=${a._id}`)).data
    assert.equal(only.runs.length, 1)
    assert.equal((await call(owner, 'GET', `/projects/${p.id}/workflow-runs?status=failed`)).data.runs.length, 0)
    assert.equal((await call(member, 'GET', `/projects/${p.id}/workflow-runs`)).code, 403)
    assert.equal((await call(outsider, 'GET', `/projects/${p.id}/workflow-runs`)).code, 403)
  })
})
