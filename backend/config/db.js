const mongoose = require('mongoose')
const dns = require('dns')

module.exports = async (uri) => {
  // Some ISPs/routers block SRV lookups; use public DNS for MongoDB Atlas (mongodb+srv://)
  if (uri.startsWith('mongodb+srv')) dns.setServers(['8.8.8.8', '1.1.1.1'])
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 }) // fail fast instead of hanging when the database is unreachable
  console.log('MongoDB connected')
}
