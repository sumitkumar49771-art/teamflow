// Audit Trail: who did what, and when. One controller for all roles; what a person may see is decided in scopeOf().
//   admin    -> the whole system
//   manager  -> a member who owns projects: their own actions and everything done in the projects they own
//   employee -> a member who owns none: only their own actions
const mongoose = require('mongoose')
const PDFDocument = require('pdfkit')
const AuditLog = require('../models/AuditLog')
const Project = require('../models/Project')
const User = require('../models/User')
const { log, clip } = require('../utils/audit')
const { cell } = require('../utils/csv')
const { escapeRegex, asyncHandler: h } = require('../utils/http')

const DAY = 864e5
const RANGES = [1, 7, 30, 90, 365]
const rangeDays = (v) => (RANGES.includes(Number(v)) ? Number(v) : 30)
const isId = (v) => /^[a-f\d]{24}$/i.test(String(v || ''))
const oid = (v) => new mongoose.Types.ObjectId(String(v))
// what counts as a "security event": failed and blocked logins, permission changes, password changes, removed accounts
const SECURITY = ['Failed login', 'Login blocked', 'Changed Role', 'Changed password', 'Removed User', 'Deleted own account', 'Exported audit logs']
const RESOURCE = { Tasks: 'Task', Projects: 'Project', Users: 'User', 'Company Brain': 'Document', Automation: 'Automation', Chat: 'Chat', Security: 'Security', Settings: 'Settings' }

async function scopeOf(u) {
  if (u.role === 'admin') return { match: {}, level: 'admin', label: 'Complete system audit' }
  const owned = await Project.distinct('_id', { owner: u._id })
  return owned.length
    ? { match: { $or: [{ user: u._id }, { project: { $in: owned } }] }, level: 'manager', label: 'Your team and the projects you own' }
    : { match: { user: u._id }, level: 'employee', label: 'Your own activities' }
}

// the filter used by the table, the chart and the exports. `scope` always comes first: a filter can only narrow what a person may see.
function filterOf(q, scope) {
  const and = [{ at: { $gte: new Date(Date.now() - rangeDays(q.days) * DAY) } }, scope.match]
  if (isId(q.user)) and.push({ user: oid(q.user) })
  if (isId(q.project)) and.push({ project: oid(q.project) })
  const action = String(q.action || '').slice(0, 80)
  if (action === '@security') and.push({ action: { $in: SECURITY } })
  else if (action) and.push({ action })
  const text = String(q.q || '').trim().slice(0, 80)
  if (text) { const rx = new RegExp(escapeRegex(text), 'i'); and.push({ $or: [{ userName: rx }, { action: rx }, { details: rx }, { module: rx }, { projectName: rx }] }) }
  return { $and: and }
}
const period = (scope, from, to) => ({ $and: [{ at: to ? { $gte: from, $lt: to } : { $gte: from } }, scope.match] })
const pct = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null)

// The IP address is shown to admins, and to people for their own actions only.
const present = (r, viewer) => ({
  id: String(r._id), at: r.at, user: r.userName || 'Unknown', userId: r.user ? String(r.user) : null, role: r.role,
  action: r.action, module: r.module, resource: RESOURCE[r.module] || r.module, details: r.details,
  project: r.project ? { id: String(r.project), name: r.projectName || 'Deleted project' } : null,
  changes: r.changes || [], security: SECURITY.includes(r.action),
  ip: viewer.role === 'admin' || String(r.user) === String(viewer._id) ? r.ip || null : null,
})

