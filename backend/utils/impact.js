// What happens to the plan if one task changes. Every number comes from these rules, never from the AI.
const { assess } = require('./risk')
const DAY = 864e5
const id = (x) => String(x?._id || x || '')
const floor = (d) => Math.floor(+new Date(d) / DAY) * DAY

function analyze(project, tasks, taskId, { type, value }, now = Date.now()) {
  const today = floor(now)
  const open = new Map(tasks.filter((t) => t.status !== 'Done').map((t) => [id(t), t]))
  const target = open.get(taskId)
  const load = (u) => [...open.values()].filter((t) => u && id(t.assignee) === u && id(t) !== taskId).length
  const own = {}, edits = {}
  if (type === 'delay') { own[taskId] = +value; edits[taskId] = { dueDate: new Date(floor(target.dueDate || today) + value * DAY) } }
  if (type === 'priority') {
    edits[taskId] = { priority: value }
    // High: the same person's other work waits 1 day. Low: this task waits 2 days.
    if (value === 'Low') own[taskId] = 2
    else for (const t of open.values()) if (id(t) !== taskId && t.priority !== 'High' && target.assignee && id(t.assignee) === id(target.assignee)) own[id(t)] = 1
  }
  if (type === 'reassign') { own[taskId] = Math.min(5, Math.max(0, load(value) - load(id(target.assignee)))); edits[taskId] = { assignee: value } }

  // planned finish: the due date (overdue = today); no due date = project deadline, or one week from now
  const base = (t) => Math.max(today, floor(t.dueDate || project.dueDate || today + 7 * DAY))
  const deps = (t) => (t.dependsOn || []).map((d) => open.get(id(d))).filter(Boolean)
  const memo = {}
  // a task moves if it is changed itself, or if something it waits for moves past it
  const after = (t) => (memo[id(t)] ??= Math.max(base(t) + (own[id(t)] || 0) * DAY, ...deps(t).filter((d) => after(d) > base(d)).map((d) => after(d) + DAY)))

  const down = new Set([taskId])
  for (let grew = true; grew;) { grew = false; for (const [k, t] of open) if (!down.has(k) && deps(t).some((d) => down.has(id(d)))) { down.add(k); grew = true } }
  const affected = [...open.values()].filter((t) => id(t) !== taskId && (down.has(id(t)) || after(t) > base(t)))
  const deadline = project.dueDate ? floor(project.dueDate) : null
  const end = Math.max(deadline ?? 0, ...[...open.values()].map(base))
  const delay = Math.max(0, Math.round((Math.max(...[...open.values()].map(after)) - end) / DAY))
  const risk = (list) => { const r = assess(project, list, { now }); return { score: r.score, level: r.level } }
  const done = tasks.length - open.size
  const pct = (finish, at) => Math.round((done + [...open.values()].filter((t) => finish(t) <= at).length) / tasks.length * 100)
  const row = (t) => ({ id: id(t), title: t.title, assignee: t.assignee?.name || 'No owner', from: new Date(base(t)), to: new Date(after(t)), moved: after(t) > base(t), atRisk: after(t) > base(t) || (!!deadline && after(t) > deadline), waitsFor: deps(t).filter((d) => down.has(id(d))).map((d) => d.title) })
  const people = new Map([target, ...affected].filter((t) => t.assignee?.name).map((t) => [id(t.assignee), t.assignee.name]))
  return {
    target: row(target), affected: affected.map(row), graph: [...down].filter((k) => k !== taskId).map((k) => row(open.get(k))),
    delay, hasDeadline: !!deadline, people: [...people].map(([k, name]) => ({ id: k, name })), newOwner: type === 'reassign' ? value : null,
    riskBefore: risk(tasks), riskAfter: risk(tasks.map((t) => ({ ...t, ...edits[id(t)], dueDate: open.has(id(t)) && after(t) > base(t) ? new Date(after(t)) : edits[id(t)]?.dueDate || t.dueDate }))),
    forecast: Array.from({ length: 7 }, (_, i) => { const at = today + i * DAY; return { date: new Date(at).toISOString().slice(5, 10), current: pct(base, at), after: pct(after, at) } }),
  }
}

// would making taskId wait for these tasks create a circle?
function loops(tasks, taskId, dependsOn) {
  const by = new Map(tasks.map((t) => [id(t), t]))
  const seen = new Set(), todo = [...dependsOn]
  while (todo.length) {
    const k = id(todo.pop())
    if (k === taskId) return true
    if (!seen.has(k)) { seen.add(k); todo.push(...(by.get(k)?.dependsOn || [])) }
  }
  return false
}
module.exports = { analyze, loops }
