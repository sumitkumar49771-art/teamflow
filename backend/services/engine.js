// Runs automations: starts a run when a trigger fires, walks the connected blocks, writes a step log,
// and pauses on Wait blocks (WorkflowJob) so a restart or a sleeping server loses nothing.
const mongoose = require('mongoose')
const Workflow = require('../models/Workflow')
const WorkflowRun = require('../models/WorkflowRun')
const WorkflowJob = require('../models/WorkflowJob')
const WorkflowRecord = require('../models/WorkflowRecord')
const Project = require('../models/Project')
const Task = require('../models/Task')
const User = require('../models/User')
const { notify } = require('./notify')
const email = require('./email') // used as email.send(...) so tests can replace it
const safeHttp = require('../utils/safeHttp')
const { allow } = require('../utils/limit')
const G = require('../utils/graph')

const MAX_DEPTH = 3 // automations started by another automation's status change: at most this many levels deep
const EMAILS_PER_DAY = Number(process.env.EMAIL_DAILY_LIMIT) || 50
// across all projects, because anyone can create more projects
const EMAILS_PER_DAY_TOTAL = Number(process.env.EMAIL_DAILY_TOTAL) || 200
const RECORDS_MAX = 5000
const oid = (v) => new mongoose.Types.ObjectId(String(v))
const host = (url) => {
  try {
    return new URL(url).host
  } catch {
    return 'the URL'
  }
}
const onTeam = (env, id) => G.isId(id) && env.team.includes(String(id))
// a person is an id, or a role: the project lead (its owner) or the assignee of the task that started the run
function who(v, ctx, env) {
  if (v === G.LEAD) return String(env.project.owner)
  if (v === G.ASSIGNEE) {
    const a = ctx.task?.assignee?.id
    if (!a) throw new Error('The task has no assignee')
    return String(a)
  }
  return v
}
// the real task behind {{task.*}}; a test run only has sample data, so it has none
async function taskOf(ctx, env) {
  const id = ctx.task?.id
  if (!G.isId(id)) return null
  const t = await Task.findById(id)
  if (!t || String(t.project) !== String(env.project._id)) throw new Error('The task no longer exists in this project')
  return t
}
const setStatus = (t, status) => {
  t.status = status
  t.completedAt = status === 'Done' ? new Date() : undefined
}

