// Regression tests: each one reproduces a bug that was found in review.
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { io: connect } = require('socket.io-client')
process.env.JWT_SECRET = 'test-secret'
process.env.SIGNUP_LIMIT = '25' // small, so the limit itself can be tested
const server = require('../server')
const chat = require('../services/chat')
const cloud = require('../services/cloudinary')
let db, root, base

before(async () => {
  db = await MongoMemoryServer.create(); await mongoose.connect(db.getUri())
  await new Promise((r) => server.listen(0, r))
  root = `http://localhost:${server.address().port}`; base = `${root}/api`
  cloud.upload = async () => ({ secure_url: 'https://res.test/x', public_id: 'x', resource_type: 'image' })
})
after(async () => { server.io.close(); server.close(); await mongoose.disconnect(); await db.stop() })

const call = async (token, method, url, body) => {
  const form = body instanceof FormData
  const r = await fetch(base + url, { method, headers: { ...(!form && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) }, body: body && (form ? body : JSON.stringify(body)) })
  return { code: r.status, data: await r.json() }
}
let n = 0
const reg = async (name = 'user') => { const { data } = await call(null, 'POST', '/auth/register', { name, email: `${name}${++n}@t.com`, password: 'Passw0rd!23' }); return { token: data.token, id: data.user.id } }

test('a private chat has one channel, whichever order the two ids are sent in', async () => {
  const a = await reg(), b = await reg()
  await call(a.token, 'POST', '/projects', { name: 'P', members: [b.id] })
  const right = [a.id, b.id].sort().join('_'), reversed = right.split('_').reverse().join('_')
  const sent = await call(a.token, 'POST', '/chat/messages', { channel: reversed, text: 'hello' })
  assert.equal(sent.data.message.channel, right)
  assert.equal((await call(b.token, 'GET', `/chat/messages?channel=${right}`)).data.messages.length, 1)
})

test('Hindi file names are not garbled on upload', async () => {
  const a = await reg()
  const fd = new FormData(); fd.append('file', new Blob(['some text'], { type: 'text/plain' }), 'रिपोर्ट.txt')
  const made = await call(a.token, 'POST', '/brain', fd)
  assert.equal(made.code, 201)
  assert.equal((await require('../models/Knowledge').findById(made.data.id)).title, 'रिपोर्ट.txt')
})

test('a PDF cannot become a profile picture', async () => {
  const a = await reg()
  const fd = new FormData(); fd.append('file', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), 'a.pdf')
  assert.equal((await call(a.token, 'POST', '/users/me/avatar', fd)).code, 400)
})

test('deleting a project also removes its automations and chat', async () => {
  const a = await reg(), b = await reg()
  const pid = (await call(a.token, 'POST', '/projects', { name: 'Gone', members: [b.id] })).data.project._id
  await require('../models/Workflow').create({ project: pid, name: 'rule', enabled: true, triggerType: 'schedule' })
  await call(a.token, 'POST', '/chat/messages', { channel: `project:${pid}`, text: 'hi' })
  assert.equal((await call(a.token, 'DELETE', `/projects/${pid}`)).code, 200)
  assert.equal(await require('../models/Workflow').countDocuments({ project: pid }), 0)
  assert.equal(await require('../models/Message').countDocuments({ channel: `project:${pid}` }), 0)
  assert.equal(await require('../models/Notification').countDocuments({ link: `/chat?room=project:${pid}` }), 0)
})

test('a task can be moved to another project and unassigned in one step', async () => {
  const boss = await reg(), me = await reg(), other = await reg()
  const from = (await call(boss.token, 'POST', '/projects', { name: 'A', members: [me.id, other.id] })).data.project._id
  const to = (await call(boss.token, 'POST', '/projects', { name: 'B', members: [me.id] })).data.project._id
  const tid = (await call(me.token, 'POST', '/tasks', { title: 't', project: from, assignee: other.id })).data.task._id
  assert.equal((await call(me.token, 'PATCH', `/tasks/${tid}`, { project: to, assignee: null })).code, 200)
})

test('a tab closed while connecting does not leave the person "online" forever', async () => {
  const a = await reg()
  for (let i = 0; i < 5; i++) {
    const s = connect(root, { auth: { token: a.token }, transports: ['websocket'] })
    await new Promise((res, rej) => { s.on('connect', res); s.on('connect_error', rej) })
    s.close()
  }
  await new Promise((r) => setTimeout(r, 1500))
  assert.equal(chat.online.has(a.id), false)
})

test('a missing build file is a 404, not the home page', { skip: !fs.existsSync(path.join(__dirname, '..', '..', 'dist', 'index.html')) }, async () => {
  assert.equal((await fetch(`${root}/assets/old-AbC123.js`)).status, 404)
})

test('changing the password signs out every other device, not this one', async () => {
  const email = 'devices@t.com', password = 'Passw0rd!23'
  const first = (await call(null, 'POST', '/auth/register', { name: 'two devices', email, password })).data.token
  const phone = (await call(null, 'POST', '/auth/login', { email, password })).data.token
  const socket = connect(root, { auth: { token: phone }, transports: ['websocket'], reconnection: false })
  await new Promise((res, rej) => { socket.on('connect', res); socket.on('connect_error', rej) })
  const dropped = new Promise((res) => socket.on('disconnect', res))
  const changed = await call(first, 'PATCH', '/users/me/password', { current: password, next: 'NewPassw0rd!' })
  assert.equal(changed.code, 200)
  assert.equal(await dropped, 'io server disconnect')
  assert.equal((await call(phone, 'GET', '/auth/me')).code, 401)
  assert.equal((await call(first, 'GET', '/auth/me')).code, 401)
  assert.equal((await call(changed.data.token, 'GET', '/auth/me')).code, 200)
  const again = connect(root, { auth: { token: phone }, transports: ['websocket'], reconnection: false })
  await new Promise((res, rej) => { again.on('connect', () => rej(new Error('old token accepted'))); again.on('connect_error', res) })
  again.close()
})

test('one person cannot flood a chat', async () => {
  const a = await reg(), b = await reg()
  const pid = (await call(a.token, 'POST', '/projects', { name: 'Flood', members: [b.id] })).data.project._id
  const codes = []
  for (let i = 0; i < 65; i++) codes.push((await call(a.token, 'POST', '/chat/messages', { channel: `project:${pid}`, text: `m${i}` })).code)
  assert.equal(codes.filter((c) => c === 201).length, 60)
  assert.equal(codes.at(-1), 429)
})

test('sign-ups from one address are limited', async () => {
  let last
  for (let i = 0; i < 40 && last !== 429; i++) last = (await call(null, 'POST', '/auth/register', { name: 'bot', email: `bot${i}@t.com`, password: 'Passw0rd!23' })).code
  assert.equal(last, 429)
})
