const jwt = require('jsonwebtoken')
exports.httpError = (status, message) => Object.assign(new Error(message), { status })
exports.asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
// v ties the token to the current password (tokens from before this existed count as version 0, so nobody is signed out by the update)
exports.signToken = (id, v = 0, expiresIn = process.env.JWT_EXPIRES || '7d') => jwt.sign({ id, v }, process.env.JWT_SECRET, { expiresIn })
// ---- login cookie ----
// The login token travels in an httpOnly cookie: JavaScript on the page (so an injected script too) cannot read it.
// SameSite=Lax keeps other websites from making the browser send it on their requests. Secure (https only) in production.
const SESSION_COOKIE = 'tf_session'
const ttlMs = () => {
  const m = /^(\d+)\s*([smhd])$/.exec(String(process.env.JWT_EXPIRES || '7d'))
  return m ? Number(m[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5 }[m[2]] : 7 * 864e5
}
const cookieOpts = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' })
// remember=false: a session cookie (gone when the browser closes), paired with a short-lived token
exports.setSession = (res, token, remember = true) => res.cookie(SESSION_COOKIE, token, remember ? { ...cookieOpts(), maxAge: ttlMs() } : cookieOpts())
exports.clearSession = (res) => res.clearCookie(SESSION_COOKIE, cookieOpts())
// no cookie-parser needed: find our one cookie in the raw header (works for HTTP requests and the socket handshake alike)
exports.cookieToken = (headers = {}) => {
  const hit = String(headers.cookie || '')
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${SESSION_COOKIE}=`))
  try {
    return hit ? decodeURIComponent(hit.slice(SESSION_COOKIE.length + 1)) : ''
  } catch {
    return ''
  }
}
// the header our own frontend adds to every request; a page on another website cannot add it to a request the browser sends with our cookie
exports.CSRF_HEADER = 'x-requested-with'
exports.CSRF_VALUE = 'teamflow'
exports.escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
