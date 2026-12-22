// Suspicious activity, found only from saved audit rows: repeated failed logins from one address, or one person deleting many things in a short time.
// One place for the rules: the Audit Trail page (admins) and the automatic admin alert (services/alerts.js) both use it.
const AuditLog = require('../models/AuditLog')

// The window slides with each row. Fixed clock blocks (:00, :15, :30...) would split a burst that crosses a boundary and miss it.
// Returns one item per incident: rows that reach the limit, less than one window apart, belong to the same incident.
async function burstsOf(match, by, extra, minutes, limit) {
  const rows = await AuditLog.aggregate([{ $match: match },
    { $setWindowFields: { partitionBy: by, sortBy: { at: 1 }, output: {
      n: { $sum: 1, window: { range: [-minutes, 0], unit: 'minute' } },
      extra: { $addToSet: extra, window: { range: [-minutes, 0], unit: 'minute' } } } } },
    { $match: { n: { $gte: limit } } }, { $project: { _id: 0, id: by, at: 1, n: 1, extra: 1 } }, { $sort: { at: 1 } }])
  const open = new Map(), all = []
  for (const r of rows) {
    const k = String(r.id)
    let c = open.get(k)
    if (!c || r.at - c.last > minutes * 6e4) { c = { id: r.id, n: 0, extra: new Set() }; open.set(k, c); all.push(c) }
    c.last = r.at; c.n = Math.max(c.n, r.n); r.extra.forEach((x) => c.extra.add(x))
  }
  return all.sort((a, b) => b.last - a.last).slice(0, 10)
}

// `key` is stable for the same incident (it does not contain the counts), so an alert can be recognised and not repeated.
async function detect(since) {
  const [bursts, deletes] = await Promise.all([
    burstsOf({ action: 'Failed login', at: { $gte: since } }, '$ip', '$userName', 15, 5),
    burstsOf({ action: /^(Deleted|Removed|Cleared)/, at: { $gte: since }, user: { $ne: null } }, '$user', '$userName', 10, 10),
  ])
  return [
    ...bursts.map((b) => ({ type: 'Repeated failed logins', at: b.last, key: `repeated failed logins from ${b.id || 'an unknown address'}`, text: `${b.n} failed logins from ${b.id || 'an unknown address'} within 15 minutes (${b.extra.size} account${b.extra.size === 1 ? '' : 's'} tried)` })),
    ...deletes.map((d) => { const name = [...d.extra][0]; return { type: 'Many deletions', at: d.last, key: `many deletions by ${name || 'a user'}`, text: `${name || 'A user'} deleted ${d.n} items within 10 minutes` } }),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at))
}

module.exports = { detect }
