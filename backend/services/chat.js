const Message = require('../models/Message')
const Notification = require('../models/Notification')
const Project = require('../models/Project')
const Task = require('../models/Task')
const User = require('../models/User')
const { notify } = require('./notify')
const { allow } = require('../utils/limit')
const { httpError } = require('../utils/http')
const { REACTIONS } = require('../utils/schemas')
const cloud = require('./cloudinary')
const ChatRead = require('../models/ChatRead')
const isAdmin = (u) => u.role === 'admin'
exports.online = new Map() // userId -> number of open tabs (kept by the socket layer); online = message is "delivered" at once
const DM = /^[a-f\d]{24}_[a-f\d]{24}$/i
const PROJECT = /^project:([a-f\d]{24})$/i
exports.dmKey = (a, b) => [String(a), String(b)].sort().join('_')

// Chat lives inside project teams. A project's team = its owner + the members added to it + anyone who has a task in it.
// Admins are not team members, but they can read every chat and write in project groups and in their own 1:1 chats.
// the teams of MANY projects with 2 queries in total (it used to be 3 queries per project, on every message and every page of the admin chat)
const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
const teamsOf = async (projects) => {
  const rows = await Task.aggregate([
    { $match: { project: { $in: projects.map((p) => p._id) }, assignee: { $ne: null } } },
    { $group: { _id: { p: '$project', a: '$assignee' } } },
  ])
  const ids = new Map()
  const all = new Set()
  const add = (k, id) => {
    if (!ids.has(k)) ids.set(k, new Set())
    ids.get(k).add(String(id))
    all.add(String(id))
  }
  projects.forEach((p) => {
    add(String(p._id), p.owner)
    ;(p.members || []).forEach((m) => add(String(p._id), m))
  })
  rows.forEach((r) => add(String(r._id.p), r._id.a))
  const users = await User.find({ _id: { $in: [...all] }, role: { $ne: 'admin' } })
    .select('name email title')
    .lean()
  const byId = new Map(users.map((u) => [String(u._id), { id: String(u._id), name: u.name, email: u.email, title: u.title }]))
  return new Map(
    projects.map((p) => [
      String(p._id),
      [...(ids.get(String(p._id)) || [])]
        .map((i) => byId.get(i))
        .filter(Boolean)
        .sort(byName),
    ])
  )
}
exports.projectMembers = async (projectId) => {
  const p = await Project.findById(projectId).select('owner members').lean()
  return p ? teamsOf([p]).then((m) => m.get(String(p._id))) : []
}
const myProjects = async (user) => {
  const assigned = await Task.distinct('project', { assignee: user._id })
  return Project.find({ $or: [{ owner: user._id }, { members: user._id }, { _id: { $in: assigned } }] })
    .select('name owner members')
    .sort('name')
    .lean()
}
// people I already have a 1:1 chat with. This is how an admin and a member find each other: the admin starts it, the member can answer.
const dmPartners = async (user) => {
  const keys = await Message.distinct('channel', { channel: new RegExp(`^(${user.id}_[a-f0-9]{24}|[a-f0-9]{24}_${user.id})$`, 'i') })
  return keys.map((k) => k.split('_').find((x) => x !== String(user.id)))
}
// the project teams I am in, plus the people I can message privately (teammates, and admins who wrote to me)
exports.channelsFor = async (user) => {
  const muted = new Set((await ChatRead.find({ user: user._id, muted: true }).select('channel').lean()).map((r) => r.channel))
  const projects = []
  const people = new Map()
  if (!isAdmin(user)) {
    const mine = await myProjects(user)
    const teams = await teamsOf(mine)
    for (const p of mine) {
      const members = teams.get(String(p._id))
      if (!members.some((m) => m.id === user.id)) continue
      projects.push({ id: `project:${p._id}`, name: p.name, muted: muted.has(`project:${p._id}`), members: members.map((m) => ({ id: m.id, name: m.name })) })
      members.filter((m) => m.id !== user.id).forEach((m) => people.set(m.id, { id: m.id, name: m.name, email: m.email, title: m.title }))
    }
  }
  const others = await User.find({ _id: { $in: await dmPartners(user) }, role: isAdmin(user) ? { $ne: 'admin' } : 'admin' }).select('name email title role')
  others.forEach((o) => people.set(o.id, { id: o.id, name: o.name, email: o.email, title: o.role === 'admin' ? 'Admin' : o.title }))
  return { projects, people: [...people.values()].map((p) => ({ ...p, muted: muted.has(exports.dmKey(user.id, p.id)) })) }
}
const assertTeammate = async (user, otherId) => {
  const { people } = await exports.channelsFor(user)
  if (!people.some((p) => p.id === String(otherId))) throw httpError(403, 'You can only message people you share a project with')
}
const HEX = /^[a-f\d]{24}$/i
// admins: read any chat; write in project groups and in 1:1 chats they are part of
const resolveForAdmin = async (admin, { channel, to }, mode) => {
  if (to) {
    if (!HEX.test(to) || !(await User.exists({ _id: to, role: { $ne: 'admin' } }))) throw httpError(404, 'User not found')
    return exports.dmKey(admin.id, to)
  }
  const pm = PROJECT.exec(channel || '')
  if (pm) {
    if (!(await Project.exists({ _id: pm[1] }))) throw httpError(404, 'Project not found')
    return `project:${pm[1]}`
  }
  if (DM.test(channel || '')) {
    if (mode === 'write' && !channel.split('_').includes(admin.id))
      throw httpError(403, "Admins can read other people's private chats but only write in their own")
    return exports.dmKey(...channel.toLowerCase().split('_')) // one chat per pair, whichever order the ids arrive in
  }
  throw httpError(400, 'Unknown chat')
}
exports.resolveChannel = async (user, { channel, to }, mode = 'write') => {
  if (isAdmin(user)) return resolveForAdmin(user, { channel, to }, mode)
  if (to) {
    await assertTeammate(user, to)
    return exports.dmKey(user.id, to)
  }
  const pm = PROJECT.exec(channel || '')
  if (pm) {
    if ((await exports.projectMembers(pm[1])).some((m) => m.id === user.id)) return `project:${pm[1]}`
    throw httpError(403, 'You are not in this project team')
  }
  if (DM.test(channel || '') && channel.split('_').includes(String(user.id))) {
    await assertTeammate(
      user,
      channel.split('_').find((id) => id !== String(user.id))
    )
    return exports.dmKey(...channel.split('_')) // one chat per pair, whichever order the ids arrive in
  }
  throw httpError(403, 'No access to this channel')
}
// Tell the other person in a DM. One unread "sent you a message" per sender is enough (more would just be noise);
// it clears when they open that conversation. A notification failure must never stop the message itself.
async function notifyDm(user, channel) {
  try {
    const other = channel.split('_').find((id) => id !== String(user.id))
    if (!other) return
    if (await ChatRead.exists({ user: other, channel, muted: true })) return // muted
    const toAdmin = !!(await User.exists({ _id: other, role: 'admin' }))
    const link = `${toAdmin ? '/admin' : ''}/chat?with=${user.id}`
    if (await Notification.exists({ user: other, link, read: false })) return
    await notify([other], `${user.name} sent you a message`, link, user.id, { type: 'chat', title: 'New Message' })
  } catch (e) {
    console.error('DM notification failed:', e.message)
  }
}
// Same idea for a project chat: one unread "new messages" notification per person until they open it.
async function notifyProject(user, channel) {
  try {
    const projectId = channel.slice('project:'.length)
    const quiet = new Set((await ChatRead.find({ channel, muted: true }).select('user').lean()).map((r) => String(r.user)))
    const others = (await exports.projectMembers(projectId)).map((m) => m.id).filter((id) => id !== user.id && !quiet.has(id))
    const link = `/chat?room=${channel}`
    const already = new Set(
      (
        await Notification.find({ user: { $in: others }, link, read: false })
          .select('user')
          .lean()
      ).map((n) => String(n.user))
    )
    const todo = others.filter((id) => !already.has(id))
    if (!todo.length) return
    const p = await Project.findById(projectId).select('name').lean()
    await notify(todo, `New messages in "${p?.name || 'your project'}" chat`, link, user.id, { type: 'chat', title: 'New Message' })
  } catch (e) {
    console.error('Project chat notification failed:', e.message)
  }
}
exports.shapeReactions = (m) => (m.reactions || []).filter((r) => r.users.length).map((r) => ({ emoji: r.emoji, users: r.users.map(String) }))
// what the browser may see of an attachment (never the storage id)
exports.publicAttachment = (m) =>
  m.deletedForAll || !m.attachment?.url
    ? undefined
    : { url: m.attachment.url, name: m.attachment.name, kind: m.attachment.kind, size: m.attachment.size, duration: m.attachment.duration }
