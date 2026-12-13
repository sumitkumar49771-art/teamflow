const mongoose = require('mongoose')
const { Schema } = mongoose
const schema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  text: { type: String, required: true },
  link: String,
  read: { type: Boolean, default: false },
}, { timestamps: true })
schema.index({ user: 1, createdAt: -1 })   // the bell list
schema.index({ user: 1, link: 1, read: 1 }) // "already has an unread one?" checks in chat
module.exports = mongoose.model('Notification', schema)

