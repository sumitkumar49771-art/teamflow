// Explainable risk score from real task data. No guesses: every point has a reason.
const DAY = 864e5
const startOf = (t) => new Date(t).setHours(0, 0, 0, 0)

function assess(project, tasks, { now = Date.now(), addPeople = 0, addDays = 0 } = {}) {
  const seen = tasks.filter((t) => +t.createdAt <= now)
  const isDone = (t) => t.status === 'Done' && +(t.completedAt || t.updatedAt) <= now
  const open = seen.filter((t) => !isDone(t))
  const today = startOf(now)
  const due = project.dueDate ? startOf(project.dueDate) + addDays * DAY : null
  const late = open.filter((t) => t.dueDate && startOf(t.dueDate) < today)
  const people = Math.max(1, (project.members?.length || 0) + 1)
  // speed = tasks finished in the last 14 days; extra people are assumed to work at the team average
  const speed = seen.filter((t) => isDone(t) && +(t.completedAt || t.updatedAt) > now - 14 * DAY).length / 14 * ((people + addPeople) / people)
  const finish = !open.length ? today : speed ? today + Math.ceil(open.length / speed) * DAY : null
  const delay = due && finish ? Math.max(0, Math.round((finish - due) / DAY)) : due && open.length && due < today ? Math.round((today - due) / DAY) : 0
  const load = {}
  open.forEach((t) => { const k = String(t.assignee?._id || t.assignee || ''); if (k) load[k] = (load[k] || 0) + 1 })
  const busiest = Math.max(0, ...Object.values(load)) * people / (people + addPeople)
  const unassigned = open.filter((t) => !t.assignee).length
  const share = (n) => (open.length ? n / open.length : 0)
  const breakdown = [
    { name: 'Overdue tasks', value: Math.round(share(late.length) * 40), max: 40 },
    { name: 'Deadline', value: !open.length ? 0 : due && due < today ? 30 : delay ? Math.min(30, 10 + delay * 2) : due && !speed && due - today < 7 * DAY ? 20 : 0, max: 30 },
    { name: 'Workload', value: Math.round(Math.min(1, busiest / 6) * 12 + share(unassigned) * 8), max: 20 },
    { name: 'High priority open', value: Math.round(share(open.filter((t) => t.priority === 'High').length) * 10), max: 10 },
  ]
  const score = seen.length ? breakdown.reduce((s, b) => s + b.value, 0) : null // no tasks = not enough data, never "safe"
  const reasons = [], actions = []
  const add = (reason, action) => { reasons.push(reason); actions.push(action) }
  if (!seen.length) add('This project has no tasks yet.', 'Add tasks with owners and due dates.')
  if (late.length) add(`${late.length} open task(s) are overdue.`, 'Finish or re-plan the overdue tasks first.')
  if (due && due < today && (open.length || !seen.length)) add('The project deadline has passed.', 'Agree a new deadline or reduce the scope.')
  else if (delay) add(`At the current speed it will be ${delay} day(s) late.`, 'Extend the deadline or move work out of this release.')
  if (busiest > 4) add(`One person has ${Math.round(busiest)} open tasks.`, 'Share the work across the team.')
  if (unassigned) add(`${unassigned} open task(s) have no owner.`, 'Assign an owner to every task.')
  if (open.length && !speed) add('No task was finished in the last 14 days.', 'Check what is blocking the team.')
  if (!project.dueDate) add('The project has no deadline.', 'Set a deadline so delay can be predicted.')
  return {
    score, level: score === null ? 'Not enough data' : score >= 60 ? 'High' : score >= 30 ? 'Medium' : 'Low',
    breakdown, reasons, actions, delay, load: Math.min(100, Math.round(busiest / 6 * 100)), // 6 open tasks = a full plate
    finish: seen.length && finish ? new Date(finish) : null,
    progress: seen.length ? Math.round((seen.length - open.length) / seen.length * 100) : 0,
    critical: [...late, ...open.filter((t) => !late.includes(t) && t.priority === 'High')].slice(0, 5)
      .map((t) => ({ title: t.title, due: t.dueDate, overdue: late.includes(t), assignee: t.assignee?.name || 'No owner' })),
  }
}
module.exports = { assess }
