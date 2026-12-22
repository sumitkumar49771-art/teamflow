const mongoose = require('mongoose')
const { Schema } = mongoose
const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    project: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    assignee: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    priority: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
    status: { type: String, enum: ['To Do', 'In Progress', 'Review', 'Done'], default: 'To Do' },
    dueDate: Date,
    completedAt: Date,
    dependsOn: [{ type: Schema.Types.ObjectId, ref: 'Task' }], // tasks that must finish first
    automated: [{ type: Schema.Types.ObjectId }], // automations that already ran for this task
    reminded: [{ type: Schema.Types.ObjectId }], // "deadline near" automations that already ran for this task
    attachments: [{ url: String, publicId: String, name: String }],
  },
  { timestamps: true }
)
schema.index({ assignee: 1, status: 1 }) // "my open tasks"
schema.index({ project: 1, status: 1 }) // project progress
schema.index({ createdAt: -1 }) // task list, newest first
require('../utils/snapshot').watch(schema) // progress screens cache their read; any change clears it
module.exports = mongoose.model('Task', schema)
