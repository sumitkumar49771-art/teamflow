const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const { notFound, errorHandler } = require('./middleware/error')
const { authR, userR, projR, taskR, notifR, chatR, anaR, aiR } = require('./routes')

const app = express()
app.use(helmet(), cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }), express.json({ limit: '1mb' }))
app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use('/api/auth', authR); app.use('/api/users', userR); app.use('/api/projects', projR); app.use('/api/tasks', taskR)
app.use('/api/notifications', notifR); app.use('/api/chat', chatR); app.use('/api/analytics', anaR); app.use('/api/ai', aiR)
app.use(notFound, errorHandler)
module.exports = app
