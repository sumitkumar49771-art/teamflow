const { Server } = require('socket.io')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const schemas = require('../utils/schemas')
const { setIo } = require('../services/notify')
const { cookieToken } = require('../utils/http')
const { resolveChannel, saveMessage, deliver, channelsFor, deliverPending, online, typing } = require('../services/chat') // online: userId -> open tabs

exports.initSockets = (server) => {
  const origins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((u) => u.trim().replace(/\/$/, ''))
    .filter(Boolean)
  const io = new Server(server, { cors: { origin: origins, credentials: true } })
  setIo(io)
  io.use(async (socket, next) => {
    try {
      const { headers, auth } = socket.handshake
      // the browser sends the login cookie by itself; then the page must be ours (same address as the server, or listed in CLIENT_URL)
      const fromCookie = !auth?.token
      if (fromCookie && headers.origin && !origins.includes(headers.origin.replace(/\/$/, '')) && new URL(headers.origin).host !== headers.host)
        throw new Error('foreign origin')
      const { id, v = 0 } = jwt.verify(auth?.token || cookieToken(headers), process.env.JWT_SECRET)
      const user = await User.findById(id)
      if (!user || v !== (user.tokenVersion || 0)) throw new Error('no user')
      socket.user = user
      next()
    } catch {
      next(new Error('Unauthorized'))
    }
  })
  // presence goes to the people you can chat with, and always to admins
  const mates = async (user) => (await channelsFor(user)).people.map((p) => p.id)
  const tell = (ids, payload) => {
    ids.forEach((id) => io.to(`user:${id}`).emit('presence', payload))
    io.to('admins').emit('presence', payload)
  }
  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`)
    if (socket.user.role === 'admin') socket.join('admins') // admins hear every chat and every presence change
    // the socket remembers the account from sign-in; re-read it so a deleted or demoted person is not trusted any longer
    const current = async () => {
      const u = await User.findById(socket.user.id)
      if (!u) {
        socket.disconnect(true)
        throw new Error('This account no longer exists')
      }
      socket.user = u
      if (u.role === 'admin') socket.join('admins')
      else socket.leave('admins')
      return u
    }
    socket.on('message', async (payload, reply) => {
      const ack = typeof reply === 'function' ? reply : () => {}
      try {
        const data = schemas.message.parse(payload)
        const user = await current()
        const msg = await saveMessage(user, await resolveChannel(user, data), data.text, undefined, data.replyTo)
        await deliver(io, msg)
        ack({ ok: true, message: msg })
      } catch (e) {
        ack({ ok: false, error: e.message })
      }
    })
    // typing indicator: { channel, on }. Anything wrong with it is ignored, it is only a hint.
    socket.on('typing', async (payload) => {
      try {
        if (typeof payload?.channel !== 'string' || payload.channel.length > 100) return
        await typing(io, await current(), payload.channel, payload.on !== false)
      } catch {
        /* not allowed or too fast: nobody needs to know */
      }
    })
    const me = socket.user
    ;(async () => {
      try {
        const ids = await mates(me)
        if (socket.disconnected) return // closed while we were loading: counting it now would leave them "online" forever
        socket.emit('presence:init', me.role === 'admin' ? [...online.keys()] : ids.filter((id) => online.has(id))) // admins see everyone
        const n = (online.get(me.id) || 0) + 1
        online.set(me.id, n)
        socket.counted = true
        if (n === 1) tell(ids, { id: me.id, online: true })
        await deliverPending(io, me)
      } catch (e) {
        console.error('presence failed:', e.message)
      }
    })()
    socket.on('disconnect', async () => {
      if (!socket.counted) return
      const n = (online.get(me.id) || 1) - 1
      if (n > 0) return online.set(me.id, n)
      online.delete(me.id)
      try {
        tell(await mates(me), { id: me.id, online: false })
      } catch (e) {
        console.error('presence failed:', e.message)
      }
    })
  })
  return io
}