const EXEC = {
  async task(c, ctx, env) {
    const title = G.render(c.title, ctx).trim().slice(0, 200)
    if (!title) throw new Error('The task title is empty')
    const to = who(c.assignee, ctx, env)
    if (!onTeam(env, to)) throw new Error('The person is not on this project')
    const t = await Task.create({
      title,
      description: G.render(c.description, ctx).slice(0, 1000),
      project: env.project._id,
      assignee: to,
      createdBy: env.actorId,
      priority: c.priority || 'Medium',
      dueDate: new Date(Date.now() + (Number(c.dueDays) || 0) * 864e5),
    })
    await notify([to], `Automation "${env.wf.name}": you were assigned "${title}"`, '/tasks', null, { type: 'automation', title: 'Automation Executed' })
    return { message: `Created the task "${title}"`, ctx: { ...ctx, newTask: { id: t.id, title } } }
  },
  async notify(c, ctx, env) {
    const text = G.render(c.message, ctx).trim().slice(0, 200)
    if (!text) throw new Error('The message is empty')
    const to = who(c.user, ctx, env)
    if (!onTeam(env, to)) throw new Error('The person is not on this project')
    await notify([to], text, '/tasks', null, { type: 'automation', title: 'Automation Executed' })
    return { message: `Notified someone: ${text.slice(0, 60)}` }
  },
  async assign(c, ctx, env) {
    const to = who(c.user, ctx, env)
    if (!onTeam(env, to)) throw new Error('The person is not on this project')
    const t = await taskOf(ctx, env)
    if (!t) return { message: 'Test run: the sample has no real task, so nobody was assigned' }
    const person = await User.findById(to).select('name email').lean()
    t.assignee = to
    await t.save()
    await notify([to], `Automation "${env.wf.name}": you were assigned "${t.title}"`, '/tasks', null, { type: 'automation', title: 'Automation Executed' })
    return {
      message: `Assigned "${t.title}" to ${person?.name || 'someone'}`,
      ctx: { ...ctx, task: { ...ctx.task, assignee: { id: String(to), name: person?.name || '', email: person?.email || '' } } },
    }
  },
  async task_status(c, ctx, env) {
    const t = await taskOf(ctx, env)
    if (!t) return { message: 'Test run: the sample has no real task, so no status was changed' }
    if (t.status === c.status) return { message: `"${t.title}" is already ${c.status}` }
    const from = t.status
    setStatus(t, c.status)
    await t.save()
    // the new status may start other automations (for example "moved to Review"), but never forever
    if (env.depth < MAX_DEPTH) await afterStatus(t, from, env.actor, env.depth + 1)
    return { message: `Moved "${t.title}" from ${from} to ${c.status}`, ctx: { ...ctx, task: { ...ctx.task, status: c.status } } }
  },
  async project_status(c, ctx, env) {
    const p = await Project.findById(env.project._id)
    if (!p) throw new Error('The project no longer exists')
    if (p.status === c.status) return { message: `The project is already ${c.status}` }
    const from = p.status
    p.status = c.status
    await p.save()
    return { message: `Project "${p.name}" changed from ${from} to ${c.status}` }
  },
  async email(c, ctx, env) {
    const to = G.emailList(G.render(c.to, ctx))
    if (!to.length) throw new Error('There is no recipient')
    if (to.length > 5 || to.some((a) => !G.EMAIL.test(a))) throw new Error('Use up to 5 valid email addresses')
    const subject = G.render(c.subject, ctx)
      .replace(/[\r\n]+/g, ' ')
      .trim()
      .slice(0, 150)
    if (!subject) throw new Error('The subject is empty')
    const since = new Date(Date.now() - 864e5)
    const [{ n = 0 } = {}] = await WorkflowRun.aggregate([
      { $match: { project: oid(env.wf.project), startedAt: { $gte: since } } },
      { $group: { _id: null, n: { $sum: '$emails' } } },
    ])
    if (n + env.run.emails + to.length > EMAILS_PER_DAY) throw new Error(`This project reached its limit of ${EMAILS_PER_DAY} automation emails a day`)
    const [{ n: all = 0 } = {}] = await WorkflowRun.aggregate([{ $match: { startedAt: { $gte: since } } }, { $group: { _id: null, n: { $sum: '$emails' } } }])
    if (all + env.run.emails + to.length > EMAILS_PER_DAY_TOTAL) throw new Error('The server reached its daily limit of automation emails')
    const via = await email.send({ to, subject, html: G.render(c.body, ctx, true) })
    env.run.emails += to.length
    return { message: `Emailed ${to.join(', ')} (${via})` }
  },
  async http(c, ctx) {
    const method = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(c.method) ? c.method : 'GET'
    const url = G.render(c.url, ctx).trim()
    const headers = {}
    if (c.headers?.trim()) for (const [k, v] of Object.entries(G.parseObject(c.headers, 'Headers'))) headers[k] = G.show(G.deep(v, ctx))
    let body
    if (method !== 'GET' && c.body?.trim()) {
      try {
        body = JSON.stringify(G.deep(JSON.parse(c.body), ctx))
        headers['content-type'] ||= 'application/json'
      } catch {
        body = G.render(c.body, ctx)
        headers['content-type'] ||= 'text/plain'
      }
    }
    const r = await safeHttp.request({ url, method, headers, body, allowPrivate: process.env.ALLOW_PRIVATE_HTTP === 'true' })
    if (r.status >= 400) throw new Error(`${method} ${host(url)} answered ${r.status}`)
    let parsed = r.body
    try {
      parsed = JSON.parse(r.body)
    } catch {
      /* plain text answer */
    }
    return { message: `${method} ${host(url)} answered ${r.status}`, ctx: { ...ctx, http: { status: r.status, body: parsed } } }
  },
  async database(c, ctx, env) {
    const table = G.slug(c.table) || 'records'
    const json = JSON.stringify(G.deep(G.parseObject(c.data, 'The record'), ctx))
    if (json.length > 8000) throw new Error('The record is too big (over 8000 characters)')
    if ((await WorkflowRecord.countDocuments({ project: env.wf.project })) >= RECORDS_MAX)
      throw new Error(`This project already has ${RECORDS_MAX} saved records`)
    const rec = await WorkflowRecord.create({ project: env.wf.project, workflow: env.wf._id, run: env.run._id, table, json })
    return { message: `Saved a record in "${table}"`, ctx: { ...ctx, record: { id: rec.id } } }
  },
  async if(c, ctx) {
    const field = String(c.field || '').replace(/^\{\{\s*|\s*\}\}$/g, '')
    const ok = G.test(c.op, G.get(ctx, field), G.render(c.value, ctx))
    return { handle: ok ? 'yes' : 'no', message: `${field} ${G.OP_TEXT[c.op] || c.op} ${G.render(c.value, ctx)}: ${ok ? 'yes' : 'no'}`.replace(/\s+:/, ':') }
  },
  async loop(c, ctx) {
    let items
    if (c.mode === 'times') items = Array.from({ length: Math.min(Math.max(Number(c.times) || 1, 1), G.LIMITS.loop) }, (_, i) => i + 1)
    else {
      const v = G.get(ctx, c.source)
      if (!Array.isArray(v)) throw new Error(`"${c.source}" is not a list`)
      items = v.slice(0, G.LIMITS.loop)
    }
    return { loop: items, message: `Repeating ${items.length} time${items.length === 1 ? '' : 's'}` }
  },
  async wait(c, ctx, env, n) {
    const ms = G.waitMs(c)
    if (!ms) throw new Error('Set how long to wait')
    const nodes = G.nextIds(env.edges, n.id, 'out')
    if (nodes.length)
      await WorkflowJob.create({
        run: env.run._id,
        workflow: env.wf._id,
        project: env.wf.project,
        nodes,
        ctxJson: JSON.stringify(ctx),
        resumeAt: new Date(Date.now() + ms),
      })
    return { suspend: true, message: `Waiting ${G.human(c)}` }
  },
}

