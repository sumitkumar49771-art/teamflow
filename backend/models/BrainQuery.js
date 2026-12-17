const mongoose = require('mongoose')
const { Schema } = mongoose
const schema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  question: String,
  answer: String,
  sources: [Schema.Types.Mixed],
  // what the answer was built from, so it is hidden again if access is lost
  projects: [Schema.Types.ObjectId],
  docs: [Schema.Types.ObjectId],
}, { timestamps: true })
module.exports = mongoose.model('BrainQuery', schema)
