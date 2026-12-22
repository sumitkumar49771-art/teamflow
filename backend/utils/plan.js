// Rule-based "what should I do first" ranking. Used directly when AI is off,
// and as the safety net when the AI reply can't be parsed.
const DAY = 864e5
const startOfDay = (d) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x.getTime()
}

function score(t, now) {
  let s = 0,
    why = []
  if (t.dueDate) {
    const days = Math.round((startOfDay(t.dueDate) - startOfDay(now)) / DAY)
    if (days < 0) {
      s += 100 + Math.min(-days, 30)
      why.push(`${-days} day${days === -1 ? '' : 's'} overdue`)
    } else if (days === 0) {
      s += 60
      why.push('due today')
    } else if (days <= 3) {
      s += 30 - days
      why.push(`due in ${days} day${days === 1 ? '' : 's'}`)
    }
  }
  if (t.priority === 'High') {
    s += 25
    why.push('high priority')
  } else if (t.priority === 'Medium') s += 10
  if (t.status === 'In Progress') {
    s += 8
    why.push('already started')
  } else if (t.status === 'Review') {
    s += 5
    why.push('waiting in review')
  }
  return { s, why: why.length ? why.join(', ') : 'no deadline pressure, good for a quiet slot' }
}

function rulePlan(tasks, now = Date.now(), n = 5) {
  return tasks
    .filter((t) => t.status !== 'Done')
    .map((t) => ({ t, ...score(t, now) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map(({ t, why }) => ({ id: String(t._id), title: t.title, priority: t.priority, due: t.dueDate || null, why: why[0].toUpperCase() + why.slice(1) }))
}

module.exports = { rulePlan }
