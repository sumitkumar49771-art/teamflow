const Notification = require('../models/Notification')
const User = require('../models/User')
let io = null
exports.setIo = (i) => {
  io = i
}
exports.getIo = () => io

exports.TYPES = ['task', 'team', 'risk', 'project', 'automation', 'chat', 'system']
exports.TITLES = {
  task: 'Task Update',
  team: 'Team Update',
  risk: 'Project Risk Alert',
  project: 'Project Update',
  automation: 'Automation Executed',
  chat: 'New Message',
  system: 'System Alert',
}

// Callers that do not say what kind of notification this is still get a sensible type (from where it links to and what it says)
const guess = (text, link = '') => {
  if (/^\/chat/.test(link)) return 'chat'
  if (/^Automation "/i.test(text) || /automation/i.test(text)) return 'automation'
  if (/risk/i.test(text)) return 'risk'
  if (/^\/tasks/.test(link)) return 'task'
  if (/^\/projects/.test(link)) return 'project'
  if (/^\/team/.test(link)) return 'team'
  return 'system'
}

// opts: { type, title, meta }. People who switched a type off in their preferences are skipped, so nothing is saved or pushed for them.
exports.notify = async (userIds, text, link, actorId, opts = {}) => {
  let ids = [...new Set(userIds.filter(Boolean).map(String))].filter((i) => i !== String(actorId))
  if (!ids.length) return
  const type = exports.TYPES.includes(opts.type) ? opts.type : guess(text, link)
  const title = opts.title || exports.TITLES[type]
  const people = await User.find({ _id: { $in: ids } })
    .select('notifPrefs')
    .lean()
  const off = new Set(people.filter((u) => u.notifPrefs && u.notifPrefs[type] === false).map((u) => String(u._id)))
  ids = ids.filter((i) => !off.has(i))
  if (!ids.length) return
  const docs = await Notification.insertMany(ids.map((user) => ({ user, text, title, type, link })))
  docs.forEach((d) => io && io.to(`user:${d.user}`).emit('notification', d))
}
