const Notification = require('../models/Notification')
let io = null
exports.setIo = (i) => { io = i }
exports.getIo = () => io
exports.notify = async (userIds, text, link, actorId) => {
  const ids = [...new Set(userIds.filter(Boolean).map(String))].filter((i) => i !== String(actorId))
  if (!ids.length) return
  const docs = await Notification.insertMany(ids.map((user) => ({ user, text, link })))
  docs.forEach((d) => io && io.to(`user:${d.user}`).emit('notification', d))
}
