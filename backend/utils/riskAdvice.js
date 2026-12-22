// Recommendations for the Risk Predictor page. Same rule as utils/risk.js: nothing is guessed.
// An item exists only when its condition is really found in the tasks, and every item carries a "why" line with the numbers behind it.
const DAY = 864e5
const startOf = (t) => new Date(t).setHours(0, 0, 0, 0)
const id = (x) => String(x?._id || x || '')
const SOON = 3 // days: a task due within this many days counts as "critical deadline"
const MIN_OPEN = 4 // a person needs at least this many open tasks to be called overloaded
const TIMES = 1.5 // ...and at least this many times the team average
const RISE = 15 // early warning: the score went up by this many points or more since a week ago
const rank = { High: 0, Medium: 1, Low: 2 }

function recommend(project, tasks, { now = Date.now(), team = [] } = {}) {
  const today = startOf(now)
  const seen = tasks.filter((t) => +t.createdAt <= now)
  const open = seen.filter((t) => !(t.status === 'Done' && +(t.completedAt || t.updatedAt) <= now))
  const byId = new Map(open.map((t) => [id(t), t]))
  const due = (t) => (t.dueDate ? startOf(t.dueDate) : null)
  const late = (t) => due(t) !== null && due(t) < today
  const names = new Map(team.map((p) => [id(p), p.name]))
  const who = (t) => (t.assignee ? t.assignee.name || names.get(id(t.assignee)) || 'Team member' : 'No owner')
  const card = (t, extra) => ({ id: id(t), title: t.title, assignee: who(t), due: t.dueDate || null, priority: t.priority || 'Medium', ...extra })
  const byDue = (a, b) => (due(a) ?? Infinity) - (due(b) ?? Infinity) || (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1)

  // 1. critical deadlines: open tasks that are overdue or due within the next few days
  const soon = open.filter((t) => due(t) !== null && due(t) <= today + SOON * DAY).sort(byDue)
  const deadline = {
    total: soon.length,
    items: soon.slice(0, 5).map((t) => {
      const d = Math.round((due(t) - today) / DAY)
      return card(t, { overdue: d < 0, why: d < 0 ? `${-d} day(s) overdue` : d === 0 ? 'Due today' : `Due in ${d} day(s)` })
    }),
  }

  // 2. blockers: an overdue task that other open tasks are waiting for (counted through the whole chain)
  const waiting = new Map() // task id -> the open tasks that wait for it directly
  for (const t of open) for (const d of t.dependsOn || []) if (byId.has(id(d))) waiting.set(id(d), [...(waiting.get(id(d)) || []), id(t)])
  const chain = (k) => {
    const out = new Set()
    const walk = (x) => {
      for (const n of waiting.get(x) || [])
        if (!out.has(n)) {
          out.add(n)
          walk(n)
        }
    }
    walk(k)
    out.delete(k)
    return [...out]
  }
  const blockers = open
    .filter(late)
    .map((t) => ({ t, down: chain(id(t)) }))
    .filter((x) => x.down.length)
    .sort((a, b) => b.down.length - a.down.length)
    .map(({ t, down }) => {
      const titles = down.slice(0, 3).map((k) => byId.get(k).title)
      return card(t, { blocks: down.length, why: `${down.length} open task(s) wait for it: ${titles.join(', ')}${down.length > 3 ? '…' : ''}.` })
    })

  // 3. overloaded people: far above the team average, with tasks that have not started yet suggested for a less busy teammate
  const people = new Map(team.map((p) => [id(p), p.name]))
  for (const t of open) if (t.assignee && !people.has(id(t.assignee))) people.set(id(t.assignee), who(t))
  const load = new Map([...people.keys()].map((k) => [k, 0]))
  for (const t of open) if (t.assignee) load.set(id(t.assignee), load.get(id(t.assignee)) + 1)
  const average = people.size ? [...load.values()].reduce((s, n) => s + n, 0) / people.size : 0
  const sim = new Map(load)
  const overloaded =
    people.size < 2
      ? []
      : [...load]
          .filter(([, n]) => n >= MIN_OPEN && n >= TIMES * average)
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => {
            const move = []
            const movable = open.filter((t) => id(t.assignee) === k && t.status === 'To Do').sort(byDue)
            for (const t of movable.slice(0, Math.max(0, Math.min(3, n - Math.ceil(average))))) {
              const [to] = [...sim].filter(([p]) => p !== k).sort((a, b) => a[1] - b[1])[0] || []
              if (!to || sim.get(to) + 2 > sim.get(k)) break // moving it must really even things out
              sim.set(k, sim.get(k) - 1)
              sim.set(to, sim.get(to) + 1)
              move.push({ taskId: id(t), title: t.title, to: { id: to, name: people.get(to) }, toOpen: sim.get(to) })
            }
            return {
              id: k,
              name: people.get(k),
              open: n,
              average: Math.round(average * 10) / 10,
              why: `${people.get(k)} has ${n} open task(s); the team average is ${average.toFixed(1)}.`,
              move,
            }
          })

  // 4. affected tasks: every open task that adds to the risk, with the reason(s)
  const lateIds = new Set(open.filter(late).map(id))
  const affected = open
    .map((t) => {
      const flags = [],
        blocked = (t.dependsOn || []).some((d) => lateIds.has(id(d)))
      let points = 0
      if (late(t)) {
        flags.push('Overdue')
        points += 3
      } else if (due(t) !== null && due(t) <= today + SOON * DAY) {
        flags.push('Due soon')
        points += 2
      }
      if (blocked) {
        flags.push('Waits for an overdue task')
        points += 2
      }
      if (!t.assignee) {
        flags.push('No owner')
        points += 1
      }
      if (points && t.priority === 'High') {
        flags.push('High priority')
        points += 1
      }
      return { t, flags, points }
    })
    .filter((x) => x.points)
    .sort((a, b) => b.points - a.points || byDue(a.t, b.t))
  return {
    deadline,
    blockers,
    overloaded,
    affected: { total: affected.length, items: affected.slice(0, 8).map(({ t, flags }) => card(t, { flags })) },
    any: !!(deadline.total || blockers.length || overloaded.length),
  }
}

// Early warning: "the risk rose a lot since about a week ago". prev is the saved risk row of that day (null when none was saved).
function rise(score, level, prev) {
  if (score === null || score === undefined || !prev || prev.score === null || prev.score === undefined || level === 'Low') return null
  const by = score - prev.score
  return by >= RISE ? { from: prev.score, to: score, by } : null
}

// One saved risk record as a row of the Risk History table. A day with no score has no delay either (the saved 0 would be a guess).
const FACTOR = {
  deadline: 'Deadline Pressure',
  resource: 'Resource Shortage',
  dependencies: 'Task Dependencies',
  scope: 'Scope Changes',
  workload: 'Team Workload',
}
function historyRow(r) {
  const top = Object.entries(r.factors || {}).sort((a, b) => b[1] - a[1])[0]
  const scored = r.score !== null && r.score !== undefined
  return {
    date: new Date(r.day).toISOString().slice(0, 10),
    score: scored ? r.score : null,
    success: r.success ?? null,
    level: r.level || null,
    delay: scored ? (r.delay ?? null) : null,
    open: r.open ?? null,
    top: scored && top && top[1] > 0 ? { name: FACTOR[top[0]] || top[0], value: top[1] } : null,
  }
}

module.exports = { recommend, rise, historyRow, RISE, SOON, MIN_OPEN, TIMES }
