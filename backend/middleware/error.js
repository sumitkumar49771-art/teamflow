const { ZodError } = require('zod')
exports.notFound = (req, _res, next) => next(Object.assign(new Error(`Route not found: ${req.method} ${req.originalUrl}`), { status: 404 }))
exports.errorHandler = (err, _req, res, _next) => {
  let status = err.status || 500,
    message = err.message
  if (err instanceof ZodError) {
    status = 400
    message = err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ')
  } else if (err.name === 'CastError') {
    status = 400
    message = 'Invalid id'
  } else if (err.code === 11000) {
    status = 409
    message = 'Duplicate value: already exists'
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    status = 401
    message = 'Invalid or expired token'
  } else if (err.name === 'MulterError') {
    status = 400
  } else if (err.type === 'entity.parse.failed') {
    status = 400
    message = 'Invalid JSON body'
  }
  if (status >= 500) {
    console.error(err)
    require('../services/monitor').report(err)
  }
  // In production an unexpected crash only says "Server error" (the details stay in the log). A 503 raised on purpose by our own code
  // ("uploads are not set up", "AI is not set up") is written for the person, so it is shown as it is.
  const hide = status >= 500 && !(err.status === 503 && err.expose !== false) && process.env.NODE_ENV === 'production'
  res.status(status).json({ message: hide ? 'Server error' : message })
}
