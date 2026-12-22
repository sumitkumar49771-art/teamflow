const User = require('../models/User')
const Task = require('../models/Task')
const Project = require('../models/Project')
const Notification = require('../models/Notification')
const HelpMessage = require('../models/HelpMessage')
const LoginLog = require('../models/LoginLog')
const ChatRead = require('../models/ChatRead')
const { asyncHandler, httpError, signToken, setSession } = require('../utils/http')
const { upload } = require('../services/cloudinary')
const live = require('../services/liveAccess')
const mail = require('../services/email')
const Workspace = require('../models/Workspace')
const { projectFilter } = require('../utils/visibility')
const Message = require('../models/Message')
const { deviceOf } = require('./authController')

// heir: who takes over the projects this person owned (otherwise those projects would be left with a deleted owner)
const cleanup = async (id, heir) => {
  await Task.updateMany({ assignee: id }, { $unset: { assignee: 1 } })
  await Project.updateMany({ members: id }, { $pull: { members: id } })
  if (heir) await Project.updateMany({ owner: id }, { $set: { owner: heir } })
  await ChatRead.deleteMany({ user: id })
  await Notification.deleteMany({ user: id })
  await HelpMessage.deleteMany({ user: id })
  await User.findByIdAndDelete(id)
}
exports.list = asyncHandler(async (_req, res) => res.json({ users: await User.find().sort('name') }))
exports.updateMe = asyncHandler(async (req, res) => {
  const { prefs, ...rest } = req.body
  const { email } = rest
  if (email && (await User.exists({ email, _id: { $ne: req.user._id } }))) throw httpError(409, 'Email already in use')
  Object.assign(req.user, rest)
  if (prefs?.theme) req.user.set('prefs.theme', prefs.theme) // notification switches live in notifPrefs (see /notifications/preferences)
  await req.user.save()
  res.json({ user: req.user })
})
exports.changePassword = asyncHandler(async (req, res) => {
  const u = await User.findById(req.user._id).select('+password')
  if (!(await u.matches(req.body.current))) throw httpError(400, 'Current password is wrong')
  u.password = req.body.next
  u.tokenVersion = (u.tokenVersion || 0) + 1
  await u.save()
  live.signedOutElsewhere(u.id, String(req.get('x-socket-id') || ''))
  const token = signToken(u.id, u.tokenVersion)
  setSession(res, token) // this device carries on with the new login
  res.json({ message: 'Password changed', token })
})
exports.setRole = asyncHandler(async (req, res) => {
  const { role, title } = req.body
  if (role && req.params.id === req.user.id) throw httpError(400, 'You cannot change your own role')
  const u = await User.findByIdAndUpdate(req.params.id, { ...(role && { role }), ...(title && { title }) }, { returnDocument: 'after' })
  if (!u) throw httpError(404, 'User not found')
  if (role) live.roleChanged(u.id, u.role) // an open chat connection loses (or gains) the admin view at once
  res.json({ user: u })
})
exports.remove = asyncHandler(async (req, res) => {
  if (String(req.params.id) === req.user.id) throw httpError(400, 'Use DELETE /api/users/me to delete your own account')
  if (!(await User.exists({ _id: req.params.id }))) throw httpError(404, 'User not found')
  await cleanup(req.params.id, req.user._id)
  live.accountRemoved(req.params.id)
  res.json({ message: 'User removed' })
})
exports.removeMe = asyncHandler(async (req, res) => {
  if (req.user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) === 1)
    throw httpError(400, 'You are the only admin. Make another admin first.')
  const heir = (
    await User.findOne({ role: 'admin', _id: { $ne: req.user._id } })
      .select('_id')
      .lean()
  )?._id
  await cleanup(req.user.id, heir)
  live.accountRemoved(req.user.id)
  res.json({ message: 'Account deleted' })
})
exports.avatar = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'Attach an image in the "file" field')
  const r = await upload(req.file.buffer, 'avatars')
  req.user.avatar = r.secure_url
  await req.user.save()
  res.json({ user: req.user })
})

// admin only: who signed in, when, and from what browser. Newest first; optional ?user=<id> and ?limit=
exports.logins = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 500)
  const filter = /^[a-f\d]{24}$/i.test(String(req.query.user || '')) ? { user: req.query.user } : {}
  const rows = await LoginLog.find(filter).sort({ _id: -1 }).limit(limit).lean()
  res.json({
    logins: rows.map((l) => ({
      id: String(l._id),
      user: String(l.user),
      name: l.name,
      email: l.email,
      role: l.role,
      kind: l.kind,
      device: l.device,
      ip: l.ip,
      at: l.createdAt,
    })),
  })
})

