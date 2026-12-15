const jwt = require('jsonwebtoken')
const User = require('../models/User')
const { asyncHandler, httpError } = require('../utils/http')
exports.protect = asyncHandler(async (req, _res, next) => {
  const h = req.headers.authorization || ''
  if (!h.startsWith('Bearer ')) throw httpError(401, 'Not authenticated')
  const { id, v = 0 } = jwt.verify(h.slice(7), process.env.JWT_SECRET)
  const user = await User.findById(id)
  if (!user) throw httpError(401, 'User no longer exists')
  if (v !== (user.tokenVersion || 0)) throw httpError(401, 'Your password was changed. Please sign in again.')
  req.user = user
  next()
})
exports.authorize = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role) ? next() : next(httpError(403, 'You do not have permission for this action'))
