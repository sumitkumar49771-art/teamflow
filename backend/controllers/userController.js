const User = require('../models/User')
const Task = require('../models/Task')
const Project = require('../models/Project')
const Notification = require('../models/Notification')
const HelpMessage = require('../models/HelpMessage')
const { asyncHandler, httpError } = require('../utils/http')
const { upload } = require('../services/cloudinary')

const cleanup = async (id) => {
  await Task.updateMany({ assignee: id }, { $unset: { assignee: 1 } })
  await Project.updateMany({ members: id }, { $pull: { members: id } })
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
  u.password = req.body.next; await u.save()
  res.json({ message: 'Password changed' })
})
exports.setRole = asyncHandler(async (req, res) => {
  if (req.params.id === req.user.id) throw httpError(400, 'You cannot change your own role')
  const u = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { new: true })
  if (!u) throw httpError(404, 'User not found')
  res.json({ user: u })
})
exports.remove = asyncHandler(async (req, res) => {
  if (String(req.params.id) === req.user.id) throw httpError(400, 'Use DELETE /api/users/me to delete your own account')
  if (!(await User.exists({ _id: req.params.id }))) throw httpError(404, 'User not found')
  await cleanup(req.params.id); res.json({ message: 'User removed' })
})
exports.removeMe = asyncHandler(async (req, res) => {
  if (req.user.role === 'admin' && (await User.countDocuments({ role: 'admin' })) === 1) throw httpError(400, 'You are the only admin. Make another admin first.')
  await cleanup(req.user.id); res.json({ message: 'Account deleted' })
})
exports.avatar = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'Attach an image in the "file" field')
  const r = await upload(req.file.buffer, 'avatars')
  req.user.avatar = r.secure_url; await req.user.save(); res.json({ user: req.user })
})