// ticks are for the sender only: who got it and who opened it
exports.statusFor = (m, viewerId) =>
  String(m.sender?._id || m.sender) === String(viewerId) ? { deliveredTo: (m.deliveredTo || []).map(String), seenBy: (m.seenBy || []).map(String) } : {}
// the quote shown above a reply: who wrote it and a short piece of it (never from another chat)
exports.shapeReply = (m) => (m.replyTo?.mid ? { id: String(m.replyTo.mid), name: m.replyTo.name || 'Deleted user', text: m.replyTo.text || '' } : undefined)
const replySnapshot = async (channel, replyToId) => {
  if (!replyToId || !HEX.test(String(replyToId))) return undefined
  const o = await Message.findOne({ _id: replyToId, channel }).populate('sender', 'name').lean()
  if (!o) return undefined
  const label = o.deletedForAll
    ? 'This message was deleted'
    : o.text || (o.attachment?.kind === 'image' ? 'Photo' : o.attachment?.kind === 'audio' ? 'Voice message' : o.attachment?.name || '')
  return { mid: o._id, name: o.sender?.name || 'Deleted user', text: String(label).slice(0, 140) }
}
// "@Priya Sharma" in a project chat tells Priya. Only real members of that project can be tagged; a failure here never stops the message.
async function notifyMentions(user, channel, text) {
  try {
    if (!channel.startsWith('project:') || !text.includes('@')) return
    const projectId = channel.slice('project:'.length)
    const lower = text.toLowerCase()
    const tagged = (await exports.projectMembers(projectId)).filter((m) => m.id !== user.id && lower.includes(`@${m.name.toLowerCase()}`)).map((m) => m.id)
    if (!tagged.length) return
    const p = await Project.findById(projectId).select('name').lean()
    await notify(tagged, `${user.name} mentioned you in "${p?.name || 'your project'}" chat`, `/chat?room=${channel}`, user.id, {
      type: 'chat',
      title: 'You were mentioned',
    })
  } catch (e) {
    console.error('Mention notification failed:', e.message)
  }
}
exports.saveMessage = async (user, channel, text, attachment, replyToId) => {
  if (!allow(`msg:${user.id}`, 60, 60000)) throw httpError(429, 'You are sending messages too fast. Please wait a moment.')
  const replyTo = await replySnapshot(channel, replyToId)
  const m = await Message.create({ channel, sender: user._id, text, ...(attachment ? { attachment } : {}), ...(replyTo ? { replyTo } : {}) })
  await (channel.startsWith('project:') ? notifyProject(user, channel) : notifyDm(user, channel))
  await notifyMentions(user, channel, text || '')
  return {
    id: m.id,
    channel,
    text,
    attachment: exports.publicAttachment(m),
    createdAt: m.createdAt,
    reactions: [],
    replyTo: exports.shapeReply(m),
    sender: { id: user.id, name: user.name },
  }
}
// who should hear about an event in this channel
const audience = async (channel) => {
  const pm = PROJECT.exec(channel)
  return pm ? (await exports.projectMembers(pm[1])).map((m) => m.id) : channel.split('_')
}
// admins sit in the "admins" room: they hear every chat event, once (except(...) skips the ones who are already in the chat)
const toAdmins = (io, ids, event, payload) =>
  io
    .to('admins')
    .except(ids.map((id) => `user:${id}`))
    .emit(event, payload)
