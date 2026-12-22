// A burst of failed logins that crosses a quarter-hour boundary must still be found.
const { it, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')

let mongod
before(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI, { dbName: 'suspicious-window' })
  else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()) }
  await mongoose.connection.dropDatabase()
})
after(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop() })

it('catches a burst that crosses a quarter-hour boundary', async () => {
  const AuditLog = require('../models/AuditLog')
  const edge = Math.floor(Date.now() / 9e5) * 9e5
  for (let i = -3; i < 3; i++) await AuditLog.create({ at: new Date(edge + i * 60e3), action: 'Failed login', module: 'Security', userName: 'z@t.dev', ip: '192.0.2.55' })
  const found = await require('../utils/suspicious').detect(new Date(edge - 30 * 60e3))
  assert.equal(found.filter((x) => x.key.endsWith('192.0.2.55')).length, 1)
})
