require('dotenv').config()
const http = require('http')
const app = require('./app')
const connectDB = require('./config/db')
const { initSockets } = require('./sockets/chatSocket')

const server = http.createServer(app)
server.io = initSockets(server)
module.exports = server

if (require.main === module) {
  if (!process.env.JWT_SECRET) {
    console.error('Missing JWT_SECRET in .env')
    process.exit(1)
  }
  process.on('unhandledRejection', (e) => console.error('Unhandled rejection:', e))
  // Render stops the old server on every deploy: finish the requests in flight and close chat connections cleanly
  const stop = () => {
    server.io.close()
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 10000).unref()
  }
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
  connectDB(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/teamflow')
    .then(() => require('./models/User').updateMany({ role: 'manager' }, { role: 'admin' })) // migrate old 'manager' accounts
    // databases made before this fix have a plain index on "at", which blocks the one that deletes year-old rows
    .then(() =>
      require('./models/AuditLog')
        .syncIndexes()
        .catch((e) => console.error('audit index update failed:', e.message))
    )
    .then(() => {
      require('./services/scheduler').start()
      server.listen(process.env.PORT || 5000, () => console.log(`Server running on http://localhost:${process.env.PORT || 5000}`))
    })
    .catch((e) => {
      console.error('DB connection failed:', e.message)
      process.exit(1)
    })
}
