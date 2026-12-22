// Sorts open tasks into each person's plan. Days are compared as calendar dates (YYYY-MM-DD), so the time of day never shifts a task.
const DAY = 864e5
export const BUCKETS = [
  ['late', 'Overdue'],
  ['today', 'Today'],
  ['tomorrow', 'Tomorrow'],
  ['dayAfter', 'Day after'],
  ['later', 'Later'],
  ['noDate', 'No due date'],
]
export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const daysLeft = (due, today) => Math.round((Date.parse(String(due).slice(0, 10)) - Date.parse(today)) / DAY)
const bucketOf = (n) => (n === null ? 'noDate' : n < 0 ? 'late' : ['today', 'tomorrow', 'dayAfter'][n] || 'later')

export function devPlan(tasks, today = todayKey()) {
  const people = new Map()
  for (const t of tasks) {
    if (t.status === 'Done') continue
    const id = t.assignee?._id || t.assignee?.id || ''
    if (!people.has(id))
      people.set(id, {
        id,
        name: t.assignee?.name || 'Not assigned',
        total: 0,
        last: null,
        late: [],
        today: [],
        tomorrow: [],
        dayAfter: [],
        later: [],
        noDate: [],
      })
    const p = people.get(id),
      left = t.dueDate ? daysLeft(t.dueDate, today) : null
    p.total++
    if (left !== null) p.last = p.last === null ? left : Math.max(p.last, left)
    p[bucketOf(left)].push({ ...t, left })
  }
  for (const p of people.values()) for (const [key] of BUCKETS) p[key].sort((a, b) => a.left - b.left)
  // whoever has the most overdue work comes first; unassigned work is listed last
  return [...people.values()].sort((a, b) => !a.id - !b.id || b.late.length - a.late.length || b.total - a.total)
}
