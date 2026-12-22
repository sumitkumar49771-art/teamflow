const mongoose = require('mongoose')
const { httpError } = require('../utils/http')
exports.validate = (schema) => (req, _res, next) => {
  req.body = schema.parse(req.body)
  next()
}
exports.checkId = (req, _res, next, v) => (mongoose.isValidObjectId(v) ? next() : next(httpError(400, 'Invalid id')))
