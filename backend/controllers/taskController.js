const Task = require('../models/Task')
const Project = require('../models/Project')
const Comment = require('../models/Comment')
const { asyncHandler, httpError, escapeRegex } = require('../utils/http')
const { notify } = require('../services/notify')
const { upload } = require('../services/cloudinary')

const load = (id) => Task.findById(id).populate('assignee', 'name email avatar').populate('project', 'name').populate('createdBy', 'name')
const mustFind = async (id) => { const t = await Task.findById(id); if (!t) throw httpError(404, 'Task not found'); return t }
const ensureProject = async (id) => { if (id && !(await Project.exists({ _id: id }))) throw httpError(404, 'Project not found') }
const setStatus = (t, status) => { t.status = status; t.completedAt = status === 'Done' ? new Date() : undefined }

exports.list = asyncHandler(async (req, res) => {
  const { project, status, priority, assignee, q } = req.query; const f = {}
  if (project) f.project = project
  if (status) f.status = status
  if (priority) f.priority = priority
  if (assignee) f.assignee = assignee === 'me' ? req.user._id : assignee
  if (q) f.title = new RegExp(escapeRegex(String(q)), 'i')
  res.json({ tasks: await Task.find(f).select('-description -attachments').populate('assignee', 'name email avatar').populate('project', 'name').sort('-createdAt').lean() })
})
exports.create = asyncHandler(async (req, res) => {
  await ensureProject(req.body.project)
  const t = new Task({ ...req.body, status: undefined, createdBy: req.user._id })
  setStatus(t, req.body.status || 'To Do'); await t.save()
  await notify([t.assignee], `${req.user.name} assigned you "${t.title}"`, '/tasks', req.user.id)
  res.status(201).json({ task: await load(t.id) })
})
exports.get = asyncHandler(async (req, res) => {
  const t = await load(req.params.id); if (!t) throw httpError(404, 'Task not found'); res.json({ task: t })
})
exports.update = asyncHandler(async (req, res) => {
  const t = await mustFind(req.params.id); const b = req.body; const prev = String(t.assignee || '')
  await ensureProject(b.project)
  const { status, ...rest } = b; Object.assign(t, rest)
  if (status && status !== t.status) setStatus(t, status)
  await t.save()
  if (b.assignee && String(b.assignee) !== prev) await notify([b.assignee], `${req.user.name} assigned you "${t.title}"`, '/tasks', req.user.id)
  res.json({ task: await load(t.id) })
})
exports.move = asyncHandler(async (req, res) => {
  const t = await mustFind(req.params.id)
  if (t.status !== req.body.status) setStatus(t, req.body.status)
  await t.save()
  if (t.status === 'Done') await notify([t.createdBy], `"${t.title}" was marked Done`, '/tasks', req.user.id)
  res.json({ task: await load(t.id) })
})
exports.remove = asyncHandler(async (req, res) => {
  const t = await mustFind(req.params.id)
  if (String(t.createdBy) !== req.user.id && req.user.role !== 'admin') throw httpError(403, 'Only the creator or an admin can delete this task')
  await Comment.deleteMany({ task: t._id }); await t.deleteOne(); res.json({ message: 'Task deleted' })
})
exports.addComment = asyncHandler(async (req, res) => {
  const t = await mustFind(req.params.id)
  const c = await (await Comment.create({ task: t._id, author: req.user._id, text: req.body.text })).populate('author', 'name')
  await notify([t.assignee, t.createdBy], `${req.user.name} commented on "${t.title}"`, '/tasks', req.user.id)
  res.status(201).json({ comment: c })
})
exports.comments = asyncHandler(async (req, res) => {
  await mustFind(req.params.id)
  res.json({ comments: await Comment.find({ task: req.params.id }).populate('author', 'name').sort('createdAt') })
})
exports.attach = asyncHandler(async (req, res) => {
  const t = await mustFind(req.params.id)
  if (!req.file) throw httpError(400, 'Attach a file in the "file" field')
  const r = await upload(req.file.buffer, 'tasks')
  t.attachments.push({ url: r.secure_url, publicId: r.public_id, name: req.file.originalname }); await t.save()
  res.status(201).json({ task: await load(t.id) })
})
