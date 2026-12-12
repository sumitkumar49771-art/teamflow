const mongoose = require('mongoose')
const { Schema } = mongoose
module.exports = mongoose.model('Message', new Schema({
  channel: { type: String, required: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  // text is blanked when the sender deletes the message "for everyone"
  text: { type: String, default: '', required() { return !this.deletedForAll } },
  deletedForAll: { type: Boolean, default: false },
  reactions: [{ _id: false, emoji: String, users: [{ type: Schema.Types.ObjectId, ref: 'User' }] }], // 👍 etc, one entry per emoji
  deletedFor: [{ type: Schema.Types.ObjectId, ref: 'User' }], // "delete for me": hidden only for these people
}, { timestamps: true }))
