const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const schemas = require('../utils/schemas')
const { setIo } = require('../services/notify')
const { resolveChannel, saveMessage, deliver, channelsFor } = require('../services/chat')

const online = new Map() // userId -> number of open tabs; a person is online while this is > 0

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
  // presence goes only to the people you share a project with (admins are not part of chat, so they are never tracked)
  const mates = async (user) => (await channelsFor(user)).people.map((p) => p.id)
  const tell = (ids, payload) => ids.forEach((id) => io.to(`user:${id}`).emit('presence', payload))
  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`)
    socket.on('message', async (payload, ack) => {
      try {
        const data = schemas.message.parse(payload)
        const msg = await saveMessage(socket.user, await resolveChannel(socket.user, data), data.text)
        await deliver(io, msg); ack?.({ ok: true, message: msg })
      } catch (e) { ack?.({ ok: false, error: e.message }) }
    })
    const me = socket.user
    if (me.role === 'admin') return
    ;(async () => {
      try {
        const ids = await mates(me)
        socket.emit('presence:init', ids.filter((id) => online.has(id)))
        const n = (online.get(me.id) || 0) + 1; online.set(me.id, n); socket.counted = true
        if (n === 1) tell(ids, { id: me.id, online: true })
      } catch (e) { console.error('presence failed:', e.message) }
    })()
    socket.on('disconnect', async () => {
      if (!socket.counted) return
      const n = (online.get(me.id) || 1) - 1
      if (n > 0) return online.set(me.id, n)
      online.delete(me.id)
      try { tell(await mates(me), { id: me.id, online: false }) } catch (e) { console.error('presence failed:', e.message) }
    })
  })
  return io
}
