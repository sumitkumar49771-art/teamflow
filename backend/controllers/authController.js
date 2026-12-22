const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const LoginLog = require('../models/LoginLog')
const verify = require('../services/verifyEmail')
const { log: audit, safeEmail, cleanIp } = require('../utils/audit')
const { asyncHandler, httpError, signToken, setSession, clearSession, cookieToken, CSRF_HEADER, CSRF_VALUE } = require('../utils/http')

// brute-force protection: 10 failed attempts / 15 min. Admin portal: per IP. Member login: per IP + email,
// so one person's wrong password does not lock out everyone else in the same office
const fails = new Map(),
  WINDOW = 15 * 60 * 1000,
  MAX = 10
setInterval(() => {
  const now = Date.now()
  for (const [ip, f] of fails) if (now - f.t >= WINDOW) fails.delete(ip)
}, WINDOW).unref() // old attempts do not pile up in memory
const locked = (ip) => {
  const f = fails.get(ip)
  return !!f && Date.now() - f.t < WINDOW && f.n >= MAX
}
const fail = (ip) => {
  const f = fails.get(ip)
  const fresh = !f || Date.now() - f.t >= WINDOW
  fails.set(ip, { n: fresh ? 1 : f.n + 1, t: fresh ? Date.now() : f.t })
}
const same = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}
// "Chrome on Windows" style label from the browser's user-agent text
const deviceOf = (exports.deviceOf = (ua = '') => {
  const b = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser'
  const o = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad|iOS/.test(ua)
        ? 'iOS'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : ''
  return o ? `${b} on ${o}` : b
})
// a failed log write must never block someone from signing in
const record = async (req, user, kind = 'login') => {
  try {
    const ip = cleanIp(req.ip) // the real client address (trust proxy is set in app.js)
    await LoginLog.create({ user: user._id, name: user.name, email: user.email, role: user.role, kind, ip, device: deviceOf(req.headers['user-agent']) })
    await audit(req, { user, action: kind === 'signup' ? 'Signed up' : 'Signed in', module: 'Security', details: deviceOf(req.headers['user-agent']) })
  } catch (e) {
    console.error('login log failed:', e.message)
  }
}
// nobody is signed in on a failed attempt, so the row carries the e-mail that was tried instead of a user
const failed = (req, email, how) => audit(req, { user: null, name: safeEmail(email), action: 'Failed login', module: 'Security', details: how })
const blocked = (req, email) =>
  audit(req, { user: null, name: safeEmail(email), action: 'Login blocked', module: 'Security', details: 'Too many failed attempts' })
// the browser keeps the login in an httpOnly cookie. The token is also in the answer for scripts and tests; our website ignores it
// remember=false (the "Remember me" box is off): a 1-day token in a cookie that ends with the browser session
const send = (res, user, status = 200, remember = true) => {
  const token = signToken(user.id, user.tokenVersion, remember ? undefined : '1d')
  setSession(res, token, remember)
  res.status(status).json({ token, user })
}

// ---- user portal (members only) ----
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body
  if (await User.exists({ email })) throw httpError(409, 'Email already registered')
  const user = await User.create({ name, email, password, role: 'member', ...(verify.required() && { emailVerified: false }) })
  User.distinct('_id', { role: 'admin' })
    .then((ids) =>
      require('../services/notify').notify(ids.map(String), `${user.name} joined TeamFlow`, '/team', user.id, { type: 'team', title: 'New Team Member' })
    )
    .catch(() => {}) // never slows or breaks registering
  require('../services/automation')
    .signup(user)
    .catch(() => {}) // automations listening for sign-ups; never slows or breaks registering
  if (verify.required()) {
    await verify.sendLink(user)
    throw httpError(403, 'Account created. Open the link we e-mailed you, then sign in.')
  }
  await record(req, user, 'signup')
  send(res, user, 201)
})
exports.login = asyncHandler(async (req, res) => {
  const key = `${req.ip}|${String(req.body.email).toLowerCase()}`
  if (locked(key)) {
    await blocked(req, req.body.email)
    throw httpError(429, 'Too many failed attempts. Try again in 15 minutes.')
  }
  const user = await User.findOne({ email: req.body.email }).select('+password')
  if (!user || !(await user.matches(req.body.password))) {
    fail(key)
    await failed(req, req.body.email, 'Member login')
    throw httpError(401, 'Wrong email or password')
  }
  fails.delete(key)
  if (user.role === 'admin') throw httpError(403, 'This is an admin account. Please use the Admin login.')
  if (verify.required() && user.emailVerified === false) {
    await verify.sendLink(user)
    throw httpError(403, 'Verify your e-mail first. Check your inbox for the link.')
  }
  await record(req, user)
  send(res, user, 200, req.body.remember !== false)
})

