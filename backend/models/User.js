const mongoose = require('mongoose')
const bcrypt = require('bcrypt')
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'member'], default: 'member' },
  title: { type: String, default: 'Member' },
  avatar: String,
  tokenVersion: { type: Number, default: 0 }, // goes up on a password change: older sign-ins stop working
}, { timestamps: true })
schema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 10)
})
schema.methods.matches = function (plain) { return bcrypt.compare(plain, this.password) }
schema.set('toJSON', { transform: (_d, r) => { delete r.password; delete r.__v; delete r.tokenVersion; r.id = String(r._id); return r } })
require('../utils/snapshot').watch(schema) // progress screens cache their read; any change clears it
module.exports = mongoose.model('User', schema)
