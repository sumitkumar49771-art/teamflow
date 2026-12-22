// Tiny in-memory rate limiter: allow(key, max, ms) is true while a key has made fewer than `max` calls in the last `ms`.
const hits = new Map()
exports.allow = (key, max, ms) => {
  const now = Date.now()
  const recent = (hits.get(key) || []).filter((t) => now - t < ms)
  if (recent.length >= max) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)
  return true
}
setInterval(() => {
  const now = Date.now()
  for (const [k, v] of hits) if (!v.some((t) => now - t < 36e5)) hits.delete(k)
}, 6e5).unref()