// ---- admin portal (separate signup guarded by ADMIN_CODE) ----
exports.adminRegister = asyncHandler(async (req, res) => {
  if (!process.env.ADMIN_CODE) throw httpError(503, 'Admin signup is disabled. Set ADMIN_CODE in backend/.env and restart the server.')
  if (locked(req.ip)) throw httpError(429, 'Too many failed attempts. Try again in 15 minutes.')
  const { name, email, password, adminCode } = req.body
  if (!same(adminCode, process.env.ADMIN_CODE)) {
    fail(req.ip)
    await failed(req, email, 'Wrong admin code at admin sign-up')
    throw httpError(403, 'Wrong admin code')
  }
  if (await User.exists({ email })) throw httpError(409, 'Email already registered')
  const user = await User.create({ name, email, password, role: 'admin', title: 'Admin' })
  await record(req, user, 'signup')
  send(res, user, 201)
})
exports.adminLogin = asyncHandler(async (req, res) => {
  if (locked(req.ip)) {
    await blocked(req, req.body.email)
    throw httpError(429, 'Too many failed attempts. Try again in 15 minutes.')
  }
  const user = await User.findOne({ email: req.body.email }).select('+password')
  if (!user || !(await user.matches(req.body.password))) {
    fail(req.ip)
    await failed(req, req.body.email, 'Admin login')
    throw httpError(401, 'Wrong email or password')
  }
  if (user.role !== 'admin') throw httpError(403, 'This is not an admin account. Please use the User login.')
  fails.delete(req.ip)
  await record(req, user)
  send(res, user, 200, req.body.remember !== false)
})
exports.me = (req, res) => res.json({ user: req.user })
// older versions of the website kept the token in localStorage: this turns that token into the cookie once
exports.session = (req, res) => send(res, req.user)
exports.logout = asyncHandler(async (req, res) => {
  if (req.get(CSRF_HEADER) !== CSRF_VALUE) throw httpError(403, 'Request blocked: missing security header')
  // who signed out goes to the audit trail. The route is open (an expired login must still be able to sign out), so the person
  // is read from the token if there is a valid one; any problem here is ignored and never stops the sign-out.
  try {
    const h = req.headers.authorization || ''
    const token = h.startsWith('Bearer ') ? h.slice(7) : cookieToken(req.headers)
    if (token) {
      const user = await User.findById(jwt.verify(token, process.env.JWT_SECRET).id).select('name role')
      if (user) await audit(req, { user, action: 'Signed out', module: 'Security', details: deviceOf(req.headers['user-agent']) })
    }
  } catch {
    /* an invalid or expired token: nothing to log */
  }
  clearSession(res)
  res.json({ message: 'Signed out' })
})

