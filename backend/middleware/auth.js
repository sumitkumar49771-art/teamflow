const jwt = require('jsonwebtoken')
const User = require('../models/User')
const { asyncHandler, httpError, cookieToken, CSRF_HEADER, CSRF_VALUE } = require('../utils/http')
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])
exports.protect = asyncHandler(async (req, _res, next) => {
  const h = req.headers.authorization || ''
  const bearer = h.startsWith('Bearer ') ? h.slice(7) : '' // scripts and tests may still send the token themselves
  const cookie = bearer ? '' : cookieToken(req.headers) // browsers: the httpOnly login cookie
  if (!bearer && !cookie) throw httpError(401, 'Not authenticated')
  // a cookie rides along on any request the browser makes, so a change (POST/PATCH/DELETE) must also carry our own header
  if (cookie && !SAFE.has(req.method) && req.get(CSRF_HEADER) !== CSRF_VALUE) throw httpError(403, 'Request blocked: missing security header')
  const { id, v = 0 } = jwt.verify(bearer || cookie, process.env.JWT_SECRET)
  const user = await User.findById(id)
  if (!user) throw httpError(401, 'User no longer exists')
  if (v !== (user.tokenVersion || 0)) throw httpError(401, 'Your password was changed. Please sign in again.')
  req.user = user
  next()
})
exports.authorize =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.user.role) ? next() : next(httpError(403, 'You do not have permission for this action'))
