// Counts API requests per minute, in memory, for the System status page. It starts from zero when the server restarts
// (Render's free plan sleeps and restarts), so the page says "since this server started".
const MINUTES = 60
const buckets = new Map() // minute number -> { n, err, ms }
const startedAt = Date.now()

const middleware = (req, res, next) => {
  if (!req.originalUrl.startsWith('/api')) return next()
  const t0 = process.hrtime.bigint()
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - t0) / 1e6
    const k = Math.floor(Date.now() / 60000)
    const b = buckets.get(k) || { n: 0, err: 0, ms: 0 }
    b.n++
    b.ms += ms
    if (res.statusCode >= 500) b.err++
    buckets.set(k, b)
    for (const key of buckets.keys()) if (key < k - MINUTES) buckets.delete(key)
  })
  next()
}

// the last `minutes` minutes, one point per minute (oldest first)
function snapshot(minutes = 15) {
  const now = Math.floor(Date.now() / 60000)
  const series = []
  let n = 0,
    err = 0,
    ms = 0
  for (let k = now - minutes + 1; k <= now; k++) {
    const b = buckets.get(k)
    series.push({ minute: new Date(k * 60000).toISOString(), requests: b?.n || 0, avgMs: b?.n ? Math.round(b.ms / b.n) : 0 })
    if (b) {
      n += b.n
      err += b.err
      ms += b.ms
    }
  }
  return {
    windowMinutes: Math.min(minutes, Math.ceil((Date.now() - startedAt) / 60000)),
    requests: n,
    perMinute: Math.round((n / minutes) * 10) / 10,
    avgMs: n ? Math.round(ms / n) : null,
    errorRate: n ? Math.round((err / n) * 1000) / 10 : null,
    series,
  }
}
module.exports = { middleware, snapshot, startedAt }
