// Work-completion analytics. Work is credited to the task's ASSIGNEE: a task counts as
// "completed by X" when X is the assignee and its status is Done.
const DAY = 864e5
// a due date is stored as midnight UTC of that day: the task is late only once the whole day is over (same rule as the screens)
const isOverdue = (t, now = Date.now()) => t.status !== 'Done' && !!t.dueDate && new Date(t.dueDate).getTime() + DAY <= now
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0)
const id = (v) => String(v?._id || v || '')
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

// Automatic verdict for one member, based on completion rate + overdue work.
function verdict(m) {
  if (!m.assigned) return { key: 'idle', label: 'No tasks yet' }
  if (m.completionRate >= 75) return { key: 'great', label: 'Excellent' }
  if (m.completionRate >= 50) return { key: 'good', label: 'On track' }
  if (m.overdue > 0 || (m.completionRate < 25 && m.assigned >= 3)) return { key: 'low', label: 'Needs attention' }
  return { key: 'fair', label: m.done ? 'Making progress' : 'Getting started' }
}

function memberStats(user, tasks, projectNames, now = Date.now()) {
  const uid = id(user)
  const mine = tasks.filter((t) => id(t.assignee) === uid)
  const done = mine.filter((t) => t.status === 'Done')
  const open = mine.length - done.length
  const overdue = mine.filter((t) => isOverdue(t, now)).length
  const dueDone = done.filter((t) => t.dueDate && t.completedAt)
  const onTime = dueDone.filter((t) => new Date(t.completedAt) < new Date(t.dueDate).getTime() + DAY).length
  const timed = done.filter((t) => t.completedAt && t.createdAt)
  const avgDays = timed.length
    ? Math.round((10 * timed.reduce((a, t) => a + (new Date(t.completedAt) - new Date(t.createdAt)) / DAY, 0)) / timed.length) / 10
    : null
  const groups = new Map()
  mine.forEach((t) => {
    const k = id(t.project) || 'none'
    const g = groups.get(k) || { id: k, name: projectNames.get(k) || 'No project', total: 0, done: 0 }
    g.total++
    if (t.status === 'Done') g.done++
    groups.set(k, g)
  })
  const byProject = [...groups.values()].map((g) => ({ ...g, rate: pct(g.done, g.total) })).sort((a, b) => b.total - a.total)
  const real = byProject.filter((g) => g.id !== 'none')
  const stats = {
    id: uid,
    name: user.name,
    email: user.email,
    access: user.role,
    title: user.title,
    assigned: mine.length,
    done: done.length,
    open,
    overdue,
    completionRate: pct(done.length, mine.length),
    onTimeRate: dueDone.length ? pct(onTime, dueDone.length) : null,
    last7: done.filter((t) => t.completedAt && now - new Date(t.completedAt) <= 7 * DAY).length,
    avgDays,
    byProject,
    projectsTotal: real.length,
    projectsDone: real.filter((g) => g.done === g.total).length,
    lastDoneAt: done.reduce((m, t) => (t.completedAt && (!m || new Date(t.completedAt) > m) ? new Date(t.completedAt) : m), null),
  }
  stats.verdict = verdict(stats)
  return stats
}

