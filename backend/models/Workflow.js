const mongoose = require('mongoose')
const { Schema } = mongoose
const user = { type: Schema.Types.ObjectId, ref: 'User', default: null }
module.exports = mongoose.model(
  'Workflow',
  new Schema(
    {
      project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
      name: { type: String, required: true, trim: true, maxlength: 100 },
      enabled: { type: Boolean, default: false }, // false = draft
      titleHas: { type: String, default: '', maxlength: 100 },
      priority: { type: String, enum: ['', 'High', 'Medium', 'Low'], default: '' },
      taskTitle: { type: String, default: '', maxlength: 200 },
      assignee: user,
      dueDays: { type: Number, default: 3, min: 0, max: 365 },
      notifyUser: user,
      message: { type: String, default: '', maxlength: 200 },
      runs: { type: Number, default: 0 },
      createdBy: user, // who made it (older automations have none)
      // builder graph (see utils/graph.js). Rules saved by the first editor have no nodes and are converted when read.
      nodes: { type: [Schema.Types.Mixed], default: [] },
      edges: { type: [Schema.Types.Mixed], default: [] },
      triggerType: { type: String, default: '', index: true },
      hookToken: { type: String, unique: true, sparse: true }, // secret part of the webhook and form addresses
      nextRunAt: { type: Date, index: true }, // schedule trigger: when it fires next
      lastRunAt: Date,
    },
    { timestamps: true }
  )
)