const log = (env, n, status, message) =>
  env.steps.push({ node: n.id, type: n.type, label: G.LABELS[n.type], status, message: String(message || '').slice(0, 300), at: new Date() })

async function walk(env, ids, ctx) {
  for (const id of ids) await visit(env, id, ctx)
}
async function visit(env, id, ctx) {
  const n = env.nodes.get(id)
  if (!n || !EXEC[n.type]) return
  if (++env.count > G.LIMITS.steps) throw new Error(`Stopped: a run may take at most ${G.LIMITS.steps} steps`)
  let out
  try {
    out = await EXEC[n.type](n.config || {}, ctx, env, n)
  } catch (e) {
    env.failed = true
    log(env, n, 'failed', e.message)
    return
  } // one broken path never stops the others
  log(env, n, 'ok', out.message)
  if (out.suspend) return
  if (out.loop) {
    for (const [i, item] of out.loop.entries()) await walk(env, G.nextIds(env.edges, id, 'each'), { ...ctx, item, index: i + 1 })
    return walk(env, G.nextIds(env.edges, id, 'done'), ctx)
  }
  return walk(env, G.nextIds(env.edges, id, out.handle || 'out'), out.ctx || ctx)
}

// scope: the project the blocks act on. It is the automation's own project, except for "New project", where it is the project just made.
async function makeEnv(wf, run, actor, scope, depth = 0) {
  const project = await Project.findById(scope || wf.project).lean()
  if (!project) return null
  const { nodes, edges } = G.graphOf(wf)
  return {
    wf,
    run,
    project,
    edges,
    actor,
    depth,
    nodes: new Map(nodes.map((n) => [n.id, n])),
    team: [project.owner, ...project.members].map(String),
    actorId: actor?._id || project.owner,
    steps: [],
    count: 0,
    failed: false,
  }
}
async function finish(env) {
  const run = await WorkflowRun.findByIdAndUpdate(
    env.run._id,
    { $push: { steps: { $each: env.steps, $slice: -200 } }, $inc: { emails: env.run.emails - env.emails0 }, ...(env.failed && { $set: { failed: true } }) },
    { returnDocument: 'after' }
  )
  const waiting = await WorkflowJob.countDocuments({ run: run._id, status: 'pending' })
  await WorkflowRun.updateOne({ _id: run._id }, waiting ? { status: 'waiting' } : { status: run.failed ? 'failed' : 'success', finishedAt: new Date() })
}
const describe = (p) =>
  (p.task?.title
    ? `Task "${p.task.title}"`
    : p.newProject?.name
      ? `New project "${p.newProject.name}"`
      : p.tasks
        ? `All ${p.tasks.total} tasks done`
        : p.user?.email
          ? `Sign-up of ${p.user.email}`
          : p.fields
            ? 'Form submitted'
            : p.body
              ? 'Webhook call'
              : p.firedAt
                ? 'Scheduled run'
                : 'Run'
  ).slice(0, 200)

