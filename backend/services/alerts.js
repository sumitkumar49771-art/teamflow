// Notifications that nobody triggers by clicking: a project turning High Risk, and a task deadline coming up.
// Called by the scheduler every few minutes. Each alert is sent once (the text is the memory), so it never repeats on every pass.
const Project = require('../models/Project')
const Task = require('../models/Task')
const Notification = require('../models/Notification')
const User = require('../models/User')
const { assess } = require('../utils/risk')
const { notify } = require('./notify')

const DAY = 864e5
const startOf = (t) => new Date(t).setHours(0, 0, 0, 0)
const pretty = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const already = (user, type, text, since) => Notification.exists({ user, type, text, ...(since && { createdAt: { $gte: new Date(since) } }) })

async function riskScan(now = Date.now()) {
  const admins = (await User.distinct('_id', { role: 'admin' })).map(String)
  const projects = await Project.find({ status: { $nin: ['Completed', 'Archived'] } }).lean()
  if (!projects.length) return
  const byProject = {}
  for (const t of await Task.find({ project: { $in: projects.map((p) => p._id) } }).select('-description -attachments').lean()) (byProject[t.project] ||= []).push(t)
  for (const p of projects) {
    const a = assess(p, byProject[p._id] || [], { now })
    if (a.level !== 'High' || a.score == null) continue
    const text = `Project "${p.name}" is at High Risk (${Math.round(a.score)}%).`
    const to = [p.owner, ...(p.members || []), ...admins].map(String)
    const fresh = []
    for (const u of new Set(to)) if (!(await already(u, 'risk', text, now - DAY))) fresh.push(u) // at most one alert per person per project per day
    if (fresh.length) await notify(fresh, text, `/projects/${p._id}`, null, { type: 'risk', title: 'Project Risk Alert' })
  }
}

async function deadlineScan(now = Date.now()) {
  const today = startOf(now)
  const due = await Task.find({ status: { $ne: 'Done' }, assignee: { $ne: null }, dueDate: { $gte: new Date(today), $lt: new Date(today + 2 * DAY) } }).select('title assignee dueDate').limit(200).lean()
  for (const t of due) {
    const when = startOf(t.dueDate) === today ? 'today' : 'tomorrow'
    const text = `Task "${t.title}" is due ${when} (${pretty(t.dueDate)}).`
    if (await already(t.assignee, 'project', text)) continue
    await notify([t.assignee], text, '/tasks', null, { type: 'project', title: 'Deadline Reminder' })
  }
}

module.exports = { riskScan, deadlineScan }
