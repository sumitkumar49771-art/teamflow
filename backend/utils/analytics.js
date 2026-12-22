// Everything on the Analytics screen is worked out here from real task / project / user records. Nothing is estimated or made up:
// if there is no data, the numbers are 0 and the insights say so. All dates are UTC, so the result does not depend on the server's timezone.
const { assess } = require('./risk')

const DAY = 864e5
const STATUSES = ['To Do', 'In Progress', 'Review', 'Done']
const PRIORITIES = ['High', 'Medium', 'Low']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const RANGES = [7, 30, 90]
const GRANULARITIES = ['day', 'week', 'month']

const id = (v) => String(v?._id || v || '')
const ms = (d) => (d ? new Date(d).getTime() : null)
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0)
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const dayStart = (t) => Math.floor(t / DAY) * DAY
const dm = (t) => `${new Date(t).getUTCDate()} ${MON[new Date(t).getUTCMonth()]}`

// when a task was finished (older rows may be Done without a completedAt: fall back to the last time it changed)
const doneAt = (t) => (t.status === 'Done' ? (ms(t.completedAt) ?? ms(t.updatedAt) ?? ms(t.createdAt)) : null)
const openAt = (t, at) => ms(t.createdAt) <= at && (doneAt(t) === null || doneAt(t) > at)
const lateAt = (t, at) => openAt(t, at) && !!t.dueDate && ms(t.dueDate) + DAY <= at // a due date is midnight UTC: late once that whole day is over

const rangeOf = (v) => (RANGES.includes(Number(v)) ? Number(v) : 30)

// the time slices of the trend chart
function slices(granularity, now, days) {
  const today = dayStart(now) + DAY
  const out = []
  if (granularity === 'month') {
    const d = new Date(now)
    for (let i = 5; i >= 0; i--) {
      const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1),
        end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i + 1, 1)
      out.push({ start, end, label: `${MON[new Date(start).getUTCMonth()]} ${String(new Date(start).getUTCFullYear()).slice(2)}` })
    }
  } else if (granularity === 'week') {
    const n = Math.min(13, Math.max(4, Math.ceil(days / 7)))
    for (let i = n; i >= 1; i--) {
      const start = today - i * 7 * DAY
      out.push({ start, end: start + 7 * DAY, label: dm(start) })
    }
  } else {
    const n = Math.min(90, days)
    for (let i = n; i >= 1; i--) {
      const start = today - i * DAY
      out.push({ start, end: start + DAY, label: n <= 14 ? `${DOW[new Date(start).getUTCDay()]} ${new Date(start).getUTCDate()}` : dm(start) })
    }
  }
  return out
}

const inside = (v, a, b) => v !== null && v >= a && v < b

// one calendar month of results, used by "compare monthly performance"
function monthStats(tasks, projects, start, end, label) {
  const made = tasks.filter((t) => inside(ms(t.createdAt), start, end))
  const finished = tasks.filter((t) => inside(doneAt(t), start, end))
  const withDue = finished.filter((t) => t.dueDate)
  const onTime = withDue.filter((t) => doneAt(t) < ms(t.dueDate) + DAY).length
  const days = finished.filter((t) => t.createdAt).map((t) => (doneAt(t) - ms(t.createdAt)) / DAY)
  return {
    label,
    created: made.length,
    completed: finished.length,
    onTimeRate: withDue.length ? pct(onTime, withDue.length) : null,
    avgDays: days.length ? Math.round((10 * days.reduce((a, b) => a + b, 0)) / days.length) / 10 : null,
    projectsCreated: projects.filter((p) => inside(ms(p.createdAt), start, end)).length,
  }
}
const change = (cur, prev) => (cur === null || prev === null ? null : prev === 0 ? (cur === 0 ? 0 : null) : Math.round((100 * (cur - prev)) / prev))

