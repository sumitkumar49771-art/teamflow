const express = require('express')
const path = require('path')
const fs = require('fs')
const cors = require('cors')
const mongoose = require('mongoose')
const helmet = require('helmet')
const compression = require('compression')
const { notFound, errorHandler } = require('./middleware/error')
const metrics = require('./utils/metrics')
const { auditR, adminR, authR, userR, settingsR, projR, taskR, notifR, chatR, anaR, aiR, brainR, hookR, formR } = require('./routes')

const app = express()
// behind Render's proxy every request would look like it came from ONE ip: the admin brute-force lock (10 tries / ip) would then lock out everybody at once
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1))
// CLIENT_URL can hold several addresses separated by commas, e.g. "https://my-site.example.com,http://localhost:5173"
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((u) => u.trim().replace(/\/$/, ''))
  .filter(Boolean)
// Content-Security-Policy: the browser only runs our own scripts, so an injected <script> or inline handler is blocked.
// style 'unsafe-inline' is needed for React inline styles; fonts come from Google Fonts; uploads (photos, voice, PDFs) from Cloudinary.
const csp = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
  imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'],
  mediaSrc: ["'self'", 'blob:', 'https://res.cloudinary.com'],
  connectSrc: ["'self'"], // the chat socket is same-origin too
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
  frameAncestors: ["'none'"],
  upgradeInsecureRequests: null, // keep plain http://localhost working in development
}
app.use(
  compression(),
  helmet({ contentSecurityPolicy: { useDefaults: false, directives: csp } }),
  cors({ origin: allowedOrigins, credentials: true }),
  express.json({ limit: '1mb' })
)
// ok = the server is running (Render uses this, so it stays 200 during a short database blip instead of restarting the server); db = whether the database is reachable
const dbUp = () => mongoose.connection.readyState === 1
app.use(metrics.middleware)
app.get('/api/health', (_req, res) => res.json({ ok: true, db: dbUp() ? 'up' : 'down' }))
// errors from the browser (see src/reportErrors.js); limited so it cannot be used to flood Sentry
app.post('/api/client-error', (req, res) => {
  const { message, page } = req.body || {}
  if (message && require('./utils/limit').allow(`client-error:${req.ip}`, 10, 15 * 60000)) {
    const err = new Error(`Browser (${String(page).slice(0, 100)}): ${String(message).slice(0, 2000)}`)
    console.error(err.message)
    require('./services/monitor').report(err)
  }
  res.status(204).end()
})
// database unreachable: answer at once instead of making every request wait 10 seconds. It reconnects by itself.
app.use('/api', (_req, res, next) => (dbUp() ? next() : res.status(503).json({ message: 'The database is reconnecting. Please try again in a moment.' })))
app.use('/api/admin', adminR)
app.use('/api/audit', auditR)
app.use('/api/auth', authR)
app.use('/api/users', userR)
app.use('/api/settings', settingsR)
app.use('/api/projects', projR)
app.use('/api/tasks', taskR)
app.use('/api/brain', brainR)
app.use('/api/hooks', hookR)
app.use('/api/forms', formR)
app.use('/api/notifications', notifR)
app.use('/api/chat', chatR)
app.use('/api/analytics', anaR)
app.use('/api/ai', aiR)
// One-place hosting: when the frontend has been built (npm run build -> ../dist), this server also serves it,
// so website + API + chat live at one address.
const dist = path.join(__dirname, '..', 'dist')
if (fs.existsSync(path.join(dist, 'index.html'))) {
  // build files have a hash in their name, so browsers may keep them for a year; index.html must always be re-checked
  app.use(
    express.static(dist, {
      setHeaders: (res, file) => res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache'),
    })
  )
  // a missing /assets/ file (old tab after a deploy) must be a 404, not the home page sent as a script
  app.get(/^\/(?!api\/|socket\.io\/|assets\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}
app.use(notFound, errorHandler)
module.exports = app
