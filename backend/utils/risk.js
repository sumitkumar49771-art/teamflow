// Explainable risk score from real task data. No guesses: every point has a reason.
const DAY = 864e5
const startOf = (t) => new Date(t).setHours(0, 0, 0, 0)
const PLATE = 6 // open tasks that make one person's plate "full"
// chance that a normal variable is below x (standard normal curve), used for the on-time chance
const phi = (x) => {
  const t = 1 / (1 + 0.2316419 * Math.abs(x)),
    p = 0.3989423 * Math.exp((-x * x) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return x > 0 ? 1 - p : p
}

function assess(project, tasks, { now = Date.now(), addPeople = 0, addDays = 0 } = {}) {
  const seen = tasks.filter((t) => +t.createdAt <= now)
  const isDone = (t) => t.status === 'Done' && +(t.completedAt || t.updatedAt) <= now
  const open = seen.filter((t) => !isDone(t))
  const today = startOf(now)
  const due = project.dueDate ? startOf(project.dueDate) + addDays * DAY : null
  const late = open.filter((t) => t.dueDate && startOf(t.dueDate) < today)
  const people = Math.max(1, (project.members?.length || 0) + 1)
  // speed = tasks finished in the last 14 days; extra people are assumed to work at the team average
  const speed = (seen.filter((t) => isDone(t) && +(t.completedAt || t.updatedAt) > now - 14 * DAY).length / 14) * ((people + addPeople) / people)
  const finish = !open.length ? today : speed ? today + Math.ceil(open.length / speed) * DAY : null
  const delay = due && finish ? Math.max(0, Math.round((finish - due) / DAY)) : due && open.length && due < today ? Math.round((today - due) / DAY) : 0
  const load = {}
  open.forEach((t) => {
    const k = String(t.assignee?._id || t.assignee || '')
    if (k) load[k] = (load[k] || 0) + 1
  })
  const busiest = (Math.max(0, ...Object.values(load)) * people) / (people + addPeople)
  const unassigned = open.filter((t) => !t.assignee).length
  const share = (n) => (open.length ? n / open.length : 0)
  const breakdown = [
    { name: 'Overdue tasks', value: Math.round(share(late.length) * 40), max: 40 },
    {
      name: 'Deadline',
      value: !open.length ? 0 : due && due < today ? 30 : delay ? Math.min(30, 10 + delay * 2) : due && !speed && due - today < 7 * DAY ? 20 : 0,
      max: 30,
    },
    { name: 'Workload', value: Math.round(Math.min(1, busiest / 6) * 12 + share(unassigned) * 8), max: 20 },
    { name: 'High priority open', value: Math.round(share(open.filter((t) => t.priority === 'High').length) * 10), max: 10 },
  ]
  // The five factors shown on the Risk Predictor page, each 0-100 (100 = worst). Every number has a detail sentence that explains it.
  const recentDone = seen.filter((t) => isDone(t) && +(t.completedAt || t.updatedAt) > now - 14 * DAY).length
  const crew = people + addPeople
  const left = due ? Math.round((due - today) / DAY) : null
  const required = open.length / Math.max(1, left || 1)
  const demand = Math.round((open.length / (crew * PLATE)) * 100) // 100 = everyone has a full plate
  const key = (d) => String(d?._id || d)
  const openIds = new Set(open.map(key)),
    lateIds = new Set(late.map(key))
  const blocked = open.filter((t) => (t.dependsOn || []).some((d) => openIds.has(key(d))))
  const blockedLate = blocked.filter((t) => t.dependsOn.some((d) => lateIds.has(key(d))))
  const born = project.createdAt ? +project.createdAt : null
  const added = born ? seen.filter((t) => +t.createdAt > born + 7 * DAY && +t.createdAt > now - 14 * DAY).length : 0 // tasks added after the first week, in the last 14 days
  const factors = !seen.length
    ? []
    : [
        {
          key: 'deadline',
          name: 'Deadline Pressure',
          value: !open.length || !due ? 0 : due < today ? 100 : !speed ? (left <= 14 ? 90 : 60) : Math.min(100, Math.round((50 * required) / speed)),
          detail: !due
            ? 'The project has no deadline.'
            : !open.length
              ? 'No open tasks.'
              : due < today
                ? 'The deadline has passed and work is still open.'
                : `${open.length} open task(s), ${left} day(s) left: the team needs ${required.toFixed(1)} tasks/day and finishes ${speed.toFixed(1)}.`,
        },
        {
          key: 'resource',
          name: 'Resource Shortage',
          value: Math.min(100, demand),
          detail: `${open.length} open task(s) for ${crew} ${crew === 1 ? 'person' : 'people'}: ${demand}% of capacity (capacity = ${PLATE} open tasks each).`,
        },
        {
          key: 'dependencies',
          name: 'Task Dependencies',
          value: Math.min(100, Math.round(share(blocked.length) * 60 + share(blockedLate.length) * 40)),
          detail: `${blocked.length} open task(s) wait for another open task${blockedLate.length ? `, ${blockedLate.length} of them for an overdue one` : ''}.`,
        },
        {
          key: 'scope',
          name: 'Scope Changes',
          value: Math.min(100, Math.round((added / seen.length) * 200)),
          detail: `${added} task(s) were added in the last 14 days, after the first week of the project.`,
        },
        {
          key: 'workload',
          name: 'Team Workload',
          value: Math.min(100, Math.round((busiest / PLATE) * 100)),
          detail: `The busiest member has ${Math.round(busiest)} open task(s) (${PLATE} = a full plate).`,
        },
      ].sort((a, b) => b.value - a.value)
  // On-time chance: the gap between the forecast finish and the deadline, measured against how uncertain the forecast is.
  // The fewer tasks were finished lately, the wider the uncertainty (spread, in days).
  const spread = recentDone >= 8 ? 2 : recentDone >= 3 ? 3 : 5
  const success =
    !seen.length || !due
      ? null
      : !open.length
        ? 100
        : due < today
          ? 0
          : finish === null
            ? null
            : Math.min(99, Math.max(1, Math.round(phi((due - finish) / DAY / spread) * 100)))
  const score = seen.length ? breakdown.reduce((s, b) => s + b.value, 0) : null // no tasks = not enough data, never "safe"
  const reasons = [],
    actions = []
  const add = (reason, action) => {
    reasons.push(reason)
    actions.push(action)
  }
  if (!seen.length) add('This project has no tasks yet.', 'Add tasks with owners and due dates.')
  if (late.length) add(`${late.length} open task(s) are overdue.`, 'Finish or re-plan the overdue tasks first.')
  if (due && due < today && (open.length || !seen.length)) add('The project deadline has passed.', 'Agree a new deadline or reduce the scope.')
  else if (delay) add(`At the current speed it will be ${delay} day(s) late.`, 'Extend the deadline or move work out of this release.')
  if (busiest > 4) add(`One person has ${Math.round(busiest)} open tasks.`, 'Share the work across the team.')
  if (unassigned) add(`${unassigned} open task(s) have no owner.`, 'Assign an owner to every task.')
  if (open.length && !speed) add('No task was finished in the last 14 days.', 'Check what is blocking the team.')
  if (!project.dueDate) add('The project has no deadline.', 'Set a deadline so delay can be predicted.')
  return {
    score,
    level: score === null ? 'Not enough data' : score >= 60 ? 'High' : score >= 30 ? 'Medium' : 'Low',
    breakdown,
    factors,
    success,
    spread,
    delayRange: finish && due ? [Math.max(0, delay - spread), delay + spread] : null,
    stats: { tasks: seen.length, open: open.length, doneRecent: recentDone, people: crew, demand },
    reasons,
    actions,
    delay,
    load: Math.min(100, Math.round((busiest / 6) * 100)), // 6 open tasks = a full plate
    finish: seen.length && finish ? new Date(finish) : null,
    progress: seen.length ? Math.round(((seen.length - open.length) / seen.length) * 100) : 0,
    critical: [...late, ...open.filter((t) => !late.includes(t) && t.priority === 'High')]
      .slice(0, 5)
      .map((t) => ({ id: String(t._id || ''), title: t.title, due: t.dueDate, overdue: late.includes(t), assignee: t.assignee?.name || 'No owner' })),
  }
}
// "What should we fix first?": each step is applied to a copy of the tasks and scored again, so the numbers are never guessed
function fixPlan(project, tasks, { now = Date.now() } = {}) {
  const base = assess(project, tasks, { now }).score
  if (!base) return []
  const today = startOf(now)
  const open = (t) => t.status !== 'Done'
  const late = (t) => open(t) && t.dueDate && startOf(t.dueDate) < today
  const people = [project.owner, ...(project.members || [])].filter(Boolean).map((p) => String(p._id || p))
  const plain = (t) => (t.toObject ? t.toObject() : t)
  const steps = []
  const step = (label, count, change) => {
    if (!count) return
    let n = 0
    const score = assess(
      project,
      tasks.map((t) => change(plain(t), () => n++)),
      { now }
    ).score
    if (score < base) steps.push({ label, score, drop: base - score })
  }
  const lateCount = tasks.filter(late).length,
    ownerless = tasks.filter((t) => open(t) && !t.assignee).length
  step(`Finish the ${lateCount} overdue task(s)`, lateCount, (t) => (late(t) ? { ...t, status: 'Done', completedAt: new Date(now) } : t))
  step(`Give the overdue task(s) a new date next week`, lateCount, (t) => (late(t) ? { ...t, dueDate: new Date(now + 7 * DAY) } : t))
  step(`Give ${ownerless} task(s) an owner`, people.length && ownerless, (t, next) =>
    open(t) && !t.assignee ? { ...t, assignee: people[next() % people.length] } : t
  )
  if (project.dueDate) {
    const moved = assess(project, tasks, { now, addDays: 14 }).score
    if (moved < base) steps.push({ label: 'Move the project deadline by 14 days', score: moved, drop: base - moved })
  }
  return steps.sort((a, b) => b.drop - a.drop)
}

// How far the prediction can be trusted. savedDays = days of saved risk records for this project (last 90 days).
// Each of the three signals scores 0-2; the reasons are shown to the person so a weak prediction is never presented as solid.
// Less than 7 days of saved records is always Low (the trend cannot be checked yet); High needs 21 days or more.
function confidence(a, savedDays) {
  const pts = (n, hi, mid) => (n >= hi ? 2 : n >= mid ? 1 : 0)
  const parts = [
    [pts(savedDays, 21, 7), `Only ${savedDays} day(s) of saved risk records exist (21 or more give a reliable trend).`],
    [pts(a.stats.tasks, 15, 5), `The project has only ${a.stats.tasks} task(s) (15 or more give a reliable forecast).`],
    [pts(a.stats.doneRecent, 5, 2), `Only ${a.stats.doneRecent} task(s) were finished in the last 14 days, so the team speed is a rough guess.`],
  ]
  const total = a.score === null ? 0 : parts.reduce((s, [p]) => s + p, 0)
  return {
    level: savedDays < 7 || total < 3 ? 'Low' : total >= 5 && savedDays >= 21 ? 'High' : 'Medium',
    reasons: parts.filter(([p]) => p < 2).map(([, r]) => r),
  }
}
module.exports = { assess, fixPlan, confidence, PLATE }
