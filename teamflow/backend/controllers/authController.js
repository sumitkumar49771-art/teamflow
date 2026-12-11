const crypto = require('crypto')
const User = require('../models/User')
const { asyncHandler, httpError, signToken } = require('../utils/http')

// brute-force protection for the admin portal: 10 failed attempts / 15 min / IP
const fails = new Map(), WINDOW = 15 * 60 * 1000, MAX = 10
const locked = (ip) => { const f = fails.get(ip); return !!f && Date.now() - f.t < WINDOW && f.n >= MAX }
const fail = (ip) => { const f = fails.get(ip); const fresh = !f || Date.now() - f.t >= WINDOW; fails.set(ip, { n: fresh ? 1 : f.n + 1, t: fresh ? Date.now() : f.t }) }
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y) }
const send = (res, user, status = 200) => res.status(status).json({ token: signToken(user.id), user })

// ---- user portal (members only) ----
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body
  if (await User.exists({ email })) throw httpError(409, 'Email already registered')
  send(res, await User.create({ name, email, password, role: 'member' }), 201)
})
exports.login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+password')
  if (!user || !(await user.matches(req.body.password))) throw httpError(401, 'Wrong email or password')
  if (user.role === 'admin') throw httpError(403, 'This is an admin account. Please use the Admin login.')
  send(res, user)
})

// ---- admin portal (separate signup guarded by ADMIN_CODE) ----
exports.adminRegister = asyncHandler(async (req, res) => {
  if (!process.env.ADMIN_CODE) throw httpError(503, 'Admin signup is disabled. Set ADMIN_CODE in backend/.env and restart the server.')
  if (locked(req.ip)) throw httpError(429, 'Too many failed attempts. Try again in 15 minutes.')
  const { name, email, password, adminCode } = req.body
  if (!same(adminCode, process.env.ADMIN_CODE)) { fail(req.ip); throw httpError(403, 'Wrong admin code') }
  if (await User.exists({ email })) throw httpError(409, 'Email already registered')
  send(res, await User.create({ name, email, password, role: 'admin', title: 'Admin' }), 201)
})
exports.adminLogin = asyncHandler(async (req, res) => {
  if (locked(req.ip)) throw httpError(429, 'Too many failed attempts. Try again in 15 minutes.')
  const user = await User.findOne({ email: req.body.email }).select('+password')
  if (!user || !(await user.matches(req.body.password))) { fail(req.ip); throw httpError(401, 'Wrong email or password') }
  if (user.role !== 'admin') throw httpError(403, 'This is not an admin account. Please use the User login.')
  fails.delete(req.ip); send(res, user)
})
exports.me = (req, res) => res.json({ user: req.user })
