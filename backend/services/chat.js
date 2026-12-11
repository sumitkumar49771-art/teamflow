const Message = require('../models/Message')
const { httpError } = require('../utils/http')
const DM = /^[a-f\d]{24}_[a-f\d]{24}$/i
exports.dmKey = (a, b) => [String(a), String(b)].sort().join('_')
exports.resolveChannel = (user, { channel, to }) => {
  if (to) return exports.dmKey(user.id, to)
  if (channel === 'general') return 'general'
  if (DM.test(channel || '') && channel.split('_').includes(String(user.id))) return channel
  throw httpError(403, 'No access to this channel')
}
exports.saveMessage = async (user, channel, text) => {
  const m = await Message.create({ channel, sender: user._id, text })
  return { id: m.id, channel, text, createdAt: m.createdAt, sender: { id: user.id, name: user.name } }
}
exports.deliver = (io, msg) => {
  if (!io) return
  if (msg.channel === 'general') io.to('general').emit('message', msg)
  else msg.channel.split('_').forEach((id) => io.to(`user:${id}`).emit('message', msg))
}
