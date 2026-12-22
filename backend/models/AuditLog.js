const mongoose = require('mongoose')
const { Schema } = mongoose
// One row for each important thing somebody did: created a project, changed a role, failed to sign in...
// Admins read all of it; a project owner reads the rows of their projects; everybody else reads their own. Rows delete themselves after one year.
const schema = new Schema({
  at: { type: Date, default: Date.now },
  user: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null when nobody was signed in (failed login)
  userName: String, // for a failed login: the e-mail that was tried
  role: { type: String, enum: ['admin', 'member', null], default: null },
  action: { type: String, required: true },
  module: { type: String, required: true, index: true },
  details: { type: String, default: '' },
  ip: String,
  ms: { type: Number, default: null }, // how long the action took to complete, in milliseconds ("Avg. Action Time")
  project: { type: Schema.Types.ObjectId, ref: 'Project', default: null }, // the project the action belongs to: managers see the rows of the projects they own
  projectName: { type: String, default: '' }, // kept as text, so the row still reads right after the project is deleted
  changes: [{ _id: false, field: String, from: String, to: String }], // old value -> new value
})
schema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 }) // the only way a row ever goes away: after one year, by the database itself
schema.index({ project: 1, at: -1 })
schema.index({ user: 1, at: -1 })
schema.index({ action: 1, at: -1 })

// Append-only. The app can add rows and read them; no code path can change or delete one, so nothing is edited or removed silently.
// (To make this hold even against someone with database access, give the app's database user insert + find rights on this collection only.)
const locked = () => {
  throw new Error('Audit rows are append-only: they cannot be changed or deleted')
}
schema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndReplace', 'replaceOne', 'deleteMany', 'findOneAndDelete'], locked)
schema.pre('deleteOne', { query: true, document: true }, locked)
schema.pre('save', function () {
  if (!this.isNew) locked()
})
module.exports = mongoose.model('AuditLog', schema)
