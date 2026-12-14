const mongoose = require('mongoose')
const { Schema } = mongoose
const user = { type: Schema.Types.ObjectId, ref: 'User', default: null }
module.exports = mongoose.model('Workflow', new Schema({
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
}, { timestamps: true }))
