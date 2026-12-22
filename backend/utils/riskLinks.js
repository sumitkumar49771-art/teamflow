// Connects the Risk Predictor to the rest of TeamFlow:
//  - Company Brain: approved notes and decisions that speak about the same problems (the "possible solutions")
//  - AI Impact Analyzer: what happens to the whole project if one critical task slips (rule-based, same engine as /impact)
const Knowledge = require('../models/Knowledge')
const { analyze } = require('./impact')

const TOPICS = {
  deadline: ['deadline', 'delay', 'extension', 'schedule', 'timeline'],
  resource: ['resource', 'capacity', 'hiring', 'staffing', 'contractor'],
  dependencies: ['dependency', 'dependencies', 'blocked', 'blocker', 'handover'],
  scope: ['scope', 'requirement', 'change request', 'freeze'],
  workload: ['workload', 'overtime', 'balance', 'burnout'],
}

const snippet = (text, words) => {
  const flat = String(text).replace(/\s+/g, ' '),
    low = flat.toLowerCase()
  const at = Math.max(0, Math.min(...words.map((w) => low.indexOf(w)).filter((i) => i >= 0), flat.length) - 40)
  return `${at ? '…' : ''}${flat.slice(at, at + 160).trim()}${flat.length > at + 160 ? '…' : ''}`
}

// For each of the top risk factors (40 or more), the notes that match its topic best. A note is listed once.
function matchNotes(notes, factors) {
  const out = []
  for (const f of factors.filter((x) => x.value >= 40).slice(0, 3)) {
    const words = TOPICS[f.key] || []
    const hits = notes
      .map((n) => {
        const title = n.title.toLowerCase(),
          text = String(n.text).toLowerCase()
        return { n, score: words.reduce((s, w) => s + (title.includes(w) ? 2 : 0) + (text.includes(w) ? 1 : 0), 0) }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
    for (const { n } of hits)
      if (!out.some((o) => o.id === String(n._id)))
        out.push({ factor: f.key, factorName: f.name, id: String(n._id), title: n.title, kind: n.kind, snippet: snippet(n.text, words) })
  }
  return out
}

const brainHints = async (project, factors) =>
  matchNotes(
    await Knowledge.find({ status: 'approved', project: { $in: [project._id, null] } })
      .select('title text kind')
      .sort('-createdAt')
      .limit(100)
      .lean(),
    factors
  )

// The three tasks that matter most (overdue first, then high priority): "what if this one slips a week?"
function impactHints(project, tasks, now = Date.now()) {
  const today = new Date(now).setHours(0, 0, 0, 0)
  const rank = (t) => (t.dueDate && +new Date(t.dueDate) < today ? 0 : t.priority === 'High' ? 1 : 2)
  return tasks
    .filter((t) => t.status !== 'Done' && rank(t) < 2)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 3)
    .map((t) => {
      try {
        const r = analyze(project, tasks, String(t._id), { type: 'delay', value: 7 }, now)
        return {
          taskId: String(t._id),
          title: t.title,
          overdue: rank(t) === 0,
          slip: 7,
          projectDelay: r.delay,
          affected: r.affected.length,
          riskBefore: r.riskBefore.score,
          riskAfter: r.riskAfter.score,
        }
      } catch {
        return null
      }
    })
    .filter(Boolean)
}

module.exports = { matchNotes, brainHints, impactHints }
