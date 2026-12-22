// Wakes up every 20 seconds: fires schedule triggers that are due and continues paused (Wait) paths.
// While the server sleeps (Render's free plan) nothing runs; on wake-up the missed schedule fires once and waits catch up.
const Workflow = require('../models/Workflow')
const WorkflowJob = require('../models/WorkflowJob')
const engine = require('./engine')
const G = require('../utils/graph')
const snapshots = require('../utils/riskSnapshots')
const alerts = require('./alerts')

let busy = false,
  timer = null,
  snappedAt = 0,
  dueAt = 0,
  alertAt = 0
async function tick() {
  if (busy) return
  busy = true
  try {
    const now = new Date()
    // save today's risk scores (refreshed hourly); a failure here must not stop the automations
    if (now - snappedAt >= 3600e3)
      await snapshots
        .recordAll()
        .then(() => {
          snappedAt = +now
        })
        .catch((e) => console.error('Saving risk scores failed:', e.message))
    // tasks whose deadline came near (once a minute is plenty for "N days before")
    if (now - dueAt >= 60e3) {
      dueAt = +now
      await engine.dueScan(now).catch((e) => console.error('Deadline check failed:', e.message))
    }
    // high-risk and deadline notifications (every 10 minutes; each one is sent only once)
    if (now - alertAt >= 10 * 60e3) {
      alertAt = +now
      await alerts.riskScan(+now).catch((e) => console.error('Risk alerts failed:', e.message))
      await alerts.deadlineScan(+now).catch((e) => console.error('Deadline reminders failed:', e.message))
      await alerts.securityScan(+now).catch((e) => console.error('Security alerts failed:', e.message))
    }
    for (const wf of await Workflow.find({ enabled: true, triggerType: 'schedule', nextRunAt: { $lte: now } }).limit(50)) {
      const cfg = G.graphOf(wf).nodes.find((n) => n.type === 'schedule')?.config || {}
      // claim by the old nextRunAt, so two servers never run the same schedule twice
      const claim = await Workflow.updateOne({ _id: wf._id, nextRunAt: wf.nextRunAt }, { nextRunAt: G.nextRun(cfg, now) })
      if (claim.modifiedCount) await (await engine.start(wf, { firedAt: now.toISOString() }))?.done
    }
    await WorkflowJob.updateMany({ status: 'running', updatedAt: { $lt: new Date(Date.now() - 10 * 6e4) } }, { status: 'pending' }) // a crash mid-run
    for (let i = 0; i < 20; i++) {
      const job = await WorkflowJob.findOneAndUpdate({ status: 'pending', resumeAt: { $lte: now } }, { status: 'running' }, { sort: { resumeAt: 1 } })
      if (!job) break
      await engine.resume(job).catch((e) => console.error('Resuming an automation failed:', e.message))
    }
  } catch (e) {
    console.error('Scheduler error:', e.message)
  } finally {
    busy = false
  }
}
const start = () => {
  if (!timer) {
    timer = setInterval(tick, 20000)
    timer.unref()
    setTimeout(tick, 3000).unref()
  }
}
module.exports = { tick, start }