// ---- forgot / reset password ----
// The link carries a random token; only its sha256 is stored, it works once and for 30 minutes. The answer to "forgot" is always the
// same, so nobody can use this form to find out which e-mails have an account.
const RESET_MS = 30 * 60 * 1000
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex')
const clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '')
exports.forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email })
  if (user) {
    const token = crypto.randomBytes(32).toString('hex')
    await User.updateOne({ _id: user._id }, { resetTokenHash: sha(token), resetExpires: new Date(Date.now() + RESET_MS) })
    const link = `${clientUrl()}/reset-password?token=${token}&email=${encodeURIComponent(user.email)}`
    const mail = require('../services/email')
    try {
      if (mail.configured())
        await mail.send({
          to: user.email,
          subject: 'Reset your TeamFlow password',
          html: `<p>Hi ${String(user.name).replace(/[<>&]/g, '')},</p><p>Use this link to choose a new password. It works once and expires in 30 minutes.</p><p><a href="${link}">Reset password</a></p><p>If you did not ask for this, you can ignore this e-mail.</p>`,
        })
      else if (process.env.NODE_ENV !== 'production') console.log(`[dev] Password reset link for ${user.email}: ${link}`)
      else console.error('Password reset requested but e-mail is not set up (SMTP_HOST or RESEND_API_KEY).')
    } catch (e) {
      console.error('reset e-mail failed:', e.message)
    }
    await audit(req, { user, action: 'Password reset requested', module: 'Security', details: deviceOf(req.headers['user-agent']) })
  }
  res.json({ message: 'If that e-mail has an account, a reset link is on its way.' })
})
exports.resetPassword = asyncHandler(async (req, res) => {
  const { email, token, password } = req.body
  const key = `reset|${req.ip}|${email}`
  if (locked(key)) throw httpError(429, 'Too many attempts. Try again in 15 minutes.')
  const user = await User.findOne({ email }).select('+password +resetTokenHash +resetExpires')
  if (!user || !user.resetTokenHash || !user.resetExpires || user.resetExpires < new Date() || !same(sha(token), user.resetTokenHash)) {
    fail(key)
    throw httpError(400, 'This reset link is invalid or has expired. Please ask for a new one.')
  }
  user.password = password
  user.emailVerified = true // the reset link reached this inbox
  user.resetTokenHash = undefined
  user.resetExpires = undefined
  user.tokenVersion = (user.tokenVersion || 0) + 1 // every device that was signed in is signed out
  await user.save()
  fails.delete(`${req.ip}|${email}`)
  fails.delete(key)
  await audit(req, { user, action: 'Password reset', module: 'Security', details: deviceOf(req.headers['user-agent']) })
  res.json({ message: 'Password updated. Please sign in with your new password.' })
})

// ---- Google / GitHub sign-in (member portal only) ----
// Switched on by putting the provider's keys in backend/.env; with no keys the website shows no button. Only a VERIFIED e-mail is trusted.
// An existing member with that e-mail is signed in; otherwise a member account is created. Admin accounts can never sign in this way.
const PROVIDERS = {
  google: {
    id: 'GOOGLE_CLIENT_ID',
    secret: 'GOOGLE_CLIENT_SECRET',
    auth: 'https://accounts.google.com/o/oauth2/v2/auth',
    scope: 'openid email profile',
    label: 'Google',
  },
  github: {
    id: 'GITHUB_CLIENT_ID',
    secret: 'GITHUB_CLIENT_SECRET',
    auth: 'https://github.com/login/oauth/authorize',
    scope: 'read:user user:email',
    label: 'GitHub',
  },
}
const enabled = (p) => Object.hasOwn(PROVIDERS, p) && !!(process.env[PROVIDERS[p].id] && process.env[PROVIDERS[p].secret])
const apiBase = (req) => (process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')
const callbackUrl = (req, p) => `${apiBase(req)}/api/auth/oauth/${p}/callback`
const back = (res, q) => res.redirect(`${clientUrl()}/login?${new URLSearchParams(q)}`)
const OAUTH_COOKIE = 'tf_oauth'
const oauthCookie = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/auth/oauth' })
const readCookie = (headers, name) => {
  const h = String(headers.cookie || '')
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(`${name}=`))
  try {
    return h ? decodeURIComponent(h.slice(name.length + 1)) : ''
  } catch {
    return ''
  }
}
const json = async (r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}

