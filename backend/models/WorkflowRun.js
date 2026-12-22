const mongoose = require('mongoose')
const { Schema } = mongoose
// One row per automation run, with what every block did. Rows disappear after 30 days.
const schema = new Schema({
  workflow: { type: Schema.Types.ObjectId, ref: 'Workflow', required: true, index: true },
  project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  status: { type: String, enum: ['running', 'waiting', 'success', 'failed'], default: 'running' },
  failed: { type: Boolean, default: false },
  test: { type: Boolean, default: false },
  trigger: String,
  summary: { type: String, default: '', maxlength: 200 },
  emails: { type: Number, default: 0 },
  steps: [
    {
      _id: false,
      node: String,
      type: { type: String },
      label: String,
      status: { type: String, enum: ['ok', 'failed'] },
      message: { type: String, maxlength: 300 },
      at: Date,
    },
  ],
  startedAt: { type: Date, default: Date.now },
  finishedAt: Date,
})
schema.index({ startedAt: 1 }, { expireAfterSeconds: 30 * 86400 })
module.exports = mongoose.model('WorkflowRun', schema)
