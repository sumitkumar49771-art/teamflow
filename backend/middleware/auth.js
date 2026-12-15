const jwt = require('jsonwebtoken')
const User = require('../models/User')
const { asyncHandler, httpError } = require('../utils/http')
exports.protect = asyncHandler(async (req, _res, next) => {
  const h = req.headers.authorization || ''
  if (!h.startsWith('Bearer ')) throw httpError(401, 'Not authenticated')
  const { id } = jwt.verify(h.slice(7), process.env.JWT_SECRET)
  const user = await User.findById(id)
  if (!user) throw httpError(401, 'User no longer exists')
  req.user = user
  next()
})
exports.authorize = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role) ? next() : next(httpError(403, 'You do not have permission for this action'))
