const automation = require('../services/automation')
const Task = require('../models/Task')
const Project = require('../models/Project')
const Comment = require('../models/Comment')
const User = require('../models/User')
const { projectMembers } = require('../services/chat')
const { asyncHandler, httpError, escapeRegex } = require('../utils/http')
const { notify } = require('../services/notify')
const { upload } = require('../services/cloudinary')
const { taskFilter } = require('../utils/visibility')

const load = (id) => Task.findById(id).populate('assignee', 'name email avatar').populate('project', 'name').populate('createdBy', 'name')
const mustFind = async (id) => {
  const t = await Task.findById(id)
  if (!t) throw httpError(404, 'Task not found')
  return t
}
const mustSee = async (id, user) => {
  if (!(await Task.exists({ $and: [{ _id: id }, await taskFilter(user)] }))) throw httpError(404, 'Task not found')
}

// ---- who may change what ----
// Reading is limited by utils/visibility. Changing is limited, because anyone who holds a task in a
// project also joins that project's team chat: putting work into a project is the same thing as letting someone into it.
const isAdmin = (u) => u.role === 'admin'
const isOwner = (p, u) => !!p && String(p.owner) === u.id
const onTeam = (p, u) => isAdmin(u) || isOwner(p, u) || (p.members || []).some((m) => String(m) === u.id)
const loadProject = (id) => Project.findById(id).select('owner members').lean()
// the project must exist, and the caller must be its owner, a member it was added to, or an admin
const projectFor = async (id, user) => {
  if (!id) return null
  const p = await loadProject(id)
  if (!p) throw httpError(404, 'Project not found')
  if (!onTeam(p, user)) throw httpError(403, "You are not on this project's team")
  return p
}
// admins and the project owner decide who joins the team; a plain member can only hand work to people already in it
const checkAssignee = async (p, assignee, user) => {
  if (!assignee) return
  if (!(await User.exists({ _id: assignee }))) throw httpError(404, 'Assignee not found')
  if (!p || isAdmin(user) || isOwner(p, user)) return
  if (!(await projectMembers(p._id)).some((m) => m.id === String(assignee)))
    throw httpError(403, 'Only the project owner or an admin can add someone new to the team')
}
// the task, loaded only if the caller may change it: its creator, its assignee, the project owner, or an admin
const forChange = async (id, user) => {
  const t = await mustFind(id)
  const p = t.project ? await loadProject(t.project) : null
  const mine = [t.createdBy, t.assignee].some((x) => x && String(x) === user.id)
  if (!(mine || isAdmin(user) || isOwner(p, user))) throw httpError(403, 'Only the creator, the assignee, the project owner or an admin can change this task')
  return { t, p }
}
const setStatus = (t, status) => {
  t.status = status
  t.completedAt = status === 'Done' ? new Date() : undefined
}

