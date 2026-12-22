const AuditLog = require('../models/AuditLog')
const Project = require('../models/Project')
const User = require('../models/User')
const { getIo } = require('../services/notify')

// ---- nothing secret is ever written to the log ----
// Passwords, login tokens (JWT), "Bearer ..." headers, API keys, admin codes and any long random-looking string are replaced
// by [hidden] BEFORE a row is saved. Every text that reaches the log passes through clip(), so there is one place to get this right.
const SECRET_WORDS = 'pass(?:word|wd)?|pwd|secret|token|jwt|api[_-]?key|authorization|cookie|session|otp|admin[_-]?code|secret[_-]?code|verification[_-]?code'
const redact = (s) =>
  String(s ?? '')
    .replace(/eyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]{5,}/g, '[hidden]') // a JWT
    .replace(/\bBearer\s+[\w.~+/=-]{8,}/gi, 'Bearer [hidden]')
    .replace(new RegExp(`\\b(${SECRET_WORDS})\\b(\\s*[:=]\\s*)("[^"]*"|'[^']*'|\\S+)`, 'gi'), '$1$2[hidden]') // password=abc, "token": "abc"
    .replace(/\b[A-Za-z0-9+/_-]{40,}={0,2}/g, '[hidden]') // keys and hashes
const clip = (s, n = 300) =>
  redact(
    String(s ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
  ).slice(0, n)

// The name of a failed login is the e-mail that was typed. People sometimes type the password in that box, so anything that is not an e-mail is not kept.
const safeEmail = (s) => {
  const v = String(s ?? '')
    .trim()
    .toLowerCase()
  return /^[^\s@]{1,64}@[^\s@]{1,255}$/.test(v) ? clip(v, 120) : '[not an e-mail]'
}

// "::1" and "::ffff:1.2.3.4" are just IPv6 spellings: show them as normal addresses.
// On your own computer (localhost / home network) the browser and the server are the same machine, so the server only sees "::1" or 192.168.x.x.
// For those, the PUBLIC address of this internet connection is looked up once (and refreshed every hour), so the log shows a real-looking IP
// like it does online. On a real server (Render) the address is already the visitor's real one and this lookup is never used.
const isLocalIp = (v) => v === '::1' || v === '127.0.0.1' || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|f[cd][0-9a-f]{2}:|fe80:)/i.test(v)
let publicIp = ''
const lookupPublicIp = async () => {
  try {
    const r = await fetch('https://api.ipify.org', { signal: AbortSignal.timeout(4000) })
    const t = (await r.text()).trim()
    if (/^[\d.]{7,15}$/.test(t)) publicIp = t
  } catch {
    /* offline: the log simply shows 127.0.0.1 */
  }
}
if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  lookupPublicIp()
  setInterval(lookupPublicIp, 3600000).unref()
}
const cleanIp = (ip) => {
  const v = String(ip ?? '')
    .trim()
    .replace(/^::ffff:/i, '')
  if (v === '::1') return publicIp || '127.0.0.1'
  return isLocalIp(v) && publicIp ? publicIp : v
}

// ---- old value -> new value ----
// Only these fields are compared, and only the ones the request really sent. The body is never stored as a whole.
const TRACKED = { Task: ['title', 'status', 'priority', 'assignee', 'dueDate'], Project: ['name', 'status', 'dueDate'], User: ['role'] }
const show = (v) => {
  if (v === null || v === undefined || v === '') return '—'
  if (v instanceof Date || /^\d{4}-\d{2}-\d{2}T/.test(String(v))) {
    const d = new Date(v)
    return Number.isNaN(+d) ? clip(v, 120) : d.toISOString().slice(0, 10)
  }
  return clip(v?._id || v, 120)
}
async function nameOf(field, v) {
  if (field !== 'assignee' || !/^[a-f\d]{24}$/i.test(String(v?._id || v || ''))) return show(v)
  try {
    return (
      (
        await User.findById(v._id || v)
          .select('name')
          .lean()
      )?.name || show(v)
    )
  } catch {
    return show(v)
  }
}
async function diffOf(model, before, body = {}) {
  const out = []
  for (const f of TRACKED[model?.modelName] || []) {
    if (!before || !(f in body)) continue
    const a = show(before[f]),
      b = show(body[f])
    if (a !== b) out.push({ field: f, from: await nameOf(f, before[f]), to: await nameOf(f, body[f]) })
  }
  return out.slice(0, 8)
}

