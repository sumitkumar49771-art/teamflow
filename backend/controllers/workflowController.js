const mongoose = require('mongoose')
const Workflow = require('../models/Workflow')
const WorkflowRun = require('../models/WorkflowRun')
const WorkflowJob = require('../models/WorkflowJob')
const WorkflowRecord = require('../models/WorkflowRecord')
const Project = require('../models/Project')
const engine = require('../services/engine')
const email = require('../services/email')
const { preview } = require('../services/preview')
const G = require('../utils/graph')
const { asyncHandler: h, httpError } = require('../utils/http')

async function access(req, write) {
  const p = await Project.findById(req.params.id).populate('owner members', 'name').lean()
  if (!p) throw httpError(404, 'Project not found')
  const people = [p.owner, ...p.members].filter(Boolean)
  const canEdit = req.user.role === 'admin' || String(p.owner?._id) === req.user.id
  if (!canEdit && (write || !people.some((u) => String(u._id) === req.user.id)))
    throw httpError(403, write ? 'Only the project owner or an admin can change automations' : 'You are not in this project')
  return { p, people, canEdit }
}
async function ownRule(req) {
  const a = await access(req, true)
  const wf = await Workflow.findOne({ _id: req.params.wid, project: a.p._id })
  if (!wf) throw httpError(404, 'Automation not found')
  return { ...a, wf }
}
// what the browser gets: always blocks and connections (rules from the first editor are converted), secrets only for editors
function present(w, canEdit) {
  const o = w.toObject ? w.toObject() : w
  const g = G.graphOf(o)
  // MongoDB drops empty objects, so a block without settings comes back without `config`: put it back
  const nodes = g.nodes.map((n) => ({ ...n, config: { ...n.config, ...(!canEdit && n.type === 'http' && { headers: '' }) } }))
  const r = { ...o, nodes, edges: g.edges, legacy: !(o.nodes && o.nodes.length) }
  if (!canEdit) delete r.hookToken
  return r
}

exports.list = h(async (req, res) => {
  const { p, people, canEdit } = await access(req)
  const rules = await Workflow.find({ project: p._id }).populate('createdBy', 'name').sort('-createdAt').lean()
  res.json({ canEdit, isAdmin: req.user.role === 'admin', emailReady: email.configured(), people, rules: rules.map((r) => present(r, canEdit)) })
})

async function saveGraph(req, res, p, people) {
  const b = req.body
  if (!String(b.name || '').trim()) throw httpError(400, 'Give the automation a name')
  const { nodes, edges, trigger } = G.normalize(b.nodes, b.edges)
  const enabled = !!b.enabled,
    team = people.map((u) => String(u._id))
  for (const n of nodes) {
    const who = n.type === 'task' ? n.config.assignee : n.type === 'notify' || n.type === 'assign' ? n.config.user : ''
    if (who && ![G.LEAD, G.ASSIGNEE].includes(who) && !team.includes(String(who))) throw httpError(400, 'Choose people from this project')
  }
  if (trigger.type === 'user_signup' && req.user.role !== 'admin') throw httpError(403, 'Only an admin can use the sign-up trigger')
  if (enabled) {
    const issue = G.firstProblem(nodes)
    if (issue) throw httpError(400, issue)
    if (nodes.some((n) => n.type === 'email') && !email.configured())
      throw httpError(400, 'Email is not set up on the server yet. Add SMTP_HOST (or RESEND_API_KEY) to backend/.env, or remove the email block')
  }
  const data = {
    project: p._id,
    name: String(b.name).trim().slice(0, 100),
    enabled,
    nodes,
    edges,
    triggerType: trigger.type,
    nextRunAt: enabled && trigger.type === 'schedule' ? G.nextRun(trigger.config) : null,
  }
  try {
    let rule
    if (b._id) {
      rule = await Workflow.findOneAndUpdate({ _id: b._id, project: p._id }, data, { returnDocument: 'after', runValidators: true })
      if (!rule) throw httpError(404, 'Automation not found')
      if (!rule.hookToken) {
        rule.hookToken = G.newToken()
        await rule.save()
      }
    } else rule = await Workflow.create({ ...data, hookToken: G.newToken(), createdBy: req.user._id })
    res.json(present(rule, true))
  } catch (e) {
    throw e.status ? e : httpError(400, 'Please check the values')
  }
}

exports.save = h(async (req, res) => {
  const { p, people } = await access(req, true)
  if (req.body.nodes !== undefined) return saveGraph(req, res, p, people)
  // the first editor's format: one fixed chain
  const b = req.body,
    data = { project: p._id }
  for (const k of ['name', 'enabled', 'titleHas', 'priority', 'taskTitle', 'assignee', 'dueDays', 'notifyUser', 'message'])
    if (b[k] !== undefined) data[k] = b[k] === '' && ['assignee', 'notifyUser'].includes(k) ? null : b[k]
  const inTeam = (id) => !id || people.some((u) => String(u._id) === String(id))
  if (!String(data.name || '').trim()) throw httpError(400, 'Give the automation a name')
  if (!inTeam(data.assignee) || !inTeam(data.notifyUser)) throw httpError(400, 'Choose people from this project')
  const task = data.taskTitle && data.assignee,
    note = data.message && data.notifyUser
  if (data.enabled && !task && !note) throw httpError(400, 'Add an action: a task with a person, or a message with a person')
  // the old format must not switch a block automation on, because that would skip the checks in saveGraph
  if (b._id && (await Workflow.exists({ _id: b._id, project: p._id, 'nodes.0': { $exists: true } })))
    throw httpError(400, 'Open this automation in the builder to change it')
  try {
    const rule = b._id
      ? await Workflow.findOneAndUpdate({ _id: b._id, project: p._id }, data, { returnDocument: 'after', runValidators: true })
      : await Workflow.create(data)
    if (!rule) throw httpError(404, 'Automation not found')
    res.json(rule)
  } catch (e) {
    throw e.status ? e : httpError(400, 'Please check the values')
  }
})

