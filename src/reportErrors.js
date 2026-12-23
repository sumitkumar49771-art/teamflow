// Sends browser errors to our own server, which passes them to Sentry. At most 5 per page load.
let left = 5
export function reportError(err) {
  if (left <= 0) return
  left -= 1
  const message = String(err?.stack || err?.message || err).slice(0, 2000)
  fetch(`${import.meta.env.VITE_API_URL || '/api'}/client-error`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, page: window.location.pathname }),
  }).catch(() => {})
}
window.addEventListener('error', (e) => reportError(e.error || e.message))
window.addEventListener('unhandledrejection', (e) => reportError(e.reason))
