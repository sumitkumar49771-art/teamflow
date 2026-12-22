const Notification = require('../models/Notification')
const Message = require('../models/Message')
const Task = require('../models/Task')
const Project = require('../models/Project')
const User = require('../models/User')
const { asyncHandler, httpError } = require('../utils/http')
const {
  resolveChannel,
  saveMessage,
  deliver,
  deleteMessage,
  channelsFor,
  toggleReaction,
  shapeReactions,
  shapeReply,
  publicAttachment,
  statusFor,
  markSeen,
  setMuted,
  summaryFor,
  sharedFiles,
  adminConversations,
  adminFiles,
  adminSearch,
  adminClearGroup,
} = require('../services/chat')
const { getIo } = require('../services/notify')
const cloud = require('../services/cloudinary')
const { STATUS } = require('../utils/schemas')

const { TYPES } = require('../services/notify')
const push = (userId, event, payload) => {
  const io = getIo()
  if (io) io.to(`user:${userId}`).emit(event, payload)
} // keeps the person's other tabs and devices in step

exports.notifications = asyncHandler(async (req, res) => {
  const type = TYPES.includes(req.query.type) ? req.query.type : null
  const filter = { user: req.user._id, ...(type && { type }) }
  const [items, unread] = await Promise.all([
    Notification.find(filter).sort('-createdAt').limit(100),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]) // the true unread number, not just those in the latest 100
  res.json({ notifications: items, unread })
})
exports.readOne = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true }, { returnDocument: 'after' })
  if (!n) throw httpError(404, 'Notification not found')
  push(req.user.id, 'notification:read', { id: n.id })
  res.json({ notification: n })
})
exports.readAll = asyncHandler(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true })
  push(req.user.id, 'notification:read', { all: true })
  res.json({ message: 'All marked read' })
})
exports.removeOne = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndDelete({ _id: req.params.id, user: req.user._id })
  if (!n) throw httpError(404, 'Notification not found')
  push(req.user.id, 'notification:deleted', { id: n.id })
  res.json({ message: 'Deleted' })
})
exports.clearAll = asyncHandler(async (req, res) => {
  await Notification.deleteMany({ user: req.user._id })
  push(req.user.id, 'notification:deleted', { all: true })
  res.json({ message: 'Cleared' })
})
const prefsOf = (u) => Object.fromEntries(TYPES.map((t) => [t, u?.notifPrefs?.[t] !== false]))
exports.getPrefs = asyncHandler(async (req, res) => res.json({ preferences: prefsOf(await User.findById(req.user._id).select('notifPrefs').lean()) }))
exports.setPrefs = asyncHandler(async (req, res) => {
  const set = Object.fromEntries(
    Object.entries(req.body)
      .filter(([k, v]) => TYPES.includes(k) && typeof v === 'boolean')
      .map(([k, v]) => [`notifPrefs.${k}`, v])
  )
  const u = await User.findByIdAndUpdate(req.user._id, { $set: set }, { returnDocument: 'after' }).select('notifPrefs').lean()
  res.json({ preferences: prefsOf(u) })
})

