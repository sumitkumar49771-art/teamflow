const mongoose = require('mongoose')
const { Schema } = mongoose
// One row each time someone signs in or signs up. Only admins can read it. Rows delete themselves after 90 days.
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: String,
    email: String,
    role: { type: String, enum: ['admin', 'member'] },
    kind: { type: String, enum: ['login', 'signup'], default: 'login' },
    ip: String,
    device: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)
schema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 })
module.exports = mongoose.model('LoginLog', schema)