exports.list = h(async (req, res) => {
  const scope = await scopeOf(req.user)
  const f = filterOf(req.query, scope)
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100)
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1)
  const days = rangeDays(req.query.days), since = new Date(Date.now() - days * DAY), before = new Date(+since - days * DAY)
  const cur = period(scope, since), prev = period(scope, before, since)
  const withUser = (p) => ({ $and: [...p.$and, { user: { $ne: null } }] }), withProject = (p) => ({ $and: [...p.$and, { project: { $ne: null } }] })
  const sec = (p) => ({ $and: [...p.$and, { action: { $in: SECURITY } }] })
  const [total, rows, all, pAll, users, pUsers, projects, pProjects, security, pSecurity, avgRow, userIds, actions, projectList] = await Promise.all([
    AuditLog.countDocuments(f), AuditLog.find(f).sort({ at: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(cur), AuditLog.countDocuments(prev),
    AuditLog.distinct('user', withUser(cur)), AuditLog.distinct('user', withUser(prev)),
    AuditLog.distinct('project', withProject(cur)), AuditLog.distinct('project', withProject(prev)),
    AuditLog.countDocuments(sec(cur)), AuditLog.countDocuments(sec(prev)),
    AuditLog.aggregate([{ $match: { $and: [...cur.$and, { ms: { $ne: null } }] } }, { $group: { _id: null, avg: { $avg: '$ms' } } }]),
    AuditLog.distinct('user', withUser(cur)), AuditLog.distinct('action', cur),
    AuditLog.aggregate([{ $match: withProject(cur) }, { $group: { _id: '$project', name: { $last: '$projectName' } } }, { $sort: { name: 1 } }, { $limit: 200 }]),
  ])
  const people = await User.find({ _id: { $in: userIds } }).select('name').sort('name').lean()
  res.json({
    scope: { level: scope.level, label: scope.label }, days,
    rows: rows.map((r) => present(r, req.user)), total, page, pages: Math.max(1, Math.ceil(total / limit)), limit,
    // the cards describe the whole period; the table follows every filter
    stats: {
      total: { value: all, change: pct(all, pAll) }, activeUsers: { value: users.length, change: pct(users.length, pUsers.length) },
      projects: { value: projects.length, change: pct(projects.length, pProjects.length) }, security: { value: security, change: pct(security, pSecurity) },
      avgMs: avgRow[0]?.avg ?? null,
    },
    options: { users: people.map((u) => ({ id: String(u._id), name: u.name })), actions: actions.sort(), projects: projectList.map((p) => ({ id: String(p._id), name: p.name || 'Deleted project' })) },
  })
})

// the chart and "Top actions": they follow every filter, so they always describe what the table shows
exports.overview = h(async (req, res) => {
  const scope = await scopeOf(req.user), f = filterOf(req.query, scope), days = rangeDays(req.query.days)
  const hourly = days === 1, fmt = hourly ? '%Y-%m-%dT%H:00' : '%Y-%m-%d'
  const [byDay, top, total] = await Promise.all([
    AuditLog.aggregate([{ $match: f }, { $group: { _id: { $dateToString: { format: fmt, date: '$at' } }, n: { $sum: 1 } } }]),
    AuditLog.aggregate([{ $match: f }, { $group: { _id: '$action', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 5 }]),
    AuditLog.countDocuments(f),
  ])
  const got = new Map(byDay.map((x) => [x._id, x.n])), now = Date.now(), series = []
  if (hourly) for (let i = 23; i >= 0; i--) { const k = new Date(now - i * 36e5).toISOString().slice(0, 13) + ':00'; series.push({ date: k, actions: got.get(k) || 0 }) }
  else for (let i = days - 1; i >= 0; i--) { const k = new Date(now - i * DAY).toISOString().slice(0, 10); series.push({ date: k, actions: got.get(k) || 0 }) }
  res.json({ days, total, series, top: top.map((t) => ({ action: t._id, count: t.n, percent: total ? Math.round(t.n / total * 100) : 0 })) })
})

// Security events: login failures, permission changes and suspicious activity.
// Suspicious = repeated failed logins from one address, or one person deleting many things in a short time. Only admins see these two checks.
exports.security = h(async (req, res) => {
  const scope = await scopeOf(req.user), days = rangeDays(req.query.days), since = new Date(Date.now() - days * DAY)
  const cur = period(scope, since)
  const count = (action) => AuditLog.countDocuments({ $and: [...cur.$and, { action }] })
  const [failed, blocked, roles, passwords, recent] = await Promise.all([
    count('Failed login'), count('Login blocked'), count('Changed Role'), count('Changed password'),
    AuditLog.find({ $and: [...cur.$and, { action: { $in: SECURITY } }] }).sort({ at: -1 }).limit(10).lean(),
  ])
  let suspicious = []
  if (scope.level === 'admin') {
    const win = (ms) => ({ $floor: { $divide: [{ $toLong: '$at' }, ms] } })
    const [bursts, deletes] = await Promise.all([
      AuditLog.aggregate([{ $match: { action: 'Failed login', at: { $gte: since } } },
        { $group: { _id: { ip: '$ip', w: win(15 * 6e4) }, n: { $sum: 1 }, last: { $max: '$at' }, accounts: { $addToSet: '$userName' } } },
        { $match: { n: { $gte: 5 } } }, { $sort: { last: -1 } }, { $limit: 10 }]),
      AuditLog.aggregate([{ $match: { action: /^(Deleted|Removed|Cleared)/, at: { $gte: since }, user: { $ne: null } } },
        { $group: { _id: { user: '$user', w: win(10 * 6e4) }, n: { $sum: 1 }, last: { $max: '$at' }, name: { $first: '$userName' } } },
        { $match: { n: { $gte: 10 } } }, { $sort: { last: -1 } }, { $limit: 10 }]),
    ])
    suspicious = [
      ...bursts.map((b) => ({ type: 'Repeated failed logins', at: b.last, text: `${b.n} failed logins from ${b._id.ip || 'an unknown address'} within 15 minutes (${b.accounts.length} account${b.accounts.length === 1 ? '' : 's'} tried)` })),
      ...deletes.map((d) => ({ type: 'Many deletions', at: d.last, text: `${d.name || 'A user'} deleted ${d.n} items within 10 minutes` })),
    ].sort((a, b) => +new Date(b.at) - +new Date(a.at))
  }
  res.json({ days, level: scope.level, failedLogins: failed, blocked, permissionChanges: roles, passwordChanges: passwords, suspicious, recent: recent.map((r) => present(r, req.user)) })
})

const ascii = (s) => String(s ?? '').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?') // the built-in PDF font has no other letters
const changeText = (r) => (r.changes || []).map((c) => `${c.field}: ${c.from} -> ${c.to}`).join('; ')
function pdf(res, rows, meta) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30, bufferPages: true, info: { Title: 'TeamFlow audit trail' } })
  doc.pipe(res)
  const cols = [['Time (UTC)', 92], ['User', 92], ['Action', 96], ['Project', 88], ['Details', 300], ['IP', 74]]
  const left = 30, bottom = doc.page.height - 46
  const head = () => {
    let x = left; const y = doc.y
    doc.rect(left, y - 2, cols.reduce((s, c) => s + c[1], 0), 16).fill('#eef2ff'); doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(8)
    for (const [t, w] of cols) { doc.text(t, x + 3, y + 2, { width: w - 6, lineBreak: false }); x += w }
    doc.y = y + 18; doc.font('Helvetica').fontSize(7.5)
  }
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#1e1b4b').text('TeamFlow - Audit Trail')
  doc.font('Helvetica').fontSize(9).fillColor('#475569').text(ascii(`${meta.scope} | last ${meta.days} day(s) | ${rows.length} record(s)${meta.capped ? ' (first 5,000 shown)' : ''} | created ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC by ${meta.by}`))
  doc.moveDown(0.6); head()
  rows.forEach((r, i) => {
    if (doc.y > bottom) { doc.addPage(); head() }
    const y = doc.y, cells = [new Date(r.at).toISOString().replace('T', ' ').slice(0, 19), `${r.userName || 'Unknown'}${r.role ? ` (${r.role})` : ''}`, r.action, r.projectName || '-', [r.details, changeText(r)].filter(Boolean).join(' | '), r.ip || '-']
    if (i % 2) doc.rect(left, y - 1, cols.reduce((s, c) => s + c[1], 0), 13).fill('#f8fafc')
    doc.fillColor('#0f172a'); let x = left
    cols.forEach(([, w], k) => { doc.text(ascii(cells[k]), x + 3, y + 1, { width: w - 6, height: 10, ellipsis: true, lineBreak: false }); x += w })
    doc.y = y + 13
  })
  const n = doc.bufferedPageRange().count
  for (let i = 0; i < n; i++) { doc.switchToPage(i); doc.fillColor('#94a3b8').fontSize(7).text(`Page ${i + 1} of ${n}  |  Read-only record: audit rows cannot be edited or deleted. Passwords, tokens and secrets are never logged.`, left, doc.page.height - 28, { lineBreak: false }) }
  doc.end()
}

