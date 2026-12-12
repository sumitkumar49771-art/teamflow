const mongoose = require('mongoose')
const { Schema } = mongoose
// one row per person per chat: when they last looked at it (admin unread counts) and whether they muted it
const s = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  channel: { type: String, required: true },
  at: { type: Date },
  muted: { type: Boolean, default: false },
})
s.index({ user: 1, channel: 1 }, { unique: true })
module.exports = mongoose.model('ChatRead', s)
