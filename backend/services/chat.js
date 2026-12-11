const Message = require('../models/Message')
const Notification = require('../models/Notification')
const { notify } = require('./notify')
const { httpError } = require('../utils/http')
const DM = /^[a-f\d]{24}_[a-f\d]{24}$/i
exports.dmKey = (a, b) => [String(a), String(b)].sort().join('_')
exports.resolveChannel = (user, { channel, to }) => {
  if (to) return exports.dmKey(user.id, to)
  if (channel === 'general') return 'general'
  if (DM.test(channel || '') && channel.split('_').includes(String(user.id))) return channel
  throw httpError(403, 'No access to this channel')
}
// Tell the other person in a DM. One unread "sent you a message" per sender is enough (more would just be noise);
// it clears when they open that conversation. A notification failure must never stop the message itself.
async function notifyDm(user, channel) {
  try {
    const other = channel.split('_').find((id) => id !== String(user.id))
    if (!other) return
    const link = `/chat?with=${user.id}`
    if (await Notification.exists({ user: other, link, read: false })) return
    await notify([other], `${user.name} sent you a message`, link, user.id)
  } catch (e) { console.error('DM notification failed:', e.message) }
}
exports.saveMessage = async (user, channel, text) => {
  const m = await Message.create({ channel, sender: user._id, text })
  if (channel !== 'general') await notifyDm(user, channel)
  return { id: m.id, channel, text, createdAt: m.createdAt, sender: { id: user.id, name: user.name } }
}
exports.deliver = (io, msg) => {
  if (!io) return
  if (msg.channel === 'general') io.to('general').emit('message', msg)
  else msg.channel.split('_').forEach((id) => io.to(`user:${id}`).emit('message', msg))
}
