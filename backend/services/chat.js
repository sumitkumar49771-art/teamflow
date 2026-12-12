const Message = require('../models/Message')
const Notification = require('../models/Notification')
const Project = require('../models/Project')
const Task = require('../models/Task')
const User = require('../models/User')
const { notify } = require('./notify')
const { httpError } = require('../utils/http')
const { REACTIONS } = require('../utils/schemas')
const cloud = require('./cloudinary')
exports.online = new Map() // userId -> number of open tabs (kept by the socket layer); online = message is "delivered" at once
const DM = /^[a-f\d]{24}_[a-f\d]{24}$/i
const PROJECT = /^project:([a-f\d]{24})$/i
exports.dmKey = (a, b) => [String(a), String(b)].sort().join('_')

// Chat lives inside project teams. A project's team = its owner + the members added to it + anyone who has a task in it.
// Admins are never part of a team chat, so they can neither read nor write it.
exports.projectMembers = async (projectId) => {
  const p = await Project.findById(projectId).select('owner members').lean()
  if (!p) return []
  const ids = new Set([String(p.owner), ...(p.members || []).map(String)])
  ;(await Task.distinct('assignee', { project: projectId })).forEach((x) => x && ids.add(String(x)))
  return User.find({ _id: { $in: [...ids] }, role: { $ne: 'admin' } }).select('name email title').sort('name')
}
const myProjects = async (user) => {
  const assigned = await Task.distinct('project', { assignee: user._id })
  return Project.find({ $or: [{ owner: user._id }, { members: user._id }, { _id: { $in: assigned } }] }).select('name').sort('name')
}
// the project teams I am in, plus the people I share a project with (for private 1:1 chats)
exports.channelsFor = async (user) => {
  const projects = []; const people = new Map()
  for (const p of await myProjects(user)) {
    const members = await exports.projectMembers(p.id)
    if (!members.some((m) => m.id === user.id)) continue
    projects.push({ id: `project:${p.id}`, name: p.name, members: members.map((m) => ({ id: m.id, name: m.name })) })
    members.filter((m) => m.id !== user.id).forEach((m) => people.set(m.id, { id: m.id, name: m.name, email: m.email, title: m.title }))
  }
  return { projects, people: [...people.values()] }
}
const assertTeammate = async (user, otherId) => {
  const { people } = await exports.channelsFor(user)
  if (!people.some((p) => p.id === String(otherId))) throw httpError(403, 'You can only message people you share a project with')
}

