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

// heir: who takes over the projects this person owned (otherwise those projects would be left with a deleted owner)
const cleanup = async (id, heir) => {
  await Task.updateMany({ assignee: id }, { $unset: { assignee: 1 } })
  await Project.updateMany({ members: id }, { $pull: { members: id } })
  if (heir) await Project.updateMany({ owner: id }, { $set: { owner: heir } })
  await ChatRead.deleteMany({ user: id })
  await Notification.deleteMany({ user: id }); await HelpMessage.deleteMany({ user: id }); await User.findByIdAndDelete(id)
}
exports.list = asyncHandler(async (_req, res) => res.json({ users: await User.find().sort('name') }))
exports.updateMe = asyncHandler(async (req, res) => {
  const { email } = req.body
  if (email && (await User.exists({ email, _id: { $ne: req.user._id } }))) throw httpError(409, 'Email already in use')
  Object.assign(req.user, req.body); await req.user.save()
  res.json({ user: req.user })
})
exports.changePassword = asyncHandler(async (req, res) => {
  const u = await User.findById(req.user._id).select('+password')
  if (!(await u.matches(req.body.current))) throw httpError(400, 'Current password is wrong')
  u.password = req.body.next; u.tokenVersion = (u.tokenVersion || 0) + 1; await u.save()
  live.signedOutElsewhere(u.id, String(req.get('x-socket-id') || ''))
  const token = signToken(u.id, u.tokenVersion); setSession(res, token) // this device carries on with the new login
  res.json({ message: 'Password changed', token })
})
exports.setRole = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw httpError(400, 'You cannot change your own role')
  const u = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { returnDocument: 'after' })
  if (!u) throw httpError(404, 'User not found')
  live.roleChanged(u.id, u.role) // an open chat connection loses (or gains) the admin view at once
  res.json({ user: u })
})
exports.remove = asyncHandler(async (req, res) => {
  if (String(req.params.id) === req.user.id) throw httpError(400, 'Use DELETE /api/users/me to delete your own account')
  if (!(await User.exists({ _id: req.params.id }))) throw httpError(404, 'User not found')
  await cleanup(req.params.id, req.user._id); live.accountRemoved(req.params.id); res.json({ message: 'User removed' })
})
exports.removeMe = asyncHandler(async (req, res) => {
  if (req.user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) === 1) throw httpError(400, 'You are the only admin. Make another admin first.')
  const heir = (await User.findOne({ role: 'admin', _id: { $ne: req.user._id } }).select('_id').lean())?._id
  await cleanup(req.user.id, heir); live.accountRemoved(req.user.id); res.json({ message: 'Account deleted' })
})
exports.avatar = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'Attach an image in the "file" field')
  const r = await upload(req.file.buffer, 'avatars')
  req.user.avatar = r.secure_url; await req.user.save(); res.json({ user: req.user })
})

// admin only: who signed in, when, and from what browser. Newest first; optional ?user=<id> and ?limit=
exports.logins = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 500)
  const filter = /^[a-f\d]{24}$/i.test(String(req.query.user || '')) ? { user: req.query.user } : {}
  const rows = await LoginLog.find(filter).sort({ _id: -1 }).limit(limit).lean()
  res.json({ logins: rows.map((l) => ({ id: String(l._id), user: String(l.user), name: l.name, email: l.email, role: l.role, kind: l.kind, device: l.device, ip: l.ip, at: l.createdAt })) })
})
