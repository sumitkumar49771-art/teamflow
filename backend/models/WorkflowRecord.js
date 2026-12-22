const mongoose = require('mongoose')
const { Schema } = mongoose
// Rows written by the "Save record" block. `json` is text so any keys the automation produces are safe to store.
const schema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    workflow: { type: Schema.Types.ObjectId, ref: 'Workflow', required: true },
    run: { type: Schema.Types.ObjectId, ref: 'WorkflowRun' },
    table: { type: String, default: 'records', maxlength: 40 },
    json: { type: String, default: '{}', maxlength: 8000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)
schema.index({ workflow: 1, createdAt: -1 })
module.exports = mongoose.model('WorkflowRecord', schema)