function buildPerformance(users, tasks, projects, now = Date.now()) {
  const names = new Map(projects.map((p) => [id(p), p.name]))

  const dup = users.reduce((m, u) => m.set(u.name, (m.get(u.name) || 0) + 1), new Map())
  const members = users
    .map((u) => ({ ...memberStats(u, tasks, names, now), display: dup.get(u.name) > 1 ? `${u.name} (${u.email})` : u.name }))
    .sort((a, b) => b.done - a.done || b.completionRate - a.completionRate || a.name.localeCompare(b.name))
  const userName = new Map(members.map((m) => [m.id, m.display]))
  const done = tasks.filter((t) => t.status === 'Done')
  const completionRate = pct(done.length, tasks.length)

  const week = (ago) => done.filter((t) => t.completedAt && Math.floor((now - new Date(t.completedAt)) / (7 * DAY)) === ago).length
  const thisWk = week(0),
    lastWk = week(1)
  const unassigned = tasks.filter((t) => !t.assignee).length
  const insights = []
  const add = (tone, text) => insights.push({ tone, text })

  add(
    tasks.length && completionRate >= 50 ? 'good' : 'info',
    tasks.length
      ? `The workspace has completed ${completionRate}% of its work (${done.length} of ${plural(tasks.length, 'task')}).`
      : 'No tasks exist yet. Create tasks and assign them to see completion analysis.'
  )
  const top = members.find((m) => m.done > 0)
  if (top) add('good', `${top.display} leads with ${plural(top.done, 'completed task')} (${top.completionRate}% of ${top.assigned} assigned).`)
  const fastest = members.filter((m) => m.onTimeRate !== null && m.done >= 2).sort((a, b) => b.onTimeRate - a.onTimeRate)[0]
  if (fastest && fastest.onTimeRate >= 80) add('good', `${fastest.display} delivers ${fastest.onTimeRate}% of tasks on or before the due date.`)
  members
    .filter((m) => m.overdue > 0)
    .sort((a, b) => b.overdue - a.overdue)
    .slice(0, 2)
    .forEach((m) => add('warn', `${m.display} has ${plural(m.overdue, 'overdue task')}. A quick check-in could help.`))
  members
    .filter((m) => m.open >= 2 && m.done === 0 && m.overdue === 0)
    .slice(0, 2)
    .forEach((m) => add('warn', `${m.display} has ${m.open} open tasks and hasn't completed any yet.`))
  const idle = members.filter((m) => m.assigned === 0)
  if (idle.length && tasks.length)
    add(
      'info',
      `${idle
        .slice(0, 3)
        .map((m) => m.display)
        .join(
          ', '
        )}${idle.length > 3 ? ` and ${idle.length - 3} more` : ''} ${idle.length === 1 ? 'has' : 'have'} no tasks assigned, so there is spare capacity.`
    )
  if (thisWk || lastWk) {
    const d = thisWk - lastWk
    add(
      d >= 0 ? 'good' : 'warn',
      d === 0
        ? `Completions are steady at ${plural(thisWk, 'task')} this week, same as last week.`
        : `Completions are ${d > 0 ? 'up' : 'down'} by ${Math.abs(d)} vs last week (${thisWk} now, ${lastWk} before).`
    )
  }
  if (unassigned)
    add(
      'info',
      `${plural(unassigned, 'task')} ${unassigned === 1 ? 'has' : 'have'} no assignee, so no one gets credit for ${unassigned === 1 ? 'it' : 'them'} yet.`
    )

  const recent = done
    .filter((t) => t.completedAt)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
    .slice(0, 8)
    .map((t) => ({ id: id(t), title: t.title, by: userName.get(id(t.assignee)) || null, project: names.get(id(t.project)) || null, at: t.completedAt }))
  return { members, insights: insights.slice(0, 7), completionRate, recent }
}

// Short, friendly messages for a member looking at their own progress.
function personalInsights(m, teamRate) {
  const out = []
  if (!m.assigned) return [{ tone: 'info', text: 'No tasks are assigned to you yet. Once you get some, your progress shows up here.' }]
  out.push({ tone: m.completionRate >= 50 ? 'good' : 'info', text: `You have completed ${m.completionRate}% of your work (${m.done} of ${m.assigned} tasks).` })
  if (m.overdue)
    out.push({
      tone: 'warn',
      text: `${plural(m.overdue, 'task')} ${m.overdue === 1 ? 'is' : 'are'} overdue. Finishing ${m.overdue === 1 ? 'it' : 'them'} first will lift your score the most.`,
    })
  else if (m.open) out.push({ tone: 'good', text: 'Nothing overdue. You are on schedule.' })
  if (m.assigned && m.completionRate !== teamRate)
    out.push({
      tone: 'info',
      text: `Team average is ${teamRate}%, so you are ${m.completionRate > teamRate ? 'ahead of' : 'behind'} it by ${Math.abs(m.completionRate - teamRate)} points.`,
    })
  if (m.onTimeRate !== null) out.push({ tone: m.onTimeRate >= 80 ? 'good' : 'info', text: `${m.onTimeRate}% of your finished tasks were delivered on time.` })
  return out.slice(0, 4)
}

module.exports = { buildPerformance, memberStats, personalInsights, verdict, isOverdue }
