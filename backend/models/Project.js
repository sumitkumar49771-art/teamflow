const mongoose = require('mongoose')
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    status: { type: String, enum: ['Planning', 'In Progress', 'On Track', 'Review', 'Completed', 'On Hold', 'Archived'], default: 'Planning' },
    dueDate: Date,
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // the project team (besides the owner); they can chat in it
  },
  { timestamps: true }
)
schema.index({ owner: 1 })
schema.index({ members: 1 }) // "my projects" and chat teams
schema.index({ createdAt: -1 })
require('../utils/snapshot').watch(schema) // progress screens cache their read; any change clears it
module.exports = mongoose.model('Project', schema)
