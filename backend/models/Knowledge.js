const mongoose = require('mongoose')
const { Schema } = mongoose
const schema = new Schema(
  {
    kind: { type: String, enum: ['document', 'decision'], required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    text: { type: String, required: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', default: null, index: true }, // null = whole company
    status: { type: String, enum: ['pending', 'approved'], default: 'pending', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    chunks: [{ _id: false, text: String, page: Number, vec: [Number] }],
    history: [{ _id: false, text: String, at: Date, by: String }], // earlier versions
  },
  { timestamps: true }
)
module.exports = mongoose.model('Knowledge', schema)
