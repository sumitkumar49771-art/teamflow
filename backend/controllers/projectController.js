const Project = require('../models/Project')
const Task = require('../models/Task')
const Comment = require('../models/Comment')
const { asyncHandler, httpError, escapeRegex } = require('../utils/http')
const { notify } = require('../services/notify')

const withProgress = async (docs) => {
  const tasks = await Task.find({ project: { $in: docs.map((d) => d._id) } }).select('project status').lean()
  return docs.map((d) => {
    const t = tasks.filter((x) => String(x.project) === String(d._id)); const done = t.filter((x) => x.status === 'Done').length
    return { ...d.toObject(), taskCount: t.length, doneCount: done, progress: t.length ? Math.round((100 * done) / t.length) : 0 }
  })
}
const find = async (id) => {
  const p = await Project.findById(id).populate('owner', 'name email')
  if (!p) throw httpError(404, 'Project not found')
  return p
}
const canEdit = (p, u) => String(p.owner._id) === u.id || u.role === 'admin'

exports.list = asyncHandler(async (req, res) => {
  const f = {}
  if (req.query.status) f.status = req.query.status
  if (req.query.q) f.name = new RegExp(escapeRegex(String(req.query.q)), 'i')
  const docs = await Project.find(f).populate('owner', 'name email').sort('-createdAt')
  res.json({ projects: await withProgress(docs) })
})
exports.create = asyncHandler(async (req, res) => {
  const p = await Project.create({ ...req.body, owner: req.user._id })
  await notify((await require('../models/User').find({ role: 'admin' })).map((u) => u.id), `New project "${p.name}" created`, `/projects`, req.user.id)
  res.status(201).json({ project: (await withProgress([await find(p.id)]))[0] })
})
exports.get = asyncHandler(async (req, res) => res.json({ project: (await withProgress([await find(req.params.id)]))[0] }))
exports.update = asyncHandler(async (req, res) => {
  const p = await find(req.params.id)
  if (!canEdit(p, req.user)) throw httpError(403, 'Only the owner or an admin can edit this project')
  Object.assign(p, req.body); await p.save()
  res.json({ project: (await withProgress([p]))[0] })
})
exports.remove = asyncHandler(async (req, res) => {
  const p = await find(req.params.id)
  if (!canEdit(p, req.user)) throw httpError(403, 'Only the owner or an admin can delete this project')
  const ids = (await Task.find({ project: p._id }).select('_id')).map((t) => t._id)
  await Comment.deleteMany({ task: { $in: ids } }); await Task.deleteMany({ project: p._id }); await p.deleteOne()
  res.json({ message: 'Project and its tasks deleted' })
})