async function fetchProfile(p, code, redirect) {
  const { id, secret } = PROVIDERS[p]
  if (p === 'google') {
    const t = await json(
      await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: process.env[id],
          client_secret: process.env[secret],
          redirect_uri: redirect,
          grant_type: 'authorization_code',
        }),
      })
    )
    const u = await json(await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${t.access_token}` } }))
    return { email: String(u.email || '').toLowerCase(), verified: u.email_verified === true, name: u.name }
  }
  const t = await json(
    await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ code, client_id: process.env[id], client_secret: process.env[secret], redirect_uri: redirect }),
    })
  )
  if (!t.access_token) throw new Error('no token')
  const h = { authorization: `Bearer ${t.access_token}`, accept: 'application/vnd.github+json', 'user-agent': 'TeamFlow' }
  const [u, mails] = await Promise.all([
    fetch('https://api.github.com/user', { headers: h }).then(json),
    fetch('https://api.github.com/user/emails', { headers: h }).then(json),
  ])
  const m = (mails || []).find((x) => x.primary && x.verified)
  return { email: String(m?.email || '').toLowerCase(), verified: !!m, name: u.name || u.login }
}

exports.providers = (_req, res) => res.json({ google: enabled('google'), github: enabled('github') })
exports.oauthStart = (req, res) => {
  const p = req.params.provider
  if (!enabled(p)) return back(res, { oauth_error: 'This sign-in method is not set up.' })
  const state = crypto.randomBytes(16).toString('hex')
  res.cookie(OAUTH_COOKIE, state, { ...oauthCookie(), maxAge: 10 * 60 * 1000 })
  const url = new URL(PROVIDERS[p].auth)
  for (const [k, v] of Object.entries({
    client_id: process.env[PROVIDERS[p].id],
    redirect_uri: callbackUrl(req, p),
    response_type: 'code',
    scope: PROVIDERS[p].scope,
    state,
    ...(p === 'google' ? { prompt: 'select_account' } : {}),
  }))
    url.searchParams.set(k, v)
  res.redirect(url.toString())
}
exports.oauthCallback = asyncHandler(async (req, res) => {
  const p = req.params.provider
  if (!enabled(p)) return back(res, { oauth_error: 'This sign-in method is not set up.' })
  const mine = readCookie(req.headers, OAUTH_COOKIE)
  res.clearCookie(OAUTH_COOKIE, oauthCookie())
  const { code, state } = req.query
  if (req.query.error || typeof code !== 'string' || typeof state !== 'string' || !mine || !same(state, mine))
    return back(res, { oauth_error: 'Sign-in was cancelled or expired. Please try again.' })
  let profile
  try {
    profile = await fetchProfile(p, code, callbackUrl(req, p))
  } catch (e) {
    console.error(`${p} sign-in failed:`, e.message)
    return back(res, { oauth_error: `Could not sign in with ${PROVIDERS[p].label}. Please try again.` })
  }
  if (!profile.email || !profile.verified) return back(res, { oauth_error: `Your ${PROVIDERS[p].label} account has no verified e-mail address.` })
  let user = await User.findOne({ email: profile.email }),
    isNew = false
  if (user?.role === 'admin') return back(res, { oauth_error: 'Admin accounts must use the Admin sign-in.' })
  if (!user) {
    const name = String(profile.name || profile.email.split('@')[0])
      .trim()
      .slice(0, 60)
      .padEnd(2, ' ')
    user = await User.create({ name, email: profile.email, password: crypto.randomBytes(32).toString('hex'), role: 'member' })
    isNew = true
    require('../services/automation')
      .signup(user)
      .catch(() => {})
  }
  if (user.emailVerified === false) {
    // someone registered this address but never proved it: drop their password before the real owner gets in
    user.password = crypto.randomBytes(32).toString('hex')
    user.emailVerified = true
    user.tokenVersion = (user.tokenVersion || 0) + 1
    await user.save()
  }
  await record(req, user, isNew ? 'signup' : 'login')
  setSession(res, signToken(user.id, user.tokenVersion), true)
  back(res, { oauth: '1' })
})
