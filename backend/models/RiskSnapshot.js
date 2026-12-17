const mongoose = require('mongoose')

// One row per project per day: the risk score as it really was, so deleting a task later cannot change the past
const schema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  day: { type: Date, required: true }, // midnight UTC
  score: { type: Number, default: null }, // null = not enough data
  progress: { type: Number, default: 0 },
})
schema.index({ project: 1, day: 1 }, { unique: true })
schema.index({ day: 1 }, { expireAfterSeconds: 400 * 86400 }) // the longest history view is 12 months

module.exports = mongoose.model('RiskSnapshot', schema)