// tasks, projects and users must already be limited to what the signed-in person may see (and to the chosen project / member)
function buildAnalytics({ tasks, projects, users, now = Date.now(), days, granularity, scope = {} }) {
  days = rangeOf(days)
  granularity = GRANULARITIES.includes(granularity) ? granularity : days >= 30 ? 'week' : 'day'
  const since = now - days * DAY,
    prevSince = since - days * DAY
  const name = new Map(users.map((u) => [id(u), u.name]))
  const projName = new Map(projects.map((p) => [id(p), p.name]))
  const done = tasks.filter((t) => t.status === 'Done')

  // ---- the four cards, each with a change since the start of the period and a small history line
  const completedIn = (a, b) => tasks.filter((t) => inside(doneAt(t), a, b)).length
  const openNow = tasks.filter((t) => openAt(t, now)).length,
    lateNow = tasks.filter((t) => lateAt(t, now)).length
  const parts = Array.from({ length: 8 }, (_, i) => ({ a: since + (i * days * DAY) / 8, b: since + ((i + 1) * days * DAY) / 8 }))
  const completedNow = completedIn(since, now + 1),
    completedBefore = completedIn(prevSince, since)
  const card = (value, delta, goodWhenDown, spark) => ({ value, delta, good: goodWhenDown ? delta <= 0 : delta >= 0, spark })
  const cards = {
    projects: card(
      projects.length,
      projects.filter((p) => ms(p.createdAt) >= since).length,
      false,
      parts.map((p) => projects.filter((x) => ms(x.createdAt) < p.b).length)
    ),
    completed: card(
      completedNow,
      completedNow - completedBefore,
      false,
      parts.map((p) => completedIn(p.a, p.b))
    ),
    pending: card(
      openNow,
      openNow - tasks.filter((t) => openAt(t, since)).length,
      true,
      parts.map((p) => tasks.filter((t) => openAt(t, Math.min(p.b, now))).length)
    ),
    overdue: card(
      lateNow,
      lateNow - tasks.filter((t) => lateAt(t, since)).length,
      true,
      parts.map((p) => tasks.filter((t) => lateAt(t, Math.min(p.b, now))).length)
    ),
  }

  // ---- project progress (every task in scope, right now)
  const inProgress = tasks.filter((t) => t.status === 'In Progress' || t.status === 'Review').length
  const notStarted = tasks.filter((t) => t.status === 'To Do').length
  const progress = {
    total: tasks.length,
    completed: done.length,
    inProgress,
    notStarted,
    percent: pct(done.length, tasks.length),
    byProject: projects
      .map((p) => {
        const ts = tasks.filter((t) => id(t.project) === id(p))
        const d = ts.filter((t) => t.status === 'Done').length
        return { id: id(p), name: p.name, total: ts.length, done: d, percent: pct(d, ts.length) }
      })
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
      .slice(0, 6),
  }

  // ---- productivity trend: tasks created vs completed in each slice
  const sl = slices(granularity, now, days)
  const trend = {
    granularity,
    from: sl[0].start,
    to: Math.min(sl[sl.length - 1].end, now),
    points: sl.map((s) => ({
      label: s.label,
      created: tasks.filter((t) => inside(ms(t.createdAt), s.start, s.end)).length,
      completed: tasks.filter((t) => inside(doneAt(t), s.start, s.end)).length,
    })),
  }

  // ---- team performance (credit goes to the assignee)
  const team = users
    .map((u) => {
      const mine = tasks.filter((t) => id(t.assignee) === id(u))
      const d = mine.filter((t) => t.status === 'Done')
      const withDue = d.filter((t) => t.dueDate)
      return {
        id: id(u),
        name: u.name,
        title: u.title || '',
        assigned: mine.length,
        done: d.length,
        completedInPeriod: d.filter((t) => doneAt(t) >= since).length,
        rate: pct(d.length, mine.length),
        overdue: mine.filter((t) => lateAt(t, now)).length,
        onTimeRate: withDue.length ? pct(withDue.filter((t) => doneAt(t) < ms(t.dueDate) + DAY).length, withDue.length) : null,
      }
    })
    .filter((m) => m.assigned > 0 || users.length <= 12)
    .sort((a, b) => b.completedInPeriod - a.completedInPeriod || b.rate - a.rate || a.name.localeCompare(b.name))
    .slice(0, 20)

  // ---- task distribution by priority and by status
  const distribution = {
    byPriority: PRIORITIES.map((p) => ({
      priority: p,
      total: tasks.filter((t) => t.priority === p).length,
      ...Object.fromEntries(STATUSES.map((s) => [s, tasks.filter((t) => t.priority === p && t.status === s).length])),
    })),
    byStatus: STATUSES.map((s) => ({ status: s, total: tasks.filter((t) => t.status === s).length })),
  }

  // ---- this month (so far) against last month
  const d0 = new Date(now),
    thisStart = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1),
    lastStart = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - 1, 1)
  const label = (t) => `${MON[new Date(t).getUTCMonth()]} ${new Date(t).getUTCFullYear()}`
  const cur = monthStats(tasks, projects, thisStart, now + 1, `${label(thisStart)} (so far)`),
    prev = monthStats(tasks, projects, lastStart, thisStart, label(lastStart))
  const compare = {
    current: cur,
    previous: prev,
    change: {
      created: change(cur.created, prev.created),
      completed: change(cur.completed, prev.completed),
      onTimeRate: change(cur.onTimeRate, prev.onTimeRate),
      projectsCreated: change(cur.projectsCreated, prev.projectsCreated),
    },
    months: slices('month', now, days).map((s) => ({
      label: s.label,
      created: tasks.filter((t) => inside(ms(t.createdAt), s.start, s.end)).length,
      completed: tasks.filter((t) => inside(doneAt(t), s.start, s.end)).length,
    })),
  }

  // ---- insights, each one a plain statement about the numbers above
  const insights = []
  const add = (tone, icon, text) => insights.push({ tone, icon, text })
  const who = scope.memberName ? `${scope.memberName}'s` : 'Team'
  if (!tasks.length)
    add('info', 'info', `No tasks${scope.projectName ? ` in ${scope.projectName}` : ''} yet. Create and assign tasks to see productivity analysis.`)
  else {
    if (completedNow || completedBefore) {
      const c = change(completedNow, completedBefore)
      add(
        c === null || c >= 0 ? 'good' : 'warn',
        'trend',
        c === null
          ? `${who} productivity: ${plural(completedNow, 'task')} completed in the last ${days} days, none in the ${days} days before.`
          : `${who} productivity is ${Math.abs(c)}% ${c >= 0 ? 'higher' : 'lower'} than the previous ${days} days (${completedNow} vs ${completedBefore} tasks completed).`
      )
    } else add('info', 'trend', `No tasks were completed in the last ${days} days.`)
    const risky = projects
      .filter((p) => !['Completed', 'Archived'].includes(p.status))
      .map((p) => ({
        p,
        a: assess(
          p,
          tasks.filter((t) => id(t.project) === id(p)),
          { now }
        ),
      }))
      .filter((x) => x.a.level === 'High' && x.a.score != null)
      .sort((a, b) => b.a.score - a.a.score)
    if (risky.length)
      add(
        'warn',
        'risk',
        `${plural(risky.length, 'project')} ${risky.length === 1 ? 'is' : 'are'} at high risk (needs attention): ${risky
          .slice(0, 3)
          .map((x) => `${x.p.name} (${Math.round(x.a.score)}%)`)
          .join(', ')}.`
      )
    else if (projects.length) add('good', 'risk', 'No project is at high risk right now.')
    if (lateNow) {
      const per = new Map()
      tasks.filter((t) => lateAt(t, now)).forEach((t) => per.set(id(t.project), (per.get(id(t.project)) || 0) + 1))
      const [pid, n] = [...per.entries()].sort((a, b) => b[1] - a[1])[0]
      add(
        'warn',
        'overdue',
        `${plural(lateNow, 'task')} ${lateNow === 1 ? 'is' : 'are'} overdue${projName.get(pid) ? `, most of them (${n}) in ${projName.get(pid)}` : ''}.`
      )
    } else if (openNow) add('good', 'overdue', 'Nothing is overdue. All open tasks are within their deadlines.')
    const top = team.find((m) => m.completedInPeriod > 0)
    if (top && !scope.memberName)
      add('good', 'star', `${top.name} completed the most tasks in this period: ${top.completedInPeriod} (${top.rate}% of ${top.assigned} assigned overall).`)
    const busy = team.filter((m) => m.assigned - m.done >= 3).sort((a, b) => b.assigned - b.done - (a.assigned - a.done))[0]
    if (busy && !scope.memberName)
      add(
        'info',
        'load',
        `${busy.name} has the heaviest workload: ${plural(busy.assigned - busy.done, 'open task')}${busy.overdue ? `, ${busy.overdue} overdue` : ''}.`
      )
    const loose = tasks.filter((t) => t.status !== 'Done' && !t.assignee).length
    if (loose && !scope.memberName)
      add('info', 'load', `${plural(loose, 'open task')} ${loose === 1 ? 'has' : 'have'} no assignee, so nobody owns ${loose === 1 ? 'it' : 'them'} yet.`)
    if (!openNow) add('good', 'pace', `All ${plural(tasks.length, 'task')} are completed.`)
    else if (completedNow) {
      const v = completedNow / days
      add(
        'info',
        'pace',
        `At the current pace (${Math.round(v * 10) / 10} tasks per day) the ${plural(openNow, 'open task')} would take about ${plural(Math.max(1, Math.ceil(openNow / v)), 'day')} to finish.`
      )
    }
  }

  // ---- latest events
  const feed = []
  tasks.forEach((t) => {
    if (doneAt(t) !== null) feed.push({ kind: 'done', text: `Task "${t.title}" completed`, by: name.get(id(t.assignee)) || null, at: doneAt(t) })
    feed.push({ kind: 'task', text: `New task "${t.title}" created`, by: name.get(id(t.createdBy)) || null, at: ms(t.createdAt) })
  })
  projects.forEach((p) => feed.push({ kind: 'project', text: `New project "${p.name}" created`, by: name.get(id(p.owner)) || null, at: ms(p.createdAt) }))
  users.forEach((u) => u.createdAt && feed.push({ kind: 'member', text: `Team member ${u.name} joined the team`, by: null, at: ms(u.createdAt) }))
  const recent = feed
    .filter((e) => e.at && e.at <= now)
    .sort((a, b) => b.at - a.at)
    .slice(0, 8)
    .map((e) => ({ ...e, at: new Date(e.at).toISOString() }))

  return {
    meta: { days, granularity, since: new Date(since).toISOString(), until: new Date(now).toISOString(), ...scope },
    cards,
    progress,
    trend,
    team,
    distribution,
    compare,
    insights: insights.slice(0, 6),
    recent,
  }
}

module.exports = { buildAnalytics, rangeOf, RANGES, GRANULARITIES, STATUSES, PRIORITIES }