// Starts a run. Resolves as soon as the run exists; `done` resolves when every non-waiting path has finished.
async function start(wf, payload, opts = {}) {
  const { nodes } = G.graphOf(wf)
  const trigger = nodes.find((n) => G.isTrigger(n.type))
  if (!trigger) return null
  const run = await WorkflowRun.create({ workflow: wf._id, project: wf.project, trigger: trigger.type, summary: describe(payload), test: !!opts.test })
  const stop = async (msg) => {
    await WorkflowRun.updateOne(
      { _id: run._id },
      {
        status: 'failed',
        failed: true,
        finishedAt: new Date(),
        $push: { steps: { node: trigger.id, type: trigger.type, label: G.LABELS[trigger.type], status: 'failed', message: msg, at: new Date() } },
      }
    )
  }
  if (!allow(`wf:${wf._id}`, 60, 60000)) return { run, done: stop('Too many runs in one minute. This run was skipped.') }
  const done = (async () => {
    const env = await makeEnv(wf, { _id: run._id, emails: 0 }, opts.actor, opts.scope, opts.depth || 0)
    if (!env) return stop('The project no longer exists')
    env.emails0 = 0
    const ctx = { ...payload, trigger: payload, project: { id: String(env.project._id), name: env.project.name }, automation: { name: wf.name } }
    try {
      await walk(env, G.nextIds(env.edges, trigger.id, 'out'), ctx)
    } catch (e) {
      env.failed = true
      env.steps.push({ node: trigger.id, type: trigger.type, label: 'Run', status: 'failed', message: e.message.slice(0, 300), at: new Date() })
    }
    await finish(env)
    await Workflow.updateOne({ _id: wf._id }, { $inc: { runs: 1 }, lastRunAt: new Date() })
  })().catch((e) => console.error('Automation failed:', e.message))
  return { run, done }
}

// A paused path continues (called by the scheduler once resumeAt has passed)
async function resume(job) {
  const [wf, run] = await Promise.all([Workflow.findById(job.workflow), WorkflowRun.findById(job.run)])
  const ctx = JSON.parse(job.ctxJson)
  const env = wf && run ? await makeEnv(wf, { _id: run._id, emails: run.emails }, null, wf.triggerType === 'project_created' ? ctx.project?.id : null) : null
  if (!env) {
    await WorkflowJob.updateOne({ _id: job._id }, { status: 'done' })
    return
  }
  env.emails0 = run.emails
  if (!wf.enabled && !run.test) {
    env.failed = true
    env.steps.push({ node: '', type: '', label: 'Wait', status: 'failed', message: 'Cancelled: the automation was turned off while waiting', at: new Date() })
  } else {
    try {
      await walk(env, job.nodes, ctx)
    } catch (e) {
      env.failed = true
      env.steps.push({ node: '', type: '', label: 'Run', status: 'failed', message: e.message.slice(0, 300), at: new Date() })
    }
  }
  await WorkflowJob.updateOne({ _id: job._id }, { status: 'done' })
  await finish(env)
}

