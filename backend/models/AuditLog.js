const mongoose = require('mongoose')
const { Schema } = mongoose
// One row for each important thing somebody did: created a project, changed a role, failed to sign in...
// Only admins can read it. Rows delete themselves after one year.
const schema = new Schema({
  at: { type: Date, default: Date.now, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null when nobody was signed in (failed login)
  userName: String, // for a failed login: the e-mail that was tried
  role: { type: String, enum: ['admin', 'member', null], default: null },
  action: { type: String, required: true },
  module: { type: String, required: true, index: true },
  details: { type: String, default: '' },
  ip: String,
})
schema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 })
module.exports = mongoose.model('AuditLog', schema)