exports.emitToChannel = async (io, channel, event, payload) => {
  if (!io) return
  try {
    const ids = await audience(channel)
    ids.forEach((id) => io.to(`user:${id}`).emit(event, payload))
    toAdmins(io, ids, event, payload)
  } catch (e) {
    console.error('chat emit failed:', e.message)
  }
}
// Send it to the team. Anyone who is online right now has "got" it: that is the grey double tick for the sender.
exports.deliver = async (io, msg) => {
  const ids = await audience(msg.channel)
  const online = ids.filter((id) => id !== msg.sender.id && exports.online.has(id))
  msg.deliveredTo = online
  msg.seenBy = []
  if (online.length) await Message.updateOne({ _id: msg.id }, { $addToSet: { deliveredTo: { $each: online } } })
  if (!io) return
  const { deliveredTo: _delivered, seenBy: _seen, ...pub } = msg
  ids.forEach((id) => io.to(`user:${id}`).emit('message', id === msg.sender.id ? msg : pub))
  toAdmins(io, ids, 'message', pub)
}
// tell each sender how their messages are doing: { updates: [{ id, channel, deliveredTo, seenBy }] }
const pushStatus = (io, rows, meId, seen) => {
  if (!io) return
  const bySender = new Map()
  for (const r of rows) {
    const d = new Set((r.deliveredTo || []).map(String)).add(String(meId))
    const s = new Set((r.seenBy || []).map(String))
    if (seen) s.add(String(meId))
    const k = String(r.sender)
    if (!bySender.has(k)) bySender.set(k, [])
    bySender.get(k).push({ id: r.id, channel: r.channel, deliveredTo: [...d], seenBy: [...s] })
  }
  bySender.forEach((updates, sender) => io.to(`user:${sender}`).emit('message:status', { updates }))
}
// the person opened the app: everything waiting for them counts as delivered
exports.deliverPending = async (io, user) => {
  const { projects, people } = await exports.channelsFor(user)
  const channels = [...projects.map((p) => p.id), ...people.map((p) => exports.dmKey(user.id, p.id))]
  const rows = await Message.find({ channel: { $in: channels }, sender: { $ne: user._id }, deliveredTo: { $ne: user._id }, deletedForAll: false })
    .sort('-createdAt')
    .limit(300)
    .select('channel sender deliveredTo seenBy')
  if (!rows.length) return
  await Message.updateMany({ _id: { $in: rows.map((r) => r._id) } }, { $addToSet: { deliveredTo: user._id } })
  pushStatus(io, rows, user.id, false)
}
// the person is looking at this chat: the messages in it from others are seen
exports.markSeen = async (user, channelRaw, io) => {
  const channel = await exports.resolveChannel(user, { channel: channelRaw }, 'read')
  if (isAdmin(user)) await ChatRead.updateOne({ user: user._id, channel }, { $set: { at: new Date() } }, { upsert: true }) // clears the admin's unread count
  // an admin reading a chat they are not part of is not a "seen" for the people in it
  if (isAdmin(user) && !channel.split('_').includes(user.id)) return { marked: 0 }
  const rows = await Message.find({ channel, sender: { $ne: user._id }, seenBy: { $ne: user._id }, deletedForAll: false })
    .limit(300)
    .select('channel sender deliveredTo seenBy')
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
  await exports.resolveChannel(user, { channel: m.channel }, 'read')
  if (scope === 'all') {
    if (String(m.sender) !== user.id) throw httpError(403, 'Only the sender can delete a message for everyone')
    const gone = m.attachment?.publicId ? { id: m.attachment.publicId, type: m.attachment.resourceType } : null
    m.deletedForAll = true
    m.text = ''
    m.reactions = []
    m.attachment = undefined
    await m.save()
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
  await exports.resolveChannel(user, { channel: m.channel }) // reacting is writing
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

// ---- mute (everyone) ----
exports.setMuted = async (user, channelRaw, muted) => {
  const channel = await exports.resolveChannel(user, { channel: channelRaw }, 'read')
  await ChatRead.updateOne({ user: user._id, channel }, { $set: { muted: !!muted }, $setOnInsert: { at: new Date(0) } }, { upsert: true })
  return { channel, muted: !!muted }
}

// ---- admin tools ----
const preview = (m) =>
  m.deletedForAll
    ? 'Message deleted'
    : m.attachment?.url
      ? `${m.attachment.kind === 'image' ? 'Photo' : m.attachment.kind === 'audio' ? 'Voice message' : m.attachment.name}${m.text ? `: ${m.text}` : ''}`
      : m.text
// every group and every 1:1 chat, newest first, with the admin's own unread count
exports.adminConversations = async (admin) => {
  const [projects, last, reads, users] = await Promise.all([
    Project.find().select('name owner members').lean(),
    Message.aggregate([
      { $match: { deletedForAll: false } },
      { $sort: { channel: 1, createdAt: -1 } },
      { $group: { _id: '$channel', last: { $first: '$$ROOT' } } },
    ]),
    ChatRead.find({ user: admin._id }).lean(),
    User.find().select('name email title role').lean(),
  ])
  const lastOf = new Map(last.map((x) => [x._id, x.last]))
  const readOf = new Map(reads.map((r) => [r.channel, r]))
  const name = new Map(users.map((u) => [String(u._id), u.name]))
  const teams = await teamsOf(projects)
  // unread per chat for ALL chats in one query (it used to be one query per chat, on every refresh of the admin sidebar)
  const epoch = new Date(0)
  const seenAt = reads.filter((r) => r.at)
  const since = seenAt.length ? { $switch: { branches: seenAt.map((r) => ({ case: { $eq: ['$channel', r.channel] }, then: r.at })), default: epoch } } : epoch
  const counts = new Map(
    (
      await Message.aggregate([
        { $match: { sender: { $ne: admin._id }, deletedForAll: false } },
        { $match: { $expr: { $gt: ['$createdAt', since] } } },
        { $group: { _id: '$channel', n: { $sum: 1 } } },
      ])
    ).map((x) => [x._id, x.n])
  )
  const unread = (channel) => counts.get(channel) || 0
  const shape = (channel, m) => ({
    channel,
    muted: !!readOf.get(channel)?.muted,
    last: m ? { text: preview(m), at: m.createdAt, sender: name.get(String(m.sender)) || 'Deleted user' } : null,
  })
  const groups = await Promise.all(
    projects.map(async (p) => {
      const channel = `project:${p._id}`
      const members = teams.get(String(p._id)) || []
      return {
        id: String(p._id),
        name: p.name,
        owner: String(p.owner),
        explicit: (p.members || []).map(String),
        members: members.map((u) => ({ id: u.id, name: u.name })),
        ...shape(channel, lastOf.get(channel)),
        unread: await unread(channel),
      }
    })
  )
  const direct = await Promise.all(
    last
      .filter((x) => DM.test(x._id))
      .map(async (x) => {
        const ids = x._id.split('_')
        const mine = ids.includes(admin.id)
        const people = ids.map((id) => ({ id, name: name.get(id) || 'Deleted user' }))
        const other = people.find((p) => p.id !== admin.id)
        return {
          ...shape(x._id, x.last),
          people,
          mine,
          title: mine ? other.name : people.map((p) => p.name).join(' & '),
          with: mine ? other.id : null,
          unread: await unread(x._id),
        }
      })
  )
  const byRecent = (a, b) => new Date(b.last?.at || 0) - new Date(a.last?.at || 0)
  return {
    groups: groups.sort(byRecent),
    direct: direct.sort(byRecent),
    users: users.filter((u) => u.role !== 'admin').map((u) => ({ id: String(u._id), name: u.name, email: u.email, title: u.title })),
  }
}
// shared photos, voice notes and documents, in one chat or across all of them
exports.adminFiles = async ({ channel, kind }) => {
  const q = { 'attachment.url': { $exists: true, $ne: null }, deletedForAll: false }
  if (channel) q.channel = channel
  if (['image', 'file', 'audio'].includes(kind)) q['attachment.kind'] = kind
  const rows = await Message.find(q).sort('-createdAt').limit(200).populate('sender', 'name')
  return rows.map((m) => ({ id: m.id, channel: m.channel, ...exports.publicAttachment(m), sender: m.sender?.name || 'Deleted user', createdAt: m.createdAt }))
}
exports.adminSearch = async (q) => {
  const text = String(q || '')
    .trim()
    .slice(0, 60)
  if (text.length < 2) return []
  const re = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
  const rows = await Message.find({ text: re, deletedForAll: false }).sort('-createdAt').limit(30).populate('sender', 'name')
  return rows.map((m) => ({ id: m.id, channel: m.channel, text: m.text.slice(0, 140), sender: m.sender?.name || 'Deleted user', createdAt: m.createdAt }))
}
// "delete group" = wipe the group's chat (messages and their files). The project itself stays; it is deleted on the Projects page.
exports.adminClearGroup = async (projectId, io) => {
  if (!HEX.test(projectId) || !(await Project.exists({ _id: projectId }))) throw httpError(404, 'Project not found')
  const channel = `project:${projectId}`
  const files = await Message.find({ channel, 'attachment.publicId': { $exists: true } })
    .select('attachment')
    .lean()
  const { deletedCount } = await Message.deleteMany({ channel })
  await ChatRead.deleteMany({ channel, muted: { $ne: true } })
  await Promise.all(files.map((m) => cloud.remove(m.attachment.publicId, m.attachment.resourceType)))
  await exports.emitToChannel(io, channel, 'chat:cleared', { channel })
  return { channel, deleted: deletedCount }
}

// ---- chat list: last message + unread count per chat (one round trip for the whole left column) ----
exports.summaryFor = async (user) => {
  const { projects, people } = await exports.channelsFor(user)
  const channels = [...projects.map((p) => p.id), ...people.map((p) => exports.dmKey(user.id, p.id))]
  if (!channels.length) return {}
  const base = { channel: { $in: channels }, deletedFor: { $ne: user._id } }
  const [last, unread] = await Promise.all([
    Message.aggregate([{ $match: base }, { $sort: { createdAt: -1 } }, { $group: { _id: '$channel', m: { $first: '$$ROOT' } } }]),
    Message.aggregate([
      { $match: { ...base, sender: { $ne: user._id }, seenBy: { $ne: user._id }, deletedForAll: false } },
      { $group: { _id: '$channel', n: { $sum: 1 } } },
    ]),
  ])
  const names = new Map(
    (
      await User.find({ _id: { $in: last.map((x) => x.m.sender) } })
        .select('name')
        .lean()
    ).map((u) => [String(u._id), u.name])
  )
  const out = Object.fromEntries(channels.map((c) => [c, { last: null, unread: 0 }]))
  last.forEach((x) => {
    out[x._id].last = {
      text: preview(x.m),
      at: x.m.createdAt,
      mine: String(x.m.sender) === String(user._id),
      sender: names.get(String(x.m.sender)) || 'Deleted user',
    }
  })
  unread.forEach((x) => {
    out[x._id].unread = x.n
  })
  return out
}
// photos and documents shared in one chat (voice notes are left out), newest first: the "Shared Files" box
exports.sharedFiles = async (user, channelRaw) => {
  const channel = await exports.resolveChannel(user, { channel: channelRaw }, 'read')
  const rows = await Message.find({ channel, 'attachment.kind': { $in: ['image', 'file'] }, deletedForAll: false, deletedFor: { $ne: user._id } })
    .sort('-createdAt')
    .limit(50)
    .populate('sender', 'name')
  return rows.map((m) => ({ id: m.id, ...exports.publicAttachment(m), sender: m.sender?.name || 'Deleted user', createdAt: m.createdAt }))
}
// "Priya is typing...": tell the others in this chat. Nothing is stored; a client that stops asking simply stops showing it.
exports.typing = async (io, user, channelRaw, on) => {
  if (!io || !allow(`typing:${user.id}`, 40, 10000)) return
  const channel = await exports.resolveChannel(user, { channel: channelRaw }, 'write')
  ;(await audience(channel))
    .filter((id) => id !== user.id)
    .forEach((id) => io.to(`user:${id}`).emit('typing', { channel, user: { id: user.id, name: user.name }, on: !!on }))
}
