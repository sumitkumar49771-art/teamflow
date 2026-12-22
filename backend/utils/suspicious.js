// Suspicious activity, found only from saved audit rows: repeated failed logins from one address, or one person deleting many things in a short time.
// One place for the rules: the Audit Trail page (admins) and the automatic admin alert (services/alerts.js) both use it.
const AuditLog = require('../models/AuditLog')

const win = (ms) => ({ $floor: { $divide: [{ $toLong: '$at' }, ms] } })

// `key` is stable for the same incident (it does not contain the counts), so an alert can be recognised and not repeated.
async function detect(since) {
  const [bursts, deletes] = await Promise.all([
    AuditLog.aggregate([
      { $match: { action: 'Failed login', at: { $gte: since } } },
      { $group: { _id: { ip: '$ip', w: win(15 * 6e4) }, n: { $sum: 1 }, last: { $max: '$at' }, accounts: { $addToSet: '$userName' } } },
      { $match: { n: { $gte: 5 } } },
      { $sort: { last: -1 } },
      { $limit: 10 },
    ]),
    AuditLog.aggregate([
      { $match: { action: /^(Deleted|Removed|Cleared)/, at: { $gte: since }, user: { $ne: null } } },
      { $group: { _id: { user: '$user', w: win(10 * 6e4) }, n: { $sum: 1 }, last: { $max: '$at' }, name: { $first: '$userName' } } },
      { $match: { n: { $gte: 10 } } },
      { $sort: { last: -1 } },
      { $limit: 10 },
    ]),
  ])
  return [
    ...bursts.map((b) => ({
      type: 'Repeated failed logins',
      at: b.last,
      key: `repeated failed logins from ${b._id.ip || 'an unknown address'}`,
      text: `${b.n} failed logins from ${b._id.ip || 'an unknown address'} within 15 minutes (${b.accounts.length} account${b.accounts.length === 1 ? '' : 's'} tried)`,
    })),
    ...deletes.map((d) => ({
      type: 'Many deletions',
      at: d.last,
      key: `many deletions by ${d.name || 'a user'}`,
      text: `${d.name || 'A user'} deleted ${d.n} items within 10 minutes`,
    })),
  ].sort((a, b) => +new Date(b.at) - +new Date(a.at))
}

module.exports = { detect }