// Export is itself written to the audit trail: who took a copy of the records, and when.
exports.export = h(async (req, res) => {
  const scope = await scopeOf(req.user), days = rangeDays(req.query.days), fmt = req.query.format === 'pdf' ? 'pdf' : 'csv'
  const rows = await AuditLog.find(filterOf(req.query, scope)).sort({ at: -1 }).limit(5001).lean()
  const capped = rows.length > 5000; if (capped) rows.pop()
  for (const r of rows) if (!(req.user.role === 'admin' || String(r.user) === String(req.user._id))) r.ip = null
  await log(req, { action: 'Exported audit logs', module: 'Security', details: `${fmt.toUpperCase()}, ${rows.length} row(s), last ${days} day(s)` })
  const stamp = new Date().toISOString().slice(0, 10)
  if (fmt === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf'); res.setHeader('Content-Disposition', `attachment; filename="teamflow-audit-${stamp}.pdf"`)
    return pdf(res, rows, { scope: scope.label, days, capped, by: clip(req.user.name, 60) })
  }
  const head = ['Time (UTC)', 'User', 'Role', 'Action', 'Resource', 'Project', 'Details', 'Old -> New value', 'IP address']
  const body = rows.map((r) => [new Date(r.at).toISOString(), r.userName, r.role, r.action, RESOURCE[r.module] || r.module, r.projectName, r.details, changeText(r), r.ip].map(cell).join(','))
  res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Content-Disposition', `attachment; filename="teamflow-audit-${stamp}.csv"`)
  res.send('\ufeff' + [head.map(cell).join(','), ...body].join('\r\n'))
})

exports._test = { filterOf, scopeOf, SECURITY, pdf }
