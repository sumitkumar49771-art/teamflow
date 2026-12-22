const Project = require('../models/Project')
const Task = require('../models/Task')
const RiskSnapshot = require('../models/RiskSnapshot')
const { assess } = require('./risk')

const DAY = 864e5
const dayOf = (at) => Math.floor(at / DAY) * DAY

// What is saved for one project on one day: the real result of that moment, never recalculated later
const rowOf = (a) => ({
  score: a.score,
  progress: a.progress,
  level: a.level,
  success: a.success,
  delay: a.delay,
  open: a.stats.open,
  factors: Object.fromEntries(a.factors.map((f) => [f.key, f.value])),
})

// Writes (or refreshes) today's row for each project
async function record(projects, byProject, now = Date.now()) {
  if (!projects.length) return
  await RiskSnapshot.bulkWrite(
    projects.map((p) => ({
      updateOne: { filter: { project: p._id, day: new Date(dayOf(now)) }, update: { $set: rowOf(assess(p, byProject[p._id] || [], { now })) }, upsert: true },
    })),
    { ordered: false }
  )
}

// The saved rows of one project, oldest first. Nothing is filled in for days that were not saved.
const series = (project, days, now = Date.now()) =>
  RiskSnapshot.find({ project, day: { $gte: new Date(dayOf(now - days * DAY)) } })
    .sort('day')
    .lean()
// How many days of real records (with a score) this project has in the last 90 days: the base of the confidence level
const savedDays = (project, now = Date.now()) => RiskSnapshot.countDocuments({ project, score: { $ne: null }, day: { $gte: new Date(dayOf(now - 90 * DAY)) } })

async function recordAll(now = Date.now()) {
  const projects = await Project.find().lean()
  const byProject = {}
  for (const t of await Task.find({ project: { $ne: null } })
    .select('-description -attachments')
    .lean())
    (byProject[t.project] ||= []).push(t)
  await record(projects, byProject, now)
}

async function load(ids, since) {
  const map = new Map()
  for (const r of await RiskSnapshot.find({ project: { $in: ids }, day: { $gte: new Date(dayOf(since) - 6 * DAY) } })
    .sort('day')
    .lean()) {
    const k = String(r.project)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(r)
  }
  return map
}

// The row for that day, or the closest one up to 6 days before it (the server may have been asleep)
const on = (rows = [], at) => rows.findLast((r) => +r.day <= dayOf(at) && +r.day >= dayOf(at) - 6 * DAY) || null

module.exports = { record, recordAll, load, on, series, savedDays }
