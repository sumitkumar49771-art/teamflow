const mongoose = require('mongoose')
// One row for the whole company: the settings an admin controls (name, logo, who may invite).
const schema = new mongoose.Schema(
  {
    key: { type: String, default: 'main', unique: true },
    name: { type: String, default: 'TeamFlow', trim: true },
    logo: String,
    logoId: String, // the stored file, so a replaced or removed logo is cleaned up
    invitePolicy: { type: String, enum: ['owners', 'admins'], default: 'owners' }, // owners: admins and project owners (as always); admins: admins only
  },
  { timestamps: true }
)
const Workspace = mongoose.model('Workspace', schema)
Workspace.fetch = () => Workspace.findOneAndUpdate({ key: 'main' }, { $setOnInsert: { key: 'main' } }, { upsert: true, returnDocument: 'after' })
module.exports = Workspace
