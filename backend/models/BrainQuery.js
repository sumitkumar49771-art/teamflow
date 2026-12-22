const mongoose = require('mongoose')
const { Schema } = mongoose
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    conversation: { type: Schema.Types.ObjectId, index: true }, // questions asked one after another in the same chat share it (older rows have none)
    question: String,
    answer: String,
    sources: [Schema.Types.Mixed],
    // what the answer was built from, so it is hidden again if access is lost
    projects: [Schema.Types.ObjectId],
    docs: [Schema.Types.ObjectId],
  },
  { timestamps: true }
)
module.exports = mongoose.model('BrainQuery', schema)
