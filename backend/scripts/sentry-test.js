// Run: node scripts/sentry-test.js "your-DSN"   - sends one test error to Sentry
process.env.SENTRY_DSN = process.argv[2] || ''
if (!process.env.SENTRY_DSN) throw new Error('Give the DSN after the file name')
require('../services/monitor').report(new Error('TeamFlow Sentry test'))
require('@sentry/node')
  .flush(5000)
  .then((ok) => console.log(ok ? 'Sent. Look in Sentry under Issues.' : 'Could not send. Check the DSN and internet.'))
