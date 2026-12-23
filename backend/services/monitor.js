// Sends server errors to Sentry. Does nothing until SENTRY_DSN is set.
let sentry = null
if (process.env.SENTRY_DSN) {
  sentry = require('@sentry/node')
  sentry.init({ dsn: process.env.SENTRY_DSN, sendDefaultPii: false, defaultIntegrations: false, integrations: [] })
}
exports.report = (err) => sentry?.captureException(err)
