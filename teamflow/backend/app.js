const express = require('express')
const path = require('path')
const fs = require('fs')
const cors = require('cors')
const helmet = require('helmet')
const { notFound, errorHandler } = require('./middleware/error')
const { authR, userR, projR, taskR, notifR, chatR, anaR, aiR } = require('./routes')

const app = express()
// CLIENT_URL can hold several addresses separated by commas, e.g. "https://my.netlify.app,http://localhost:5173"
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((u) => u.trim().replace(/\/$/, '')).filter(Boolean)
app.use(helmet({ contentSecurityPolicy: false }), cors({ origin: allowedOrigins }), express.json({ limit: '1mb' }))
app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use('/api/auth', authR); app.use('/api/users', userR); app.use('/api/projects', projR); app.use('/api/tasks', taskR)
app.use('/api/notifications', notifR); app.use('/api/chat', chatR); app.use('/api/analytics', anaR); app.use('/api/ai', aiR)
// One-place hosting: when the frontend has been built (npm run build -> ../dist), this server also serves it,
// so website + API + chat live at one address.
const dist = path.join(__dirname, '..', 'dist')
if (fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist))
  app.get(/^\/(?!api\/|socket\.io\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))
}
app.use(notFound, errorHandler)
module.exports = app
