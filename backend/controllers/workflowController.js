const Workflow = require('../models/Workflow')
const Project = require('../models/Project')
const { asyncHandler: h, httpError } = require('../utils/http')

async function access(req, write) {
  const p = await Project.findById(req.params.id).populate('owner members', 'name').lean()
  if (!p) throw httpError(404, 'Project not found')
  const people = [p.owner, ...p.members].filter(Boolean)
  const canEdit = req.user.role === 'admin' || String(p.owner?._id) === req.user.id
  if (!canEdit && (write || !people.some((u) => String(u._id) === req.user.id))) throw httpError(403, write ? 'Only the project owner or an admin can change automations' : 'You are not in this project')
  return { p, people, canEdit }
}

exports.list = h(async (req, res) => {
  const { p, people, canEdit } = await access(req)
  res.json({ canEdit, people, rules: await Workflow.find({ project: p._id }).sort('-createdAt').lean() })
})

exports.save = h(async (req, res) => {
  const { p, people } = await access(req, true)
  const b = req.body, data = { project: p._id }
  for (const k of ['name', 'enabled', 'titleHas', 'priority', 'taskTitle', 'assignee', 'dueDays', 'notifyUser', 'message']) if (b[k] !== undefined) data[k] = b[k] === '' && ['assignee', 'notifyUser'].includes(k) ? null : b[k]
  const inTeam = (id) => !id || people.some((u) => String(u._id) === String(id))
  if (!String(data.name || '').trim()) throw httpError(400, 'Give the automation a name')
  if (!inTeam(data.assignee) || !inTeam(data.notifyUser)) throw httpError(400, 'Choose people from this project')
  const task = data.taskTitle && data.assignee, note = data.message && data.notifyUser
  if (data.enabled && !task && !note) throw httpError(400, 'Add an action: a task with a person, or a message with a person')
  try {
    const rule = b._id ? await Workflow.findOneAndUpdate({ _id: b._id, project: p._id }, data, { new: true, runValidators: true }) : await Workflow.create(data)
    if (!rule) throw httpError(404, 'Automation not found')
    res.json(rule)
  } catch (e) { throw e.status ? e : httpError(400, 'Please check the values') }
})

exports.remove = h(async (req, res) => {
  const { p } = await access(req, true)
  await Workflow.deleteOne({ _id: req.query.rule, project: p._id })
  res.json({ ok: true })
})
