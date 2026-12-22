#!/usr/bin/env node
// Creates the first admin (or turns an existing member into an admin). Run it on your own computer or on the server:
//   cd backend
//   node scripts/create-admin.js "Your Name" you@company.com
// It asks for the password (hidden). To use your LIVE database, put its MONGO_URI in backend/.env or in the shell first.
// Forgot the admin password (or lost the phone for two-factor)? Set a new password; this also turns two-factor off, so you can sign in and set it up again:
//   npm run reset-admin -- you@company.com
// For scripts: ADMIN_PASSWORD=... node scripts/create-admin.js "Name" email
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })
const readline = require('readline')
const mongoose = require('mongoose')
const connect = require('../config/db')
const User = require('../models/User')

const ask = (q, hidden) =>
  new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (hidden)
      rl._writeToOutput = (s) => {
        if (s.includes(q)) rl.output.write(s)
        else if (/[\r\n]/.test(s)) rl.output.write('\n')
      }
    rl.question(q, (a) => {
      rl.close()
      res(a)
    })
  })

;(async () => {
  const args = process.argv.slice(2),
    reset = args.includes('--reset'),
    rest = args.filter((a) => a !== '--reset')
  const [name, rawEmail] = reset ? ['', rest[0]] : rest
  const email = String(rawEmail || '')
    .trim()
    .toLowerCase()
  if ((!reset && !name) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error(reset ? 'Usage: npm run reset-admin -- email@example.com' : 'Usage: node scripts/create-admin.js "Full Name" email@example.com')
    process.exit(1)
  }
  if (!process.env.MONGO_URI) {
    console.error('MONGO_URI is not set (backend/.env).')
    process.exit(1)
  }
  await connect(process.env.MONGO_URI)
  const existing = await User.findOne({ email })
  if (reset) {
    if (!existing || existing.role !== 'admin') {
      console.error(`No admin account found for ${email}.`)
      process.exit(1)
    }
    const pw = process.env.ADMIN_PASSWORD || (await ask('New password (min 8 characters): ', true))
    if (String(pw).length < 8) {
      console.error('Password must be at least 8 characters.')
      process.exit(1)
    }
    existing.password = pw
    existing.tokenVersion = (existing.tokenVersion || 0) + 1 // signs out every device
    existing.totpEnabled = false
    existing.totpSecret = undefined
    existing.totpLastStep = undefined
    existing.recoveryHashes = []
    await existing.save()
    console.log(`Done: new password set for ${email}. Two-factor is off; sign in at /admin/login and turn it on again in Settings.`)
    return
  }
  if (existing) {
    if (existing.role === 'admin') {
      console.log(`${email} is already an admin.`)
      return
    }
    if (!/^y(es)?$/i.test(await ask(`${email} is a member. Make this account an admin? (yes/no) `))) {
      console.log('Nothing changed.')
      return
    }
    existing.role = 'admin'
    existing.title = 'Admin'
    existing.tokenVersion = (existing.tokenVersion || 0) + 1
    await existing.save()
    console.log(`Done: ${email} is now an admin (they must sign in again).`)
    return
  }
  const pw = process.env.ADMIN_PASSWORD || (await ask('Password (min 8 characters): ', true))
  if (String(pw).length < 8) {
    console.error('Password must be at least 8 characters.')
    process.exit(1)
  }
  await User.create({ name: name.trim(), email, password: pw, role: 'admin', title: 'Admin' })
  console.log(`Done: admin account created for ${email}. Sign in at /admin/login`)
})()
  .catch((e) => {
    console.error('Failed:', e.message)
    process.exitCode = 1
  })
  .finally(() => mongoose.disconnect())
