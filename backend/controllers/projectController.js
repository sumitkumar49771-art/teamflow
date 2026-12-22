const Project = require('../models/Project')
const Task = require('../models/Task')
const Comment = require('../models/Comment')
const { asyncHandler, httpError, escapeRegex } = require('../utils/http')
const User = require('../models/User')
const { projectFilter } = require('../utils/visibility')
const { notify } = require('../services/notify')
const Workflow = require('../models/Workflow')
const WorkflowRun = require('../models/WorkflowRun')
const WorkflowJob = require('../models/WorkflowJob')
const WorkflowRecord = require('../models/WorkflowRecord')
const Message = require('../models/Message')
const ChatRead = require('../models/ChatRead')
const Notification = require('../models/Notification')
const cloud = require('../services/cloudinary')
const engine = require('../services/engine')

// everything that only exists because the project does: automations (they would keep running) and the team chat
const removeLeftovers = async (projectId) => {
  const channel = `project:${projectId}`
  const files = await Message.find({ channel, 'attachment.publicId': { $exists: true } })
    .select('attachment')
    .lean()
  await Promise.all([Workflow, WorkflowRun, WorkflowJob, WorkflowRecord].map((M) => M.deleteMany({ project: projectId })))
  await Promise.all([Message.deleteMany({ channel }), ChatRead.deleteMany({ channel }), Notification.deleteMany({ link: `/chat?room=${channel}` })])
  await Promise.all(files.map((m) => cloud.remove(m.attachment.publicId, m.attachment.resourceType)))
}

// task counts come from ONE grouped query (no task documents are downloaded, no loop over every task per project)
const withProgress = async (docs) => {
  const rows = await Task.aggregate([
    { $match: { project: { $in: docs.map((d) => d._id) } } },
    { $group: { _id: { p: '$project', done: { $eq: ['$status', 'Done'] } }, n: { $sum: 1 } } },
  ])
  const total = new Map(),
    done = new Map()
  for (const r of rows) {
    const k = String(r._id.p)
    total.set(k, (total.get(k) || 0) + r.n)
    if (r._id.done) done.set(k, r.n)
  }
  return docs.map((d) => {
    const k = String(d._id)
    const t = total.get(k) || 0
    const dn = done.get(k) || 0
    return { ...(d.toObject ? d.toObject() : d), taskCount: t, doneCount: dn, progress: t ? Math.round((100 * dn) / t) : 0 }
  })
}
const find = async (id) => {
  const p = await Project.findById(id).populate('owner', 'name email').populate('members', 'name email')
  if (!p) throw httpError(404, 'Project not found')
  return p
}
// the owner's account may have been deleted (populate gives null): then only admins can edit, and nothing crashes
const canEdit = (p, u) => String(p.owner?._id) === u.id || u.role === 'admin'
// only real, non-admin accounts can join a team (admins never take part in chats); the owner is always in it already
const cleanMembers = async (ids, ownerId) => {
  const want = [...new Set((ids || []).map(String))].filter((x) => x !== String(ownerId))
  return (await User.find({ _id: { $in: want }, role: { $ne: 'admin' } }).select('_id')).map((u) => u._id)
}

exports.list = asyncHandler(async (req, res) => {
  const f = {}
  if (req.query.status) f.status = req.query.status
  if (req.query.q) f.name = new RegExp(escapeRegex(String(req.query.q)), 'i')
  const docs = await Project.find({ $and: [f, await projectFilter(req.user)] })
    .populate('owner', 'name email')
    .populate('members', 'name email')
    .sort('-createdAt')
    .lean()
  res.json({ projects: await withProgress(docs) })
})
exports.create = asyncHandler(async (req, res) => {
  const p = await Project.create({ ...req.body, members: await cleanMembers(req.body.members, req.user._id), owner: req.user._id })
  await notify(p.members.map(String), `You were added to the "${p.name}" team`, '/chat', req.user.id, { type: 'team', title: 'Added to Team' })
  await notify((await User.distinct('_id', { role: 'admin' })).map(String), `New project "${p.name}" created`, `/projects`, req.user.id, {
    type: 'project',
    title: 'New Project',
  })
  await engine.onProjectCreated(p, req.user) // "New project" automations of the owner's other projects (never throws)
  res.status(201).json({ project: (await withProgress([await find(p.id)]))[0] })
})
exports.get = asyncHandler(async (req, res) => {
  const p = await find(req.params.id)
  // "not found", so that ids cannot be used to learn which projects exist
  if (!(await Project.exists({ $and: [{ _id: p._id }, await projectFilter(req.user)] }))) throw httpError(404, 'Project not found')
  res.json({ project: (await withProgress([p]))[0] })
})
exports.update = asyncHandler(async (req, res) => {
  const p = await find(req.params.id)
  if (!canEdit(p, req.user)) throw httpError(403, 'Only the owner or an admin can edit this project')
  const before = (p.members || []).map((m) => String(m._id))
  const { members, ...rest } = req.body
  Object.assign(p, rest)
  if (members) p.members = await cleanMembers(members, p.owner?._id)
  await p.save()
  await p.populate('members', 'name email')
  await notify(
    p.members.map((m) => String(m._id)).filter((x) => !before.includes(x)),
    `You were added to the "${p.name}" team`,
    '/chat',
    req.user.id,
    { type: 'team', title: 'Added to Team' }
  )
  res.json({ project: (await withProgress([p]))[0] })
})
exports.remove = asyncHandler(async (req, res) => {
  const p = await find(req.params.id)
  if (!canEdit(p, req.user)) throw httpError(403, 'Only the owner or an admin can delete this project')
  const ids = (await Task.find({ project: p._id }).select('_id')).map((t) => t._id)
  await Comment.deleteMany({ task: { $in: ids } })
  await Task.deleteMany({ project: p._id })
  await removeLeftovers(p._id)
  await p.deleteOne()
  res.json({ message: 'Project and its tasks deleted' })
})
exports.leave = asyncHandler(async (req, res) => {
  const p = await find(req.params.id)
  if (String(p.owner?._id) === req.user.id) throw httpError(400, 'The owner cannot leave their own project')
  p.members = p.members.filter((m) => String(m._id) !== req.user.id)
  await p.save()
  res.json({ message: 'You left the project' })
})
// everything uploaded for a project: files attached to its tasks and files shared in its team chat
exports.files = asyncHandler(async (req, res) => {
  const p = await find(req.params.id)
  if (!(await Project.exists({ $and: [{ _id: p._id }, await projectFilter(req.user)] }))) throw httpError(404, 'Project not found')
  const [tasks, msgs] = await Promise.all([
    Task.find({ project: p._id, 'attachments.0': { $exists: true } })
      .select('title attachments updatedAt')
      .lean(),
    Message.find({ channel: `project:${p._id}`, 'attachment.url': { $exists: true }, deletedForAll: { $ne: true }, deletedFor: { $ne: req.user._id } })
      .populate('sender', 'name')
      .sort('-createdAt')
      .limit(100)
      .lean(),
  ])
  const files = [
    ...tasks.flatMap((t) => t.attachments.map((a) => ({ name: a.name || 'File', url: a.url, source: 'task', where: t.title, by: '', at: t.updatedAt }))),
    ...msgs.map((m) => ({
      name: m.attachment.name || 'File',
      url: m.attachment.url,
      source: 'chat',
      where: 'Team chat',
      by: m.sender?.name || '',
      at: m.createdAt,
      size: m.attachment.size || null,
      kind: m.attachment.kind || 'file',
    })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at))
  res.json({ files })
})
