const mongoose = require('mongoose')
const { Schema } = mongoose
const schema = new Schema(
  {
    channel: { type: String, required: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // text is blanked when the sender deletes the message "for everyone"
    text: {
      type: String,
      default: '',
      required() {
        return !this.deletedForAll && !this.attachment?.url
      },
    }, // a photo/file may come with no caption
    attachment: {
      url: String,
      publicId: String,
      resourceType: String,
      name: String,
      mime: String,
      size: Number,
      duration: Number,
      kind: { type: String, enum: ['image', 'file', 'audio'] },
    },
    deliveredTo: [{ type: Schema.Types.ObjectId, ref: 'User' }], // had the app open when it arrived (or opened it later)
    seenBy: [{ type: Schema.Types.ObjectId, ref: 'User' }], // opened the chat while it was there
    deletedForAll: { type: Boolean, default: false },
    reactions: [{ _id: false, emoji: String, users: [{ type: Schema.Types.ObjectId, ref: 'User' }] }], // 👍 etc, one entry per emoji
    deletedFor: [{ type: Schema.Types.ObjectId, ref: 'User' }], // "delete for me": hidden only for these people
    replyTo: { _id: false, mid: { type: Schema.Types.ObjectId }, name: String, text: String }, // a short copy of the message this one answers, so the quote survives even if the original is deleted
  },
  { timestamps: true }
)
schema.index({ channel: 1, createdAt: -1 }) // opening a chat, last message per chat, unread counts
schema.index({ sender: 1 })
module.exports = mongoose.model('Message', schema)