// Real time: tell the people who may read this row that something new was saved: admins, the person who did it and the owner of the project.
// The message carries NO data. The page then asks the normal /audit API, which applies the permission rules, so a ping can never leak a row.
async function ping(row) {
  try {
    const io = getIo()
    if (!io) return
    const rooms = ['admins']
    if (row.user) rooms.push(`user:${row.user}`)
    if (row.project) {
      const p = await Project.findById(row.project).select('owner').lean()
      if (p?.owner) rooms.push(`user:${p.owner}`)
    }
    io.to(rooms).emit('audit:new', { at: row.at })
  } catch {
    /* a missed ping is covered by the page's 30-second refresh */
  }
}

// Writing the log must never break the thing the person was doing, so errors are only printed.
async function log(req, { action, module, details = '', user = req.user, name, project = null, projectName = '', changes = [], ms = null }) {
  try {
    const row = await AuditLog.create({
      user: user?._id || null,
      userName: clip(name ?? user?.name, 120),
      role: user?.role || null,
      action: clip(action, 80),
      module: clip(module, 40),
      details: clip(details),
      ip: cleanIp(req.auditIp || req.ip),
      ms,
      project: project || null,
      projectName: clip(projectName, 120),
      changes: changes.map((c) => ({ field: clip(c.field, 40), from: clip(c.from, 120), to: clip(c.to, 120) })),
    })
    ping(row)
  } catch (e) {
    console.error('audit log failed:', e.message)
  }
}

// Which project a row belongs to (so a manager can see it), found from the thing that was touched.
async function projectOf(model, before, made, name) {
  const kind = model?.modelName
  if (!model && made?.project) return { project: made.project._id || made.project.id || null, projectName: made.project.name || '' } // a project was just created
  if (kind === 'Project') return { project: before?._id || made?.project?._id || made?.project?.id || null, projectName: name || made?.project?.name || '' }
  const id = before?.project || made?.task?.project?._id || made?.task?.project || null
  if (!id) return { project: null, projectName: '' }
  try {
    return { project: id, projectName: (await Project.findById(id).select('name').lean())?.name || '' }
  } catch {
    return { project: id, projectName: '' }
  }
}

// Route middleware: after the request has SUCCEEDED, write one row. `model`/`field` look up the name of the thing
// being changed before it is gone (a deleted project has no name afterwards). `detail(req, name)` builds the text.
// For tasks, projects and users the row also keeps what changed: field, old value, new value.
const audited =
  (action, module, { model, field = 'name', detail, skip } = {}) =>
  async (req, res, next) => {
    const t0 = Date.now()
    req.auditIp = req.ip // read now: after the reply is sent the connection may be gone
    let name = '',
      before = null
    if (model && /^[a-f\d]{24}$/i.test(String(req.params.id || ''))) {
      try {
        const pick = [...new Set([field, 'project', ...(skip ? ['status'] : []), ...(TRACKED[model.modelName] || [])])].join(' ')
        before = await model.findById(req.params.id).select(pick).lean()
        name = before?.[field] || ''
      } catch {
        /* the name is only a nicety */
      }
    }
    const send = res.json.bind(res)
    res.json = (b) => {
      res.locals.made = b
      return send(b)
    } // a created task or project is only known from the answer
    res.on('finish', () => {
      const took = Date.now() - t0
      if (res.statusCode >= 400 || !req.user || skip?.(req, before)) return
      ;(async () => {
        let extra = {}
        try {
          extra = { ...(await projectOf(model, before, res.locals.made, name)), changes: await diffOf(model, before, req.body) }
        } catch {
          /* the row is still written without the extras */
        }
        await log(req, { action, module, details: detail ? detail(req, name) : name, ms: took, ...extra })
      })()
    })
    next()
  }

module.exports = { cleanIp, log, audited, clip, redact, safeEmail, diffOf, projectOf }
