// Open chat connections must follow account changes right away, not only at the next sign-in.
const { getIo } = require('./notify')
const mine = (io, id) => io.in(`user:${id}`)
// admin <-> member: only admins sit in the "admins" room that hears every chat
exports.roleChanged = (id, role) => {
  const io = getIo(); if (!io) return
  if (role === 'admin') mine(io, id).socketsJoin('admins'); else mine(io, id).socketsLeave('admins')
}
// deleted account: close every open connection it has
exports.accountRemoved = (id) => { getIo()?.in(`user:${id}`).disconnectSockets(true) }
