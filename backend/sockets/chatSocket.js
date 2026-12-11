const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const schemas = require('../utils/schemas')
const { setIo } = require('../services/notify')
const { resolveChannel, saveMessage, deliver } = require('../services/chat')

exports.initSockets = (server) => {
  const io = new Server(server, { cors: { origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((u) => u.trim().replace(/\/$/, '')).filter(Boolean) } })
  setIo(io)
  io.use(async (socket, next) => {
    try {
      const { id } = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET)
      const user = await User.findById(id)
      if (!user) throw new Error('no user')
      socket.user = user; next()
    } catch { next(new Error('Unauthorized')) }
  })
  io.on('connection', (socket) => {
    socket.join(['general', `user:${socket.user.id}`])
    socket.on('message', async (payload, ack) => {
      try {
        const data = schemas.message.parse(payload)
        const msg = await saveMessage(socket.user, resolveChannel(socket.user, data), data.text)
        deliver(io, msg); ack?.({ ok: true, message: msg })
      } catch (e) { ack?.({ ok: false, error: e.message }) }
    })
  })
  return io
}