async function fire(type, scope, payload) {
  try {
    for (const wf of await Workflow.find({ enabled: true, triggerType: type, ...scope }))
      await start(wf, payload)
        .then((r) => r?.done)
        .catch((e) => console.error('Automation failed:', e.message))
  } catch (e) {
    console.error('Automation failed:', e.message)
  }
}
async function taskPayload(task) {
  const who = task.assignee ? await User.findById(task.assignee).select('name email').lean() : null
  return {
    task: {
      id: String(task._id),
      title: task.title,
      description: task.description || '',
      priority: task.priority,
      status: task.status,
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : '',
      assignee: who ? { id: String(who._id), name: who.name, email: who.email } : { id: '', name: '', email: '' },
    },
  }
}
async function onTask(type, task, actor, depth = 0) {
  if (!task.project) return
  try {
    for (const wf of await Workflow.find({ project: task.project, enabled: true, triggerType: type })) {
      if (type === 'task_done') {
        // each automation acts once per task, even if the task is reopened and finished again
        const claim = await Task.updateOne({ _id: task._id, automated: { $ne: wf._id } }, { $addToSet: { automated: wf._id } }, { timestamps: false })
        if (!claim.modifiedCount) continue
      }
      await (
        await start(wf, await taskPayload(task), { actor, depth })
      )?.done
    }
  } catch (e) {
    console.error('Automation failed:', e.message)
  } // never block the task update itself
}
// a task changed status (from -> task.status): "moved to Review", and "all tasks done" when that was the last open one
async function onStatus(task, from, actor, depth = 0) {
  if (!task.project || !from || from === task.status) return
  if (task.status === 'Review') await onTask('task_review', task, actor, depth)
  if (task.status !== 'Done') return
  try {
    const flows = await Workflow.find({ project: task.project, enabled: true, triggerType: 'all_tasks_done' })
    if (!flows.length) return
    const [open, total] = await Promise.all([
      Task.countDocuments({ project: task.project, status: { $ne: 'Done' } }),
      Task.countDocuments({ project: task.project }),
    ])
    if (open) return
    for (const wf of flows) await (await start(wf, { firedAt: new Date().toISOString(), tasks: { total } }, { actor, depth }))?.done
  } catch (e) {
    console.error('Automation failed:', e.message)
  }
}
// the same, for a change an automation made itself: "task done" automations hear about it too
async function afterStatus(task, from, actor, depth) {
  if (task.status === 'Done') await onTask('task_done', task, actor, depth)
  await onStatus(task, from, actor, depth)
}
// a person made a new project: automations of their other projects that listen for "New project" run on the new one
async function onProjectCreated(project, actor) {
  try {
    const mine = await Project.distinct('_id', { owner: project.owner, _id: { $ne: project._id } })
    if (!mine.length) return
    const payload = { firedAt: new Date().toISOString(), newProject: { id: String(project._id), name: project.name } }
    for (const wf of await Workflow.find({ project: { $in: mine }, enabled: true, triggerType: 'project_created' }))
      await (
        await start(wf, payload, { actor, scope: project._id })
      )?.done
  } catch (e) {
    console.error('Automation failed:', e.message)
  }
}
// tasks whose deadline is within the automation's "days" (called by the scheduler); each task is reminded once per automation
async function dueScan(now = new Date()) {
  for (const wf of await Workflow.find({ enabled: true, triggerType: 'deadline_near' }).limit(200)) {
    const days = Number(G.graphOf(wf).nodes.find((n) => n.type === 'deadline_near')?.config?.days)
    const span = Number.isFinite(days) ? days : 2
    const due = await Task.find({
      project: wf.project,
      status: { $ne: 'Done' },
      reminded: { $ne: wf._id },
      dueDate: { $gte: new Date(now - 864e5), $lte: new Date(+now + span * 864e5) },
    }).limit(50)
    for (const t of due) {
      const claim = await Task.updateOne({ _id: t._id, reminded: { $ne: wf._id } }, { $addToSet: { reminded: wf._id } }, { timestamps: false })
      if (!claim.modifiedCount) continue
      const payload = await taskPayload(t)
      payload.daysLeft = Math.max(0, Math.ceil((new Date(t.dueDate) - now) / 864e5))
      await (
        await start(wf, payload, {})
      )?.done
    }
  }
}

module.exports = { start, resume, fire, onTask, onStatus, onProjectCreated, dueScan, taskPayload, EXEC }
