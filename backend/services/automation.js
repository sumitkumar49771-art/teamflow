const Workflow = require('../models/Workflow')
const Project = require('../models/Project')
const Task = require('../models/Task')
const { notify } = require('./notify')
const engine = require('./engine')

const isLegacy = { $or: [{ nodes: { $exists: false } }, { nodes: { $size: 0 } }] } // rules from the first editor, which have no blocks

// Runs when a task is Done. Each rule fires once per task, even if the task is reopened.
async function legacy(task, actor) {
  if (task.status !== 'Done' || !task.project) return
  try {
    const project = await Project.findById(task.project).lean()
    if (!project) return
    const team = [project.owner, ...project.members].map(String)
    for (const r of await Workflow.find({ project: project._id, enabled: true, ...isLegacy })) {
      if (r.titleHas && !task.title.toLowerCase().includes(r.titleHas.toLowerCase())) continue
      if (r.priority && r.priority !== task.priority) continue
      const claim = await Task.updateOne({ _id: task._id, automated: { $ne: r._id } }, { $addToSet: { automated: r._id } }, { timestamps: false })
      if (!claim.modifiedCount) continue
      // people who left the project get nothing
      if (r.taskTitle && team.includes(String(r.assignee))) {
        await Task.create({
          title: r.taskTitle,
          project: project._id,
          assignee: r.assignee,
          createdBy: actor._id,
          dueDate: new Date(Date.now() + r.dueDays * 864e5),
        })
        await notify([r.assignee], `Automation "${r.name}": you were assigned "${r.taskTitle}"`, '/tasks', null, {
          type: 'automation',
          title: 'Automation Executed',
        })
      }
      if (r.message && team.includes(String(r.notifyUser)))
        await notify([r.notifyUser], `${r.message} ("${task.title}" is done)`, '/tasks', null, { type: 'automation', title: 'Automation Executed' })
      await Workflow.updateOne({ _id: r._id }, { $inc: { runs: 1 } })
    }
  } catch (e) {
    console.error('Automation failed:', e.message)
  } // never block the task update itself
}

// called by the task and sign-up code; none of these may ever throw
// `from` is the status the task had before this change (the controllers pass it), so "moved to Review" fires on the move only
async function run(task, actor, from) {
  await legacy(task, actor)
  if (task.status === 'Done') await engine.onTask('task_done', task, actor)
  await engine.onStatus(task, from, actor)
}
const created = (task, actor) => engine.onTask('task_created', task, actor)
const signup = (user) => engine.fire('user_signup', {}, { user: { id: String(user._id), name: user.name, email: user.email } })
module.exports = { run, created, signup }
