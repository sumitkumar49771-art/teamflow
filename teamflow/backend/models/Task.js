const mongoose = require('mongoose')
const { Schema } = mongoose
module.exports = mongoose.model('Task', new Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  project: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
  assignee: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  priority: { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
  status: { type: String, enum: ['To Do', 'In Progress', 'Review', 'Done'], default: 'To Do' },
  dueDate: Date,
  completedAt: Date,
  attachments: [{ url: String, publicId: String, name: String }],
}, { timestamps: true }))
