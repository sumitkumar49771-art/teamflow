const Project = require('../models/Project')
const Task = require('../models/Task')
const RiskSnapshot = require('../models/RiskSnapshot')
const { assess } = require('./risk')

const DAY = 864e5
const dayOf = (at) => Math.floor(at / DAY) * DAY

// Writes (or refreshes) today's row for each project
async function record(projects, byProject, now = Date.now()) {
  if (!projects.length) return
  await RiskSnapshot.bulkWrite(projects.map((p) => {
    const { score, progress } = assess(p, byProject[p._id] || [], { now })
    return { updateOne: { filter: { project: p._id, day: new Date(dayOf(now)) }, update: { $set: { score, progress } }, upsert: true } }
  }), { ordered: false })
}

async function recordAll(now = Date.now()) {
  const projects = await Project.find().lean()
  const byProject = {}
  for (const t of await Task.find({ project: { $ne: null } }).select('-description -attachments').lean()) (byProject[t.project] ||= []).push(t)
  await record(projects, byProject, now)
}

async function load(ids, since) {
  const map = new Map()
  for (const r of await RiskSnapshot.find({ project: { $in: ids }, day: { $gte: new Date(dayOf(since) - 6 * DAY) } }).sort('day').lean()) {
    const k = String(r.project)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(r)
  }
  return map
}

// The row for that day, or the closest one up to 6 days before it (the server may have been asleep)
const on = (rows = [], at) => rows.findLast((r) => +r.day <= dayOf(at) && +r.day >= dayOf(at) - 6 * DAY) || null

module.exports = { record, recordAll, load, on }
