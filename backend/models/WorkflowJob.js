const mongoose = require('mongoose')
const { Schema } = mongoose
// A paused path of a run (a Wait block). The scheduler picks it up when resumeAt has passed, even after a restart.
// The context is kept as JSON text because webhook data can contain keys that MongoDB does not allow as field names.
const schema = new Schema(
  {
    run: { type: Schema.Types.ObjectId, ref: 'WorkflowRun', required: true, index: true },
    workflow: { type: Schema.Types.ObjectId, ref: 'Workflow', required: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    nodes: [String],
    ctxJson: { type: String, default: '{}' },
    resumeAt: { type: Date, required: true },
    status: { type: String, enum: ['pending', 'running', 'done'], default: 'pending' },
  },
  { timestamps: true }
)
schema.index({ status: 1, resumeAt: 1 })
module.exports = mongoose.model('WorkflowJob', schema)
