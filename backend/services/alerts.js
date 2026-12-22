// Notifications that nobody triggers by clicking: a project turning High Risk, and a task deadline coming up.
// Called by the scheduler every few minutes. Each alert is sent once (the text is the memory), so it never repeats on every pass.
const Project = require('../models/Project')
const Task = require('../models/Task')
const Notification = require('../models/Notification')
const User = require('../models/User')
const { assess } = require('../utils/risk')
const { rise } = require('../utils/riskAdvice')
const snapshots = require('../utils/riskSnapshots')
const { detect } = require('../utils/suspicious')
const { escapeRegex } = require('../utils/http')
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
  for (const t of await Task.find({ project: { $in: projects.map((p) => p._id) } })
    .select('-description -attachments')
    .lean())
    (byProject[t.project] ||= []).push(t)
  const saved = await snapshots.load(
    projects.map((p) => p._id),
    now - 7 * DAY
  ) // the saved scores of about a week ago
  for (const p of projects) {
    const a = assess(p, byProject[p._id] || [], { now })
    if (a.score == null) continue
    if (a.level !== 'High') {
      // early warning: not High yet, but the saved score went up by 15 points or more in a week (utils/riskAdvice). Only the project manager (owner) and admins hear about it.
      const up = rise(a.score, a.level, snapshots.on(saved.get(String(p._id)), now - 7 * DAY))
      if (!up) continue
      const head = `Early warning: project "${p.name}" risk rose` // the numbers change between scans, so a repeat is recognised by this start
      const text = `${head} by ${up.by} points in a week (${Math.round(up.from)}% → ${Math.round(up.to)}%, now ${a.level}).${a.reasons[0] ? ` ${a.reasons[0]}` : ''}`
      const stable = new RegExp(`^${escapeRegex(head)}`)
      const heard = []
      for (const u of new Set([p.owner, ...admins].map(String)))
        if (!(await Notification.exists({ user: u, type: 'risk', text: stable, createdAt: { $gte: new Date(now - DAY) } }))) heard.push(u)
      if (heard.length) await notify(heard, text, `/projects/${p._id}`, null, { type: 'risk', title: 'Early Warning' })
      continue
    }
    const text = `Project "${p.name}" is at High Risk (${Math.round(a.score)}%).`
    const to = [p.owner, ...(p.members || []), ...admins].map(String)
    const fresh = []
    for (const u of new Set(to)) if (!(await already(u, 'risk', text, now - DAY))) fresh.push(u) // at most one alert per person per project per day
    if (fresh.length) await notify(fresh, text, `/projects/${p._id}`, null, { type: 'risk', title: 'Project Risk Alert' })
  }
}

// Suspicious activity (repeated failed logins from one address, mass deletions) is told to the admins as it happens, not only shown on the Audit Trail page.
// The same incident is announced once per 6 hours: it is recognised by the start of the text, because the counts grow between scans.
async function securityScan(now = Date.now()) {
  const admins = (await User.distinct('_id', { role: 'admin' })).map(String)
  if (!admins.length) return
  for (const s of await detect(new Date(now - 60 * 60e3))) {
    const head = `Security alert: ${s.key}`
    const stable = new RegExp(`^${escapeRegex(head)}`)
    const heard = []
    for (const u of admins)
      if (!(await Notification.exists({ user: u, type: 'system', text: stable, createdAt: { $gte: new Date(now - 6 * 36e5) } }))) heard.push(u)
    if (heard.length) await notify(heard, `${head}. ${s.text}.`, '/admin/audit', null, { type: 'system', title: 'Security Alert' })
  }
}

async function deadlineScan(now = Date.now()) {
  const today = startOf(now)
  const due = await Task.find({ status: { $ne: 'Done' }, assignee: { $ne: null }, dueDate: { $gte: new Date(today), $lt: new Date(today + 2 * DAY) } })
    .select('title assignee dueDate')
    .limit(200)
    .lean()
  for (const t of due) {
    const when = startOf(t.dueDate) === today ? 'today' : 'tomorrow'
    const text = `Task "${t.title}" is due ${when} (${pretty(t.dueDate)}).`
    if (await already(t.assignee, 'project', text)) continue
    await notify([t.assignee], text, '/tasks', null, { type: 'project', title: 'Deadline Reminder' })
  }
}

module.exports = { riskScan, deadlineScan, securityScan }
