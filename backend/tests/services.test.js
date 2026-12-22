// External services, tested against fake servers: Cloudinary (real SDK, fake host), Gemini and Resend (fetch replaced).
const { test, before, after } = require('node:test')
const assert = require('node:assert')
const http = require('node:http')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')

const cloudCalls = []
let cloudMode = 'ok'
const fakeCloud = http.createServer((req, res) => {
  let size = 0
  req.on('data', (c) => {
    size += c.length
  })
  req.on('end', () => {
    cloudCalls.push(`${req.method} ${req.url}`)
    if (cloudMode === 'down') {
      res.statusCode = 500
      return res.end('{"error":{"message":"boom"}}')
    }
    res.setHeader('content-type', 'application/json')
    if (req.url.includes('/destroy')) return res.end('{"result":"ok"}')
    res.end(
      JSON.stringify({
        secure_url: 'https://res.cloudinary.test/teamflow/file.png',
        public_id: `teamflow/file${cloudCalls.length}`,
        resource_type: 'image',
        bytes: size,
      })
    )
  })
})
const realFetch = global.fetch
const outside = []
let geminiMode = 'ok'
global.fetch = async (url, opts) => {
  const u = String(url)
  if (u.includes('generativelanguage.googleapis.com')) {
    outside.push(u)
    if (geminiMode === 'down') throw new TypeError('fetch failed')
    if (geminiMode !== 'ok') return new Response('{"error":"x"}', { status: Number(geminiMode) })
    if (u.includes('batchEmbed')) return Response.json({ embeddings: JSON.parse(opts.body).requests.map(() => ({ values: [1, 0, 0] })) })
    return Response.json({ candidates: [{ content: { parts: [{ text: 'Fake AI answer' }] } }] })
  }
  if (u.includes('api.resend.com')) {
    outside.push(u)
    return geminiMode === 'resend-bad' ? new Response('{"message":"domain not verified"}', { status: 403 }) : Response.json({ id: 'x' })
  }
  return realFetch(url, opts)
}
let db, root, base, ai
before(async () => {
  await new Promise((r) => fakeCloud.listen(0, '127.0.0.1', r))
  process.env.CLOUDINARY_URL = `cloudinary://key:secret@demo?upload_prefix=http://127.0.0.1:${fakeCloud.address().port}`
  process.env.JWT_SECRET = 'test-secret'
  process.env.GEMINI_API_KEY = 'fake-key'
  process.env.RESEND_API_KEY = 'fake-resend'
  db = await MongoMemoryServer.create()
  await mongoose.connect(db.getUri())
  const server = require('../server')
  before.server = server
  await new Promise((r) => server.listen(0, r))
  root = `http://localhost:${server.address().port}`
  base = `${root}/api`
  ai = require('../services/ai')
})
after(async () => {
  before.server.io.close()
  before.server.close()
  fakeCloud.close()
  await mongoose.disconnect()
  await db.stop()
})

