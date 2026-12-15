const express = require('express')
const path = require('path')
const fs = require('fs')
const cors = require('cors')
const mongoose = require('mongoose')
const helmet = require('helmet')
const compression = require('compression')
const { notFound, errorHandler } = require('./middleware/error')
const { authR, userR, projR, taskR, notifR, chatR, anaR, aiR, brainR, hookR, formR } = require('./routes')

const app = express()
// behind Render's proxy every request would look like it came from ONE ip: the admin brute-force lock (10 tries / ip) would then lock out everybody at once
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1))
// CLIENT_URL can hold several addresses separated by commas, e.g. "https://my.netlify.app,http://localhost:5173"
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((u) => u.trim().replace(/\/$/, '')).filter(Boolean)
app.use(compression(), helmet({ contentSecurityPolicy: false }), cors({ origin: allowedOrigins }), express.json({ limit: '1mb' }))
// ok = the server is running (Render uses this, so it stays 200 during a short database blip instead of restarting the server); db = whether the database is reachable
const dbUp = () => mongoose.connection.readyState === 1
app.get('/api/health', (_req, res) => res.json({ ok: true, db: dbUp() ? 'up' : 'down' }))
// database unreachable: answer at once instead of making every request wait 10 seconds. It reconnects by itself.
app.use('/api', (_req, res, next) => (dbUp() ? next() : res.status(503).json({ message: 'The database is reconnecting. Please try again in a moment.' })))
app.use('/api/auth', authR); app.use('/api/users', userR); app.use('/api/projects', projR); app.use('/api/tasks', taskR)
app.use('/api/brain', brainR)
app.use('/api/hooks', hookR); app.use('/api/forms', formR)
app.use('/api/notifications', notifR); app.use('/api/chat', chatR); app.use('/api/analytics', anaR); app.use('/api/ai', aiR)
// One-place hosting: when the frontend has been built (npm run build -> ../dist), this server also serves it,
// so website + API + chat live at one address.
const dist = path.join(__dirname, '..', 'dist')
if (fs.existsSync(path.join(dist, 'index.html'))) {
  // build files have a hash in their name, so browsers may keep them for a year; index.html must always be re-checked
  app.use(express.static(dist, { setHeaders: (res, file) => res.setHeader('Cache-Control', /[\\/]assets[\\/]/.test(file) ? 'public, max-age=31536000, immutable' : 'no-cache') }))
  // a missing /assets/ file (old tab after a deploy) must be a 404, not the home page sent as a script
  app.get(/^\/(?!api\/|socket\.io\/|assets\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}
app.use(notFound, errorHandler)
module.exports = app