// Invite by email: admins, and people who own a project. The email carries a link to the sign-up page; nobody is created until they sign up.
// When the server has no email set up, the link is handed back so the inviter can send it themselves.
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
exports.invite = asyncHandler(async (req, res) => {
  const { email, name, project } = req.body
  const owns = req.user.role === 'admin' || (await Project.exists({ owner: req.user._id }))
  if (!owns) throw httpError(403, 'Only admins and project owners can invite people')
  if (req.user.role !== 'admin' && (await Workspace.fetch()).invitePolicy === 'admins') throw httpError(403, 'Your workspace lets only admins invite people')
  if (await User.exists({ email })) throw httpError(409, 'This person already has an account')
  let where = ''
  if (project) {
    const p = await Project.findById(project).select('name owner').lean()
    if (!p) throw httpError(404, 'Project not found')
    if (req.user.role !== 'admin' && String(p.owner) !== req.user.id) throw httpError(403, 'Only the project owner can invite to this project')
    where = p.name
  }
  const base = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '')
  const link = `${base}/register?email=${encodeURIComponent(email)}`
  if (!mail.configured()) return res.json({ sent: false, link, message: 'Email is not set up on the server, so copy the link and send it yourself.' })
  const hello = name ? `Hi ${esc(name)},` : 'Hi,'
  await mail
    .send({
      to: email,
      subject: `${req.user.name} invited you to TeamFlow`,
      html: `<p>${hello}</p><p><b>${esc(req.user.name)}</b> invited you to join their team on TeamFlow${where ? ` (project <b>${esc(where)}</b>)` : ''}.</p><p><a href="${link}">Create your account</a></p><p style="color:#64748b;font-size:12px">If you were not expecting this, you can ignore this email.</p>`,
    })
    .catch(() => {
      throw httpError(502, 'The invitation email could not be sent. Check the server email settings.')
    })
  res.json({ sent: true, link, message: `Invitation sent to ${email}` })
})

// ---- Settings > Security and Data & Privacy ----
// The last sign-ins of this account (newest first). Sessions are cookies, not rows, so this is the honest list: "where was I signed in".
exports.sessions = asyncHandler(async (req, res) => {
  const rows = await LoginLog.find({ user: req.user._id }).sort({ _id: -1 }).limit(10).lean()
  res.json({
    current: deviceOf(req.get('user-agent') || ''),
    sessions: rows.map((l) => ({ id: String(l._id), kind: l.kind, device: l.device, ip: l.ip, at: l.createdAt })),
  })
})
// every other device is signed out at once (the same trick as a password change); this one carries on
exports.logoutAll = asyncHandler(async (req, res) => {
  const u = await User.findById(req.user._id)
  u.tokenVersion = (u.tokenVersion || 0) + 1
  await u.save()
  live.signedOutElsewhere(u.id, String(req.get('x-socket-id') || ''))
  setSession(res, signToken(u.id, u.tokenVersion))
  res.json({ message: 'Signed out of all other devices' })
})
// a download of everything this person has in TeamFlow
exports.exportMe = asyncHandler(async (req, res) => {
  const id = req.user._id
  const [projects, tasks, notifications, assistant, messages] = await Promise.all([
    Project.find(await projectFilter(req.user))
      .select('name description status dueDate createdAt')
      .lean(), // the projects this person can see: owned, joined, or holding a task in
    Task.find({ $or: [{ assignee: id }, { createdBy: id }] })
      .select('title description status priority dueDate createdAt')
      .limit(5000)
      .lean(),
    Notification.find({ user: id }).select('text link read createdAt').sort('-createdAt').limit(1000).lean(),
    HelpMessage.find({ user: id }).select('role text createdAt').sort('createdAt').limit(1000).lean(),
    Message.find({ sender: id, deletedForAll: false }).select('channel text createdAt').sort('createdAt').limit(5000).lean(),
  ])
  res.setHeader('Content-Disposition', 'attachment; filename="teamflow-my-data.json"')
  res.json({
    exportedAt: new Date().toISOString(),
    profile: req.user,
    projects,
    tasks,
    notifications,
    assistantConversation: assistant,
    chatMessagesSent: messages,
  })
})
