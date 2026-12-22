const fs = require('fs')
const path = require('path')
const mongoose = require('mongoose')
const User = require('../models/User')
const LoginLog = require('../models/LoginLog')
const AuditLog = require('../models/AuditLog')
const { asyncHandler: h } = require('../utils/http')
const { escapeRegex } = require('../utils/http')
const { roles, matrix } = require('../utils/permissions')
const metrics = require('../utils/metrics')
const ci = require('../services/ci')
const email = require('../services/email')
const chat = require('../services/chat')

const DAY = 864e5
const RANGES = { 1: 1, 7: 7, 30: 30, 90: 90, 365: 365 }
const rangeDays = (v) => RANGES[Number(v)] || 30

// the filter used by the list, the stats and the CSV
function filterOf(q) {
  const f = { at: { $gte: new Date(Date.now() - rangeDays(q.days) * DAY) } }
  if (q.module && /^[\w &-]{1,40}$/.test(q.module)) f.module = q.module
  const text = String(q.q || '')
    .trim()
    .slice(0, 80)
  if (text) {
    const rx = new RegExp(escapeRegex(text), 'i')
    f.$or = [{ userName: rx }, { action: rx }, { details: rx }, { module: rx }]
  }
  return f
}
const pct = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null)
const present = (r) => ({
  id: String(r._id),
  at: r.at,
  user: r.userName || 'Unknown',
  userId: r.user ? String(r.user) : null,
  role: r.role,
  action: r.action,
  module: r.module,
  details: r.details,
  ip: r.ip,
})

exports.audit = h(async (req, res) => {
  const f = filterOf(req.query)
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100)
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1)
  const days = rangeDays(req.query.days)
  const since = f.at.$gte,
    prevFrom = new Date(+since - days * DAY)
  const prev = (extra = {}) => ({ at: { $gte: prevFrom, $lt: since }, ...extra })
  const cur = (extra = {}) => ({ at: { $gte: since }, ...extra })
  const [total, rows, modules, security, users, failed, pTotal, pSecurity, pUsers, pFailed] = await Promise.all([
    AuditLog.countDocuments(f),
    AuditLog.find(f)
      .sort({ at: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AuditLog.distinct('module'),
    AuditLog.countDocuments(cur({ module: 'Security' })),
    AuditLog.distinct('user', cur({ user: { $ne: null } })),
    AuditLog.countDocuments(cur({ action: 'Failed login' })),
    AuditLog.countDocuments(prev()),
    AuditLog.countDocuments(prev({ module: 'Security' })),
    AuditLog.distinct('user', prev({ user: { $ne: null } })),
    AuditLog.countDocuments(prev({ action: 'Failed login' })),
  ])
  // the cards always describe the whole period; only the table follows the search box and module filter
  const all = await AuditLog.countDocuments(cur())
  res.json({
    rows: rows.map(present),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    modules: modules.sort(),
    stats: {
      total: { value: all, change: pct(all, pTotal) },
      security: { value: security, change: pct(security, pSecurity) },
      activeUsers: { value: users.length, change: pct(users.length, pUsers.length) },
      failedLogins: { value: failed, change: pct(failed, pFailed) },
    },
  })
})