exports.resolveChannel = async (user, { channel, to }) => {
  if (user.role === 'admin') throw httpError(403, 'Chat is only for project team members')
  if (to) { await assertTeammate(user, to); return exports.dmKey(user.id, to) }
  const pm = PROJECT.exec(channel || '')
  if (pm) {
    if ((await exports.projectMembers(pm[1])).some((m) => m.id === user.id)) return `project:${pm[1]}`
    throw httpError(403, 'You are not in this project team')
  }
  if (DM.test(channel || '') && channel.split('_').includes(String(user.id))) {
    await assertTeammate(user, channel.split('_').find((id) => id !== String(user.id)))
    return channel
  }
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
// Same idea for a project chat: one unread "new messages" notification per person until they open it.
async function notifyProject(user, channel) {
  try {
    const projectId = channel.slice('project:'.length)
    const others = (await exports.projectMembers(projectId)).map((m) => m.id).filter((id) => id !== user.id)
    const link = `/chat?room=${channel}`
    const already = new Set((await Notification.find({ user: { $in: others }, link, read: false }).select('user').lean()).map((n) => String(n.user)))
    const todo = others.filter((id) => !already.has(id))
    if (!todo.length) return
    const p = await Project.findById(projectId).select('name').lean()
    await notify(todo, `New messages in "${p?.name || 'your project'}" chat`, link, user.id)
  } catch (e) { console.error('Project chat notification failed:', e.message) }
}
exports.shapeReactions = (m) => (m.reactions || []).filter((r) => r.users.length).map((r) => ({ emoji: r.emoji, users: r.users.map(String) }))
// what the browser may see of an attachment (never the storage id)
exports.publicAttachment = (m) => (m.deletedForAll || !m.attachment?.url ? undefined : { url: m.attachment.url, name: m.attachment.name, kind: m.attachment.kind, size: m.attachment.size, duration: m.attachment.duration })
// ticks are for the sender only: who got it and who opened it
exports.statusFor = (m, viewerId) => (String(m.sender?._id || m.sender) === String(viewerId) ? { deliveredTo: (m.deliveredTo || []).map(String), seenBy: (m.seenBy || []).map(String) } : {})
exports.saveMessage = async (user, channel, text, attachment) => {
  const m = await Message.create({ channel, sender: user._id, text, ...(attachment ? { attachment } : {}) })
  await (channel.startsWith('project:') ? notifyProject(user, channel) : notifyDm(user, channel))
  return { id: m.id, channel, text, attachment: exports.publicAttachment(m), createdAt: m.createdAt, reactions: [], sender: { id: user.id, name: user.name } }
}
// who should hear about an event in this channel
const audience = async (channel) => {
  const pm = PROJECT.exec(channel)
  return pm ? (await exports.projectMembers(pm[1])).map((m) => m.id) : channel.split('_')
}
exports.emitToChannel = async (io, channel, event, payload) => {
  if (!io) return
  try { (await audience(channel)).forEach((id) => io.to(`user:${id}`).emit(event, payload)) } catch (e) { console.error('chat emit failed:', e.message) }
}
// Send it to the team. Anyone who is online right now has "got" it: that is the grey double tick for the sender.
exports.deliver = async (io, msg) => {
  const ids = await audience(msg.channel)
  const online = ids.filter((id) => id !== msg.sender.id && exports.online.has(id))
  msg.deliveredTo = online; msg.seenBy = []
  if (online.length) await Message.updateOne({ _id: msg.id }, { $addToSet: { deliveredTo: { $each: online } } })
  if (!io) return
  const { deliveredTo, seenBy, ...pub } = msg
  ids.forEach((id) => io.to(`user:${id}`).emit('message', id === msg.sender.id ? msg : pub))
}
// tell each sender how their messages are doing: { updates: [{ id, channel, deliveredTo, seenBy }] }
const pushStatus = (io, rows, meId, seen) => {
  if (!io) return
  const bySender = new Map()
  for (const r of rows) {
    const d = new Set((r.deliveredTo || []).map(String)).add(String(meId)); const s = new Set((r.seenBy || []).map(String))
    if (seen) s.add(String(meId))
    const k = String(r.sender); if (!bySender.has(k)) bySender.set(k, [])
    bySender.get(k).push({ id: r.id, channel: r.channel, deliveredTo: [...d], seenBy: [...s] })
  }
  bySender.forEach((updates, sender) => io.to(`user:${sender}`).emit('message:status', { updates }))
}
// the person opened the app: everything waiting for them counts as delivered
exports.deliverPending = async (io, user) => {
  const { projects, people } = await exports.channelsFor(user)
  const channels = [...projects.map((p) => p.id), ...people.map((p) => exports.dmKey(user.id, p.id))]
  const rows = await Message.find({ channel: { $in: channels }, sender: { $ne: user._id }, deliveredTo: { $ne: user._id }, deletedForAll: false }).sort('-createdAt').limit(300).select('channel sender deliveredTo seenBy')
  if (!rows.length) return
  await Message.updateMany({ _id: { $in: rows.map((r) => r._id) } }, { $addToSet: { deliveredTo: user._id } })
  pushStatus(io, rows, user.id, false)
}
// the person is looking at this chat: the messages in it from others are seen
exports.markSeen = async (user, channelRaw, io) => {
  const channel = await exports.resolveChannel(user, { channel: channelRaw })
  const rows = await Message.find({ channel, sender: { $ne: user._id }, seenBy: { $ne: user._id }, deletedForAll: false }).limit(300).select('channel sender deliveredTo seenBy')
  if (rows.length) {
    await Message.updateMany({ _id: { $in: rows.map((r) => r._id) } }, { $addToSet: { deliveredTo: user._id, seenBy: user._id } })
    pushStatus(io, rows, user.id, true)
  }
  return { marked: rows.length }
}

// scope "me": hide it just for this person. scope "all": only the sender, and everyone sees "This message was deleted".
exports.deleteMessage = async (user, id, scope, io) => {
  const m = await Message.findById(id)
  if (!m) throw httpError(404, 'Message not found')
  await exports.resolveChannel(user, { channel: m.channel })
  if (scope === 'all') {
    if (String(m.sender) !== user.id) throw httpError(403, 'Only the sender can delete a message for everyone')
    const gone = m.attachment?.publicId ? { id: m.attachment.publicId, type: m.attachment.resourceType } : null
    m.deletedForAll = true; m.text = ''; m.reactions = []; m.attachment = undefined; await m.save()
    if (gone) await cloud.remove(gone.id, gone.type) // the file goes too, not just the bubble
    await exports.emitToChannel(io, m.channel, 'message:deleted', { id: m.id, channel: m.channel })
  } else await Message.updateOne({ _id: m._id }, { $addToSet: { deletedFor: user._id } })
  return { id: m.id, channel: m.channel, scope }
}

// tap an emoji to react, tap it again to take it back
exports.toggleReaction = async (user, id, emoji, io) => {
  if (!REACTIONS.includes(emoji)) throw httpError(400, 'Unsupported reaction')
  const m = await Message.findById(id)
  if (!m) throw httpError(404, 'Message not found')
  await exports.resolveChannel(user, { channel: m.channel })
  if (m.deletedForAll) throw httpError(400, 'This message was deleted')
  const r = m.reactions.find((x) => x.emoji === emoji)
  if (!r) m.reactions.push({ emoji, users: [user._id] })
  else if (r.users.some((u) => String(u) === user.id)) {
    r.users = r.users.filter((u) => String(u) !== user.id)
    if (!r.users.length) m.reactions = m.reactions.filter((x) => x.emoji !== emoji)
  } else r.users.push(user._id)
  await m.save()
  const payload = { id: m.id, channel: m.channel, reactions: exports.shapeReactions(m) }
  await exports.emitToChannel(io, m.channel, 'message:reaction', payload)
  return payload
}
