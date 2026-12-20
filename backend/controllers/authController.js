const crypto = require('crypto')
const User = require('../models/User')
const LoginLog = require('../models/LoginLog')
const { log: audit, safeEmail } = require('../utils/audit')
const { asyncHandler, httpError, signToken, setSession, clearSession, CSRF_HEADER, CSRF_VALUE } = require('../utils/http')

// brute-force protection: 10 failed attempts / 15 min. Admin portal: per IP. Member login: per IP + email,
// so one person's wrong password does not lock out everyone else in the same office
const fails = new Map(), WINDOW = 15 * 60 * 1000, MAX = 10
setInterval(() => { const now = Date.now(); for (const [ip, f] of fails) if (now - f.t >= WINDOW) fails.delete(ip) }, WINDOW).unref() // old attempts do not pile up in memory
const locked = (ip) => { const f = fails.get(ip); return !!f && Date.now() - f.t < WINDOW && f.n >= MAX }
const fail = (ip) => { const f = fails.get(ip); const fresh = !f || Date.now() - f.t >= WINDOW; fails.set(ip, { n: fresh ? 1 : f.n + 1, t: fresh ? Date.now() : f.t }) }
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y) }
// "Chrome on Windows" style label from the browser's user-agent text
const deviceOf = (ua = '') => {
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const o = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iOS/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : ''
  return o ? `${b} on ${o}` : b
}
// a failed log write must never block someone from signing in
const record = async (req, user, kind = 'login') => {
  try {
    const ip = req.ip // the real client address (trust proxy is set in app.js)
    await LoginLog.create({ user: user._id, name: user.name, email: user.email, role: user.role, kind, ip, device: deviceOf(req.headers['user-agent']) })
    await audit(req, { user, action: kind === 'signup' ? 'Signed up' : 'Signed in', module: 'Security', details: deviceOf(req.headers['user-agent']) })
  } catch (e) { console.error('login log failed:', e.message) }
}
// nobody is signed in on a failed attempt, so the row carries the e-mail that was tried instead of a user
const failed = (req, email, how) => audit(req, { user: null, name: safeEmail(email), action: 'Failed login', module: 'Security', details: how })
const blocked = (req, email) => audit(req, { user: null, name: safeEmail(email), action: 'Login blocked', module: 'Security', details: 'Too many failed attempts' })
// the browser keeps the login in an httpOnly cookie. The token is also in the answer for scripts and tests; our website ignores it
const send = (res, user, status = 200) => { const token = signToken(user.id, user.tokenVersion); setSession(res, token); res.status(status).json({ token, user }) }

// ---- user portal (members only) ----
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body
  if (await User.exists({ email })) throw httpError(409, 'Email already registered')
  const user = await User.create({ name, email, password, role: 'member' })
  User.distinct('_id', { role: 'admin' }).then((ids) => require('../services/notify').notify(ids.map(String), `${user.name} joined TeamFlow`, '/team', user.id, { type: 'team', title: 'New Team Member' })).catch(() => {}) // never slows or breaks registering
  require('../services/automation').signup(user).catch(() => {}) // automations listening for sign-ups; never slows or breaks registering
  await record(req, user, 'signup'); send(res, user, 201)
})
exports.login = asyncHandler(async (req, res) => {
  const key = `${req.ip}|${String(req.body.email).toLowerCase()}`
  if (locked(key)) { await blocked(req, req.body.email); throw httpError(429, 'Too many failed attempts. Try again in 15 minutes.') }
  const user = await User.findOne({ email: req.body.email }).select('+password')
  if (!user || !(await user.matches(req.body.password))) { fail(key); await failed(req, req.body.email, 'Member login'); throw httpError(401, 'Wrong email or password') }
  fails.delete(key)
  if (user.role === 'admin') throw httpError(403, 'This is an admin account. Please use the Admin login.')
  await record(req, user); send(res, user)
})

// ---- admin portal (separate signup guarded by ADMIN_CODE) ----
exports.adminRegister = asyncHandler(async (req, res) => {
  if (!process.env.ADMIN_CODE) throw httpError(503, 'Admin signup is disabled. Set ADMIN_CODE in backend/.env and restart the server.')
  if (locked(req.ip)) throw httpError(429, 'Too many failed attempts. Try again in 15 minutes.')
  const { name, email, password, adminCode } = req.body
  if (!same(adminCode, process.env.ADMIN_CODE)) { fail(req.ip); await failed(req, email, 'Wrong admin code at admin sign-up'); throw httpError(403, 'Wrong admin code') }
  if (await User.exists({ email })) throw httpError(409, 'Email already registered')
  const user = await User.create({ name, email, password, role: 'admin', title: 'Admin' })
  await record(req, user, 'signup'); send(res, user, 201)
})
exports.adminLogin = asyncHandler(async (req, res) => {
  if (locked(req.ip)) { await blocked(req, req.body.email); throw httpError(429, 'Too many failed attempts. Try again in 15 minutes.') }
  const user = await User.findOne({ email: req.body.email }).select('+password')
  if (!user || !(await user.matches(req.body.password))) { fail(req.ip); await failed(req, req.body.email, 'Admin login'); throw httpError(401, 'Wrong email or password') }
  if (user.role !== 'admin') throw httpError(403, 'This is not an admin account. Please use the User login.')
  fails.delete(req.ip); await record(req, user); send(res, user)
})
exports.me = (req, res) => res.json({ user: req.user })
// older versions of the website kept the token in localStorage: this turns that token into the cookie once
exports.session = (req, res) => send(res, req.user)
exports.logout = (req, res) => {
  if (req.get(CSRF_HEADER) !== CSRF_VALUE) throw httpError(403, 'Request blocked: missing security header')
  clearSession(res); res.json({ message: 'Signed out' })
}