const { cell } = require('../utils/csv')
exports.auditCsv = h(async (req, res) => {
  const rows = await AuditLog.find(filterOf(req.query)).sort({ at: -1 }).limit(5000).lean()
  const head = ['Time (UTC)', 'User', 'Role', 'Action', 'Module', 'Details', 'IP address']
  const body = rows.map((r) => [new Date(r.at).toISOString(), r.userName, r.role, r.action, r.module, r.details, r.ip].map(cell).join(','))
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="teamflow-audit-${new Date().toISOString().slice(0, 10)}.csv"`)
  res.send('\ufeff' + [head.map(cell).join(','), ...body].join('\r\n'))
})

// checks that read the server settings. Nothing secret is sent: only pass or fail and a hint
function checks() {
  const jwt = String(process.env.JWT_SECRET || ''),
    code = String(process.env.ADMIN_CODE || '')
  return [
    { id: 'jwt', label: 'Login secret is long and random', ok: jwt.length >= 32, hint: 'JWT_SECRET should be at least 32 characters.' },
    {
      id: 'admin',
      label: 'Admin sign-up is protected by a strong code',
      ok: code.length >= 12,
      hint: 'Set ADMIN_CODE to at least 12 characters, or the admin sign-up stays off.',
    },
    {
      id: 'https',
      label: 'Login cookie is HTTPS-only (production mode)',
      ok: process.env.NODE_ENV === 'production',
      hint: 'Set NODE_ENV=production on the server.',
    },
    { id: 'cors', label: 'Allowed website address is set', ok: !!process.env.CLIENT_URL, hint: 'Set CLIENT_URL to your website address.' },
    { id: 'db', label: 'Database is connected', ok: mongoose.connection.readyState === 1, hint: 'The server cannot reach MongoDB.' },
  ]
}

exports.security = h(async (req, res) => {
  const since = new Date(Date.now() - DAY)
  const [admins, members, signedIn, failed, lastSeen, roleChanges, events] = await Promise.all([
    User.countDocuments({ role: 'admin' }),
    User.countDocuments({ role: 'member' }),
    LoginLog.distinct('user', { createdAt: { $gte: since } }),
    AuditLog.countDocuments({ action: 'Failed login', at: { $gte: since } }),
    LoginLog.aggregate([{ $group: { _id: '$user', at: { $max: '$createdAt' } } }]),
    AuditLog.find({ action: 'Changed Role' }).sort({ at: -1 }).limit(10).lean(),
    AuditLog.find({ module: 'Security' }).sort({ at: -1 }).limit(100).lean(),
  ])
  const seen = new Map(lastSeen.map((x) => [String(x._id), x.at]))
  const users = (await User.find().select('name email role title').sort('name').lean()).map((u) => ({
    id: String(u._id),
    name: u.name,
    email: u.email,
    role: u.role,
    lastSignIn: seen.get(String(u._id)) || null,
  }))
  const list = checks(),
    bad = list.filter((c) => !c.ok)
  res.json({
    roles: roles.map((r) => ({ ...r, users: r.id === 'admin' ? admins : members })),
    matrix,
    status: { secure: !bad.length, issues: bad.length, checkedAt: new Date(), checks: list, signedIn24h: signedIn.length, failedLogins24h: failed },
    users,
    roleChanges: roleChanges.map(present),
    events: events.map(present),
  })
})

const dirFor = () => path.join(__dirname, '..', '..', 'dist', 'index.html')
exports.system = h(async (req, res) => {
  let dbMs = null,
    dbOk = mongoose.connection.readyState === 1
  if (dbOk) {
    const t = Date.now()
    try {
      await mongoose.connection.db.admin().ping()
      dbMs = Date.now() - t
    } catch {
      dbOk = false
    }
  }
  let version = null
  try {
    version = require('../../package.json').version
  } catch {
    /* a server started from backend/ alone has no root package.json */
  }
  const served = fs.existsSync(dirFor())
  const svc = (name, state, note) => ({ name, state, note }) // state: healthy | off | down
  res.json({
    uptimeSeconds: Math.round(process.uptime()),
    startedAt: new Date(metrics.startedAt),
    nodeVersion: process.version,
    env: process.env.NODE_ENV || 'development',
    version,
    commit: String(process.env.RENDER_GIT_COMMIT || '').slice(0, 7) || null,
    branch: process.env.RENDER_GIT_BRANCH || null,
    memoryMb: Math.round(process.memoryUsage().rss / 1048576),
    onlineUsers: chat.online.size,
    services: [
      svc('Frontend', served ? 'healthy' : 'off', served ? 'Served by this server' : 'Hosted separately'),
      svc('Backend', 'healthy', 'Answering requests'),
      svc('Database', dbOk ? 'healthy' : 'down', dbOk ? `Ping ${dbMs} ms` : 'Not reachable'),
      svc('AI services', process.env.GEMINI_API_KEY ? 'healthy' : 'off', process.env.GEMINI_API_KEY ? 'Gemini key set' : 'No key: built-in answers are used'),
      svc(
        'File uploads',
        process.env.CLOUDINARY_URL || process.env.CLOUDINARY_CLOUD_NAME ? 'healthy' : 'off',
        process.env.CLOUDINARY_URL || process.env.CLOUDINARY_CLOUD_NAME ? 'Cloudinary set' : 'Not configured'
      ),
      svc('Email', email.configured() ? 'healthy' : 'off', email.configured() ? 'Mail sending set' : 'Not configured'),
    ],
    metrics: metrics.snapshot(15),
    ci: await ci.latest(),
  })
})
