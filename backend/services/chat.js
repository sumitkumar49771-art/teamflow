const Message = require('../models/Message')
const Notification = require('../models/Notification')
const Project = require('../models/Project')
const Task = require('../models/Task')
const User = require('../models/User')
const { notify } = require('./notify')
const { httpError } = require('../utils/http')
const { REACTIONS } = require('../utils/schemas')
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
exports.saveMessage = async (user, channel, text) => {
  const m = await Message.create({ channel, sender: user._id, text })
  await (channel.startsWith('project:') ? notifyProject(user, channel) : notifyDm(user, channel))
  return { id: m.id, channel, text, createdAt: m.createdAt, reactions: [], sender: { id: user.id, name: user.name } }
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
exports.deliver = (io, msg) => exports.emitToChannel(io, msg.channel, 'message', msg)

// scope "me": hide it just for this person. scope "all": only the sender, and everyone sees "This message was deleted".
exports.deleteMessage = async (user, id, scope, io) => {
  const m = await Message.findById(id)
  if (!m) throw httpError(404, 'Message not found')
  await exports.resolveChannel(user, { channel: m.channel })
  if (scope === 'all') {
    if (String(m.sender) !== user.id) throw httpError(403, 'Only the sender can delete a message for everyone')
    m.deletedForAll = true; m.text = ''; m.reactions = []; await m.save()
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