exports.channels = asyncHandler(async (req, res) => res.json(await channelsFor(req.user)))
exports.messages = asyncHandler(async (req, res) => {
  const channel = await resolveChannel(req.user, { channel: req.query.channel, to: req.query.with }, 'read')
  const before = new Date(req.query.before) // "load earlier": only messages older than this one
  const rows = await Message.find({ channel, deletedFor: { $ne: req.user._id }, ...(!isNaN(before) && { createdAt: { $lt: before } }) })
    .sort('-createdAt')
    .limit(100)
    .populate('sender', 'name')
  // a sender whose account was deleted populates to null: show "Deleted user" instead of crashing the whole channel
  res.json({
    channel,
    messages: rows
      .reverse()
      .map((m) => ({
        id: m.id,
        channel,
        text: m.deletedForAll ? '' : m.text,
        deleted: m.deletedForAll,
        attachment: publicAttachment(m),
        ...statusFor(m, req.user.id),
        reactions: shapeReactions(m),
        replyTo: m.deletedForAll ? undefined : shapeReply(m),
        createdAt: m.createdAt,
        sender: m.sender ? { id: m.sender.id, name: m.sender.name } : { id: null, name: 'Deleted user' },
      })),
  })
})
exports.sendMessage = asyncHandler(async (req, res) => {
  const msg = await saveMessage(req.user, await resolveChannel(req.user, req.body), req.body.text, undefined, req.body.replyTo)
  await deliver(getIo(), msg)
  res.status(201).json({ message: msg })
})
exports.sendFile = asyncHandler(async (req, res) => {
  const channel = await resolveChannel(req.user, { channel: req.body.channel, to: req.body.to })
  if (!req.file) throw httpError(400, 'Choose a photo, PDF or Office document (max 5 MB)')
  const r = await cloud.upload(req.file.buffer, 'chat')
  const type = String(req.file.mimetype).split(';')[0]
  const image = type.startsWith('image/')
  const audio = type.startsWith('audio/')
  const msg = await saveMessage(
    req.user,
    channel,
    String(req.body.text || '')
      .trim()
      .slice(0, 2000),
    {
      url: r.secure_url,
      publicId: r.public_id,
      resourceType: r.resource_type,
      name: req.file.originalname.slice(0, 120),
      mime: type,
      size: req.file.size,
      kind: image ? 'image' : audio ? 'audio' : 'file',
      ...(audio ? { duration: Math.min(300, Math.max(0, Math.round(Number(req.body.duration) || 0))) } : {}), // seconds, for the player label
    }
  )
  await deliver(getIo(), msg)
  res.status(201).json({ message: msg })
})
exports.chatSummary = asyncHandler(async (req, res) => res.json({ summary: await summaryFor(req.user) }))
exports.chatFiles = asyncHandler(async (req, res) => res.json({ files: await sharedFiles(req.user, req.query.channel) }))
exports.seen = asyncHandler(async (req, res) => res.json(await markSeen(req.user, req.body.channel, getIo())))
exports.mute = asyncHandler(async (req, res) => res.json(await setMuted(req.user, req.body.channel, req.body.muted)))
exports.adminConversations = asyncHandler(async (req, res) => res.json(await adminConversations(req.user)))
exports.adminFiles = asyncHandler(async (req, res) => {
  const channel = req.query.channel ? await resolveChannel(req.user, { channel: req.query.channel }, 'read') : null
  res.json({ files: await adminFiles({ channel, kind: req.query.kind }) })
})
exports.adminSearch = asyncHandler(async (req, res) => res.json({ results: await adminSearch(req.query.q) }))
exports.adminClearGroup = asyncHandler(async (req, res) => res.json(await adminClearGroup(req.params.projectId, getIo())))
exports.reactMessage = asyncHandler(async (req, res) => res.json(await toggleReaction(req.user, req.params.id, req.body.emoji, getIo())))
exports.deleteMessage = asyncHandler(async (req, res) => {
  const scope = req.query.scope === 'all' ? 'all' : 'me'
  res.json(await deleteMessage(req.user, req.params.id, scope, getIo()))
})

const { buildPerformance, personalInsights, isOverdue } = require('../utils/performance')
const snapshots = require('../utils/snapshot')
const snapshot = () =>
  snapshots.read(() =>
    Promise.all([
      Task.find().select('-description -attachments').lean(),
      Project.find().select('name').lean(),
      User.find().select('name email role title').lean(),
    ])
  )

exports.summary = asyncHandler(async (_req, res) => {
  const [tasks, projectDocs, users] = await snapshot()
  const projects = projectDocs.length
  const now = Date.now(),
    done = tasks.filter((t) => t.status === 'Done')
  const perf = buildPerformance(users, tasks, projectDocs, now)
  res.json({
    projects,
    totalTasks: tasks.length,
    completed: done.length,
    pending: tasks.length - done.length,
    overdue: tasks.filter((t) => isOverdue(t, now)).length,
    completionRate: perf.completionRate,
    byStatus: Object.fromEntries(STATUS.map((s) => [s, tasks.filter((t) => t.status === s).length])),
    byPriority: Object.fromEntries(['High', 'Medium', 'Low'].map((p) => [p, tasks.filter((t) => t.priority === p).length])),
    weekly: [3, 2, 1, 0].map((ago, i) => ({
      week: `Week ${i + 1}`,
      completed: done.filter((t) => t.completedAt && Math.floor((now - t.completedAt) / 6048e5) === ago).length,
    })),
    workload: users.map((u) => ({
      id: u._id,
      name: u.name,
      open: tasks.filter((t) => String(t.assignee) === String(u._id) && t.status !== 'Done').length,
      done: done.filter((t) => String(t.assignee) === String(u._id)).length,
    })),
    performance: perf.members,
    insights: perf.insights,
    recent: perf.recent,
  })
})

// Any signed-in member can see their OWN completion stats (never other people's).
exports.myProgress = asyncHandler(async (req, res) => {
  const [tasks, projectDocs, users] = await snapshot()
  const perf = buildPerformance(users, tasks, projectDocs)
  const me = perf.members.find((m) => m.id === req.user.id)
  res.json({ me, teamRate: perf.completionRate, insights: personalInsights(me, perf.completionRate) })
})