exports.list = asyncHandler(async (req, res) => {
  const { project, status, priority, assignee, q } = req.query
  const f = {}
  if (project) f.project = project
  if (status) f.status = status
  if (priority) f.priority = priority
  if (assignee) f.assignee = assignee === 'me' ? req.user._id : assignee
  if (q) f.title = new RegExp(escapeRegex(String(q)), 'i')
  const tasks = await Task.find({ $and: [f, await taskFilter(req.user)] })
    .select('-description -attachments')
    .sort('-createdAt')
    .lean()
  // fetch the people and projects once and attach them here: populate() did the same job 25x slower on big lists (1 s of 1.5 s for 50,000 tasks)
  const ids = (key) => [
    ...new Set(
      tasks
        .map((t) => t[key])
        .filter(Boolean)
        .map(String)
    ),
  ]
  const [people, projects] = await Promise.all([
    User.find({ _id: { $in: ids('assignee') } })
      .select('name email avatar')
      .lean(),
    Project.find({ _id: { $in: ids('project') } })
      .select('name')
      .lean(),
  ])
  const byId = (rows) => new Map(rows.map((x) => [String(x._id), x]))
  const who = byId(people),
    where = byId(projects)
  res.json({
    tasks: tasks.map((t) => ({
      ...t,
      assignee: t.assignee ? who.get(String(t.assignee)) || null : t.assignee,
      project: t.project ? where.get(String(t.project)) || null : t.project,
    })),
  })
})
exports.create = asyncHandler(async (req, res) => {
  const p = await projectFor(req.body.project, req.user)
  await checkAssignee(p, req.body.assignee, req.user)
  const t = new Task({ ...req.body, status: undefined, createdBy: req.user._id })
  setStatus(t, req.body.status || 'To Do')
  await t.save()
  await notify([t.assignee], `${req.user.name} assigned you "${t.title}"`, '/tasks', req.user.id, { type: 'task', title: 'Task Assigned' })
  await automation.created(t, req.user)
  res.status(201).json({ task: await load(t.id) })
})
exports.get = asyncHandler(async (req, res) => {
  await mustSee(req.params.id, req.user)
  const t = await load(req.params.id)
  if (!t) throw httpError(404, 'Task not found')
  res.json({ task: t })
})
exports.update = asyncHandler(async (req, res) => {
  const { t, p } = await forChange(req.params.id, req.user)
  const b = req.body
  const prev = String(t.assignee || '')
  const moving = !!b.project && String(b.project) !== String(t.project || '')
  const target = moving ? await projectFor(b.project, req.user) : p // moving a task into another project needs a place on that team
  const assignee = b.assignee === undefined ? t.assignee : b.assignee // null = unassign: nobody to check
  if (assignee && (moving || (b.assignee && String(b.assignee) !== prev))) await checkAssignee(target, assignee, req.user)
  const from = t.status
  const { status, ...rest } = b
  Object.assign(t, rest)
  if (status && status !== t.status) setStatus(t, status)
  if (t.isModified('dueDate')) t.reminded = [] // a new deadline gets its own reminders
  await t.save()
  await automation.run(t, req.user, from)
  if (b.assignee && String(b.assignee) !== prev)
    await notify([b.assignee], `${req.user.name} assigned you "${t.title}"`, '/tasks', req.user.id, { type: 'task', title: 'Task Assigned' })
  res.json({ task: await load(t.id) })
})
exports.move = asyncHandler(async (req, res) => {
  const { t } = await forChange(req.params.id, req.user)
  const from = t.status
  if (t.status !== req.body.status) setStatus(t, req.body.status)
  await t.save()
  await automation.run(t, req.user, from)
  if (t.status === 'Done') await notify([t.createdBy], `"${t.title}" was marked Done`, '/tasks', req.user.id, { type: 'task', title: 'Task Completed' })
  res.json({ task: await load(t.id) })
})
exports.remove = asyncHandler(async (req, res) => {
  const t = await mustFind(req.params.id)
  if (String(t.createdBy) !== req.user.id && req.user.role !== 'admin') throw httpError(403, 'Only the creator or an admin can delete this task')
  await Comment.deleteMany({ task: t._id })
  await t.deleteOne()
  res.json({ message: 'Task deleted' })
})
exports.addComment = asyncHandler(async (req, res) => {
  await mustSee(req.params.id, req.user)
  const t = await mustFind(req.params.id)
  const c = await (await Comment.create({ task: t._id, author: req.user._id, text: req.body.text })).populate('author', 'name')
  await notify([t.assignee, t.createdBy], `${req.user.name} commented on "${t.title}"`, '/tasks', req.user.id, { type: 'task', title: 'New Comment' })
  res.status(201).json({ comment: c })
})
exports.comments = asyncHandler(async (req, res) => {
  await mustSee(req.params.id, req.user)
  res.json({ comments: await Comment.find({ task: req.params.id }).populate('author', 'name').sort('createdAt') })
})
exports.attach = asyncHandler(async (req, res) => {
  const { t } = await forChange(req.params.id, req.user)
  if (!req.file) throw httpError(400, 'Attach a file in the "file" field')
  const r = await upload(req.file.buffer, 'tasks')
  t.attachments.push({ url: r.secure_url, publicId: r.public_id, name: req.file.originalname })
  await t.save()
  res.status(201).json({ task: await load(t.id) })
})