const call = async (token, method, url, body) => {
  const form = body instanceof FormData
  const r = await realFetch(base + url, {
    method,
    headers: { ...(!form && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
    body: body && (form ? body : JSON.stringify(body)),
  })
  return { code: r.status, data: await r.json().catch(() => ({})) }
}
let n = 0
const reg = async () => {
  const { data } = await call(null, 'POST', '/auth/register', { name: 'svc', email: `svc${++n}@t.com`, password: 'Passw0rd!23' })
  return { token: data.token, id: data.user.id }
}
const png = () => {
  const f = new FormData()
  f.append('file', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'pic.png')
  return f
}

test('Cloudinary: profile photo, task file and chat photo are uploaded and saved', async () => {
  cloudMode = 'ok'
  const a = await reg(),
    b = await reg()
  const me = await call(a.token, 'POST', '/users/me/avatar', png())
  assert.equal(me.code, 200)
  assert.match(me.data.user.avatar, /^https:\/\/res\.cloudinary\.test\//)
  const pid = (await call(a.token, 'POST', '/projects', { name: 'Files', members: [b.id] })).data.project._id
  const tid = (await call(a.token, 'POST', '/tasks', { title: 'with file', project: pid })).data.task._id
  const t = await call(a.token, 'POST', `/tasks/${tid}/attachments`, png())
  assert.equal(t.code, 201)
  assert.equal(t.data.task.attachments.length, 1)
  const before = cloudCalls.length
  const m = await call(a.token, 'POST', '/chat/messages/upload', png())
  assert.ok(m.code >= 400 && m.code < 500) // no channel given: refused, and nothing was sent to Cloudinary
  assert.equal(cloudCalls.length, before)
  const f = png()
  f.append('channel', `project:${pid}`)
  const sent = await call(a.token, 'POST', '/chat/messages/upload', f)
  assert.equal(sent.code, 201)
  assert.equal(sent.data.message.attachment.kind, 'image')
  assert.ok(cloudCalls.some((c) => c.includes('/upload')))
})

test('Cloudinary down: a clean error, no crash, nothing half-saved', async () => {
  cloudMode = 'down'
  const a = await reg()
  const r = await call(a.token, 'POST', '/users/me/avatar', png())
  assert.ok(r.code >= 500 && r.code < 600, `got ${r.code}`)
  assert.equal((await call(a.token, 'GET', '/auth/me')).data.user.avatar, undefined)
  cloudMode = 'ok'
})

test('deleting a project removes its chat files from Cloudinary too', async () => {
  cloudMode = 'ok'
  const a = await reg(),
    b = await reg()
  const pid = (await call(a.token, 'POST', '/projects', { name: 'Clean', members: [b.id] })).data.project._id
  const f = png()
  f.append('channel', `project:${pid}`)
  await call(a.token, 'POST', '/chat/messages/upload', f)
  cloudCalls.length = 0
  assert.equal((await call(a.token, 'DELETE', `/projects/${pid}`)).code, 200)
  assert.ok(
    cloudCalls.some((c) => c.includes('/destroy')),
    `calls: ${cloudCalls}`
  )
})

test('Gemini: answers, busy, rejected key, timeout, and meaning-based search all behave', async () => {
  geminiMode = 'ok'
  assert.equal(await ai.complete({ system: 's', user: 'u' }), 'Fake AI answer')
  assert.deepEqual(await ai.embed(['a', 'b']), [
    [1, 0, 0],
    [1, 0, 0],
  ])
  for (const [mode, code] of [
    ['429', 429],
    ['403', 502],
    ['500', 502],
    ['down', 504],
  ]) {
    geminiMode = mode
    await assert.rejects(ai.complete({ system: 's', user: 'u' }), (e) => e.status === code || e.statusCode === code, `mode ${mode}`)
  }
  geminiMode = '500'
  assert.equal(await ai.embed(['a']), null) // search quietly falls back to keywords
  geminiMode = 'ok'
})

test('AI routes: a failing AI never takes the page down', async () => {
  const boss = (
    await call(null, 'POST', '/auth/admin/register', {
      name: 'Boss',
      email: 'boss@t.com',
      password: 'Passw0rd!23',
      adminCode: process.env.ADMIN_CODE || (process.env.ADMIN_CODE = 'x'),
    })
  ).data
  const _adminToken = boss.token || (await call(null, 'POST', '/auth/admin/login', { email: 'boss@t.com', password: 'Passw0rd!23' })).data.token
  const m = await reg()
  geminiMode = 'ok'
  assert.equal((await call(m.token, 'POST', '/ai/help', { question: 'How do I add a task?' })).code, 200)
  geminiMode = '429'
  const busy = await call(m.token, 'POST', '/ai/help', { question: 'And another thing?' })
  assert.ok([200, 429].includes(busy.code), `help while AI busy: ${busy.code}`) // a friendly answer, never a crash
  geminiMode = 'down'
  const planned = await call(m.token, 'POST', '/ai/my-plan', {})
  assert.ok(planned.code < 500, `my-plan while AI is down: ${planned.code}`)
  assert.ok(planned.data.tip || planned.data.plan !== undefined)
  geminiMode = 'ok'
})

test('email via Resend: sent, and a refusal is reported', async () => {
  const email = require('../services/email')
  delete process.env.SMTP_HOST
  geminiMode = 'ok'
  assert.equal(await email.send({ to: ['a@b.com'], subject: 's', html: '<p>x</p>' }), 'Resend')
  geminiMode = 'resend-bad'
  await assert.rejects(email.send({ to: ['a@b.com'], subject: 's', html: 'x' }), /domain not verified/)
  geminiMode = 'ok'
})
