const mongoose = require('mongoose')
const { Schema } = mongoose
// One line per "Analyze Impact" click: feeds the Analysis History table and the "+12%" change next to the Impact Score.
const schema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    task: { type: String, default: '', maxlength: 200 }, // title of the task that was analysed
    action: { type: String, required: true, maxlength: 300 }, // e.g. "Priority → High · Fix login bug"
    score: { type: Number, required: true, min: 0, max: 100 },
    delay: { type: Number, default: 0 },
    status: { type: String, enum: ['Success', 'Applied'], default: 'Success' }, // Applied = the change was made on the task afterwards
  },
  { timestamps: true }
)
schema.index({ project: 1, user: 1, createdAt: -1 })
module.exports = mongoose.model('ImpactRun', schema)
