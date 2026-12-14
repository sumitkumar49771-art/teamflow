const Project = require('../models/Project')
const Task = require('../models/Task')

// What a signed-in person may read. Admins see everything. Everyone else sees projects they own, were added to,
// or hold a task in (the same people who share the project chat), plus tasks they created or were given.
async function projectFilter(user) {
  if (user.role === 'admin') return {}
  const assigned = await Task.distinct('project', { assignee: user._id })
  return { $or: [{ owner: user._id }, { members: user._id }, { _id: { $in: assigned.filter(Boolean) } }] }
}
async function taskFilter(user) {
  if (user.role === 'admin') return {}
  const ids = await Project.distinct('_id', await projectFilter(user))
  return { $or: [{ project: { $in: ids } }, { assignee: user._id }, { createdBy: user._id }] }
}
module.exports = { projectFilter, taskFilter }
