const mongoose = require('mongoose')
module.exports = mongoose.model('Project', new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  status: { type: String, enum: ['Planning', 'In Progress', 'On Track', 'Review', 'Completed'], default: 'Planning' },
  dueDate: Date,
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true }))