exports.remove = h(async (req, res) => {
  const { p } = await access(req, true)
  if (!mongoose.isValidObjectId(req.query.rule)) throw httpError(400, 'Invalid id')
  const gone = await Workflow.deleteOne({ _id: req.query.rule, project: p._id })
  if (gone.deletedCount) await Promise.all([WorkflowJob, WorkflowRun, WorkflowRecord].map((M) => M.deleteMany({ workflow: req.query.rule })))
  res.json({ ok: true })
})

// "Preview": what the blocks would do with sample data. Changes nothing, works on an unsaved automation.
exports.preview = h(async (req, res) => {
  const { p, people } = await access(req, true)
  const { nodes, edges } = G.normalize(req.body.nodes, req.body.edges)
  const me = { id: String(req.user._id), name: req.user.name, email: req.user.email }
  const s = req.body.sample || {},
    pick = (v, list) => (list.includes(v) ? v : undefined)
  res.json(
    preview(
      { nodes, edges },
      {
        project: { name: p.name, status: p.status, ownerName: p.owner?.name || 'the owner' },
        people,
        me,
        emailReady: email.configured(),
        sample: { priority: pick(s.priority, G.PRIORITIES), status: pick(s.status, G.TASK_STATUSES) },
      }
    )
  )
})
// "Test run": really runs the blocks once, with sample data, even while the automation is still a draft
exports.run = h(async (req, res) => {
  const { wf } = await ownRule(req)
  const trigger = G.graphOf(wf).nodes.find((n) => G.isTrigger(n.type))
  const me = { id: String(req.user._id), name: req.user.name, email: req.user.email }
  const fields = Object.fromEntries(G.formFields(trigger?.config || {}).map((f) => [f.key, `Sample ${f.label}`]))
  const sample = {
    test: true,
    firedAt: new Date().toISOString(),
    user: me,
    fields,
    body: { example: 'value', items: ['one', 'two', 'three'] },
    query: {},
    task: {
      id: '',
      title: 'Sample task',
      description: 'A sample task for a test run',
      priority: 'High',
      status: 'Done',
      dueDate: '',
      assignee: { id: me.id, name: me.name, email: me.email },
    },
  }
  const started = await engine.start(wf, sample, { test: true, actor: req.user })
  if (!started) throw httpError(400, 'This automation has no trigger')
  await started.done
  res.json({ run: await WorkflowRun.findById(started.run._id).lean() })
})
exports.runs = h(async (req, res) => {
  const { wf } = await ownRule(req)
  res.json({ runs: await WorkflowRun.find({ workflow: wf._id }).sort('-startedAt').limit(15).lean() })
})
// every run of every automation in the project, newest first (the "Execution History" tab)
exports.history = h(async (req, res) => {
  const { p } = await access(req, true)
  const q = { project: p._id }
  if (['success', 'failed', 'waiting', 'running'].includes(req.query.status)) q.status = req.query.status
  if (mongoose.isValidObjectId(req.query.rule)) q.workflow = req.query.rule
  const [runs, total, groups] = await Promise.all([
    WorkflowRun.find(q).sort('-startedAt').limit(60).lean(),
    WorkflowRun.countDocuments(q),
    WorkflowRun.aggregate([{ $match: { project: p._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ])
  const names = new Map(
    (
      await Workflow.find({ _id: { $in: runs.map((r) => r.workflow) } })
        .select('name')
        .lean()
    ).map((w) => [String(w._id), w.name])
  )
  res.json({
    total,
    stats: Object.fromEntries(groups.map((x) => [x._id, x.n])),
    runs: runs.map((r) => ({ ...r, workflowName: names.get(String(r.workflow)) || 'Deleted automation' })),
  })
})
exports.records = h(async (req, res) => {
  const { wf } = await ownRule(req)
  const q = { workflow: wf._id, ...(req.query.table && { table: G.slug(req.query.table) }) }
  const rows = await WorkflowRecord.find(q).sort('-createdAt').limit(25).lean()
  const parse = (t) => {
    try {
      return JSON.parse(t)
    } catch {
      return {}
    }
  }
  res.json({
    total: await WorkflowRecord.countDocuments(q),
    records: rows.map((r) => ({ id: String(r._id), table: r.table, data: parse(r.json), createdAt: r.createdAt })),
  })
})
exports.token = h(async (req, res) => {
  const { wf } = await ownRule(req)
  wf.hookToken = G.newToken()
  await wf.save()
  res.json({ hookToken: wf.hookToken })
})
