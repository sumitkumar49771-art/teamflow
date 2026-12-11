const mongoose = require('mongoose')
const { Schema } = mongoose
module.exports = mongoose.model('Message', new Schema({
  channel: { type: String, required: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true },
}, { timestamps: true }))
