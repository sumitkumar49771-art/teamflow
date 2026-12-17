const mongoose = require('mongoose')
// The original upload, kept apart so lists and searches never load the bytes
module.exports = mongoose.model('KnowledgeFile', new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Knowledge', required: true, unique: true },
  name: String,
  data: { type: Buffer, required: true },
}, { timestamps: true }))
