const mongoose = require('mongoose')
const { Schema } = mongoose
// One line of a person's "AI Help" conversation. Private to that user; deleted with the account.
module.exports = mongoose.model(
  'HelpMessage',
  new Schema(
    {
      user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
      role: { type: String, enum: ['user', 'ai'], required: true },
      text: { type: String, required: true },
      mode: { type: String, enum: ['ai', 'auto'] },
    },
    { timestamps: true }
  )
)
