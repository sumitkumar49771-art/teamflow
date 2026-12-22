const { test, before, after } = require('node:test')
const assert = require('node:assert')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
process.env.JWT_SECRET = 'test-secret'
delete process.env.GEMINI_API_KEY
const app = require('../app')
const ai = require('../services/ai')
const User = require('../models/User')
const BrainQuery = require('../models/BrainQuery')
let db, srv, base
before(async () => {
  db = await MongoMemoryServer.create()
  await mongoose.connect(db.getUri())
  srv = app.listen(0)
  base = `http://localhost:${srv.address().port}/api`
})
after(async () => {
  srv.close()
  await mongoose.disconnect()
  await db.stop()
})
const call = async (token, method, url, body) => {
  const form = body instanceof FormData
  const r = await fetch(base + url, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(!form && body && { 'content-type': 'application/json' }) },
    body: form ? body : body && JSON.stringify(body),
  })
  return { ...(await r.json()), code: r.status }
}
const reg = async (name) => (await call(null, 'POST', '/auth/register', { name, email: `${name.toLowerCase()}@t.com`, password: 'Passw0rd!23' })).token
const text = (title, t, extra = {}) => {
  const f = new FormData()
  f.append('title', title)
  f.append('text', t)
  for (const [k, v] of Object.entries(extra)) f.append(k, v)
  return f
}

test('chat history: follow-ups share one chat, the AI sees the earlier turn, chats can be opened and deleted', async () => {
  const boss = await reg('Boss')
  await User.updateOne({ email: 'boss@t.com' }, { role: 'admin' })
  const aman = await reg('Aman'),
    other = await reg('Other')
  const pid = (await call(aman, 'POST', '/projects', { name: 'Apollo' }))._id || (await call(aman, 'GET', '/projects')).projects[0]._id
  const doc = await call(boss, 'POST', '/brain', text('Leave rule', 'Employees get twelve casual leaves', { kind: 'document' }))
  assert.equal(doc.code, 201)
  const real = { enabled: ai.enabled, complete: ai.complete }
  const seen = []
  ai.enabled = () => true
  ai.complete = async ({ user }) => {
    seen.push(user)
    return 'Twelve casual leaves [1]'
  }
  try {
    const first = await call(aman, 'POST', '/brain/ask', { question: 'How many casual leaves?' })
    assert.equal(first.code, 200)
    assert.ok(first.conversation)
    assert.ok(!/EARLIER IN THIS CHAT/.test(seen[0]), 'the first question has no earlier turn')
    const second = await call(aman, 'POST', '/brain/ask', { question: 'and who gets them?', conversation: first.conversation })
    assert.equal(second.conversation, first.conversation, 'same chat')
    assert.match(seen[1], /EARLIER IN THIS CHAT/)
    assert.match(seen[1], /Q: How many casual leaves\?/)
    assert.match(seen[1], /A: Twelve casual leaves/)
    assert.equal(second.sources[0].title, 'Leave rule', 'the follow-up is searched together with the question before it')
    const fresh = await call(aman, 'POST', '/brain/ask', { question: 'How many casual leaves?' })
    assert.notEqual(fresh.conversation, first.conversation, 'no conversation given = a new chat')
    // somebody else cannot continue my chat: it just starts a new one
    const theirs = await call(other, 'POST', '/brain/ask', { question: 'and who gets them?', conversation: first.conversation })
    assert.notEqual(theirs.conversation, first.conversation)
    assert.ok(!/EARLIER IN THIS CHAT/.test(seen.at(-1)))
  } finally {
    Object.assign(ai, real)
  }

  const h = await call(aman, 'GET', '/brain/history')
  assert.equal(h.items.length, 3, 'the flat list of questions still works')
  assert.equal(h.conversations.length, 2)
  const chat = h.conversations.find((c) => c.count === 2)
  assert.equal(chat.title, 'How many casual leaves?')
  const t = await call(aman, 'GET', `/brain/history/${chat.id}`)
  assert.deepEqual(
    t.turns.map((x) => x.question),
    ['How many casual leaves?', 'and who gets them?'],
    'oldest first'
  )
  assert.ok(t.turns[0].sources.length)
  assert.equal((await call(other, 'GET', `/brain/history/${chat.id}`)).code, 404, 'a chat is private')
  assert.equal((await call(aman, 'GET', '/brain/history/not-an-id')).code, 404)
  // an old question (saved before chats existed) is its own chat
  const old = await BrainQuery.create({
    user: (await User.findOne({ email: 'aman@t.com' }))._id,
    question: 'old one',
    answer: 'x',
    sources: [],
    projects: [],
    docs: [],
  })
  assert.ok((await call(aman, 'GET', '/brain/history')).conversations.some((c) => c.id === String(old._id) && c.count === 1))
  assert.equal((await call(aman, 'GET', `/brain/history/${old._id}`)).turns.length, 1)
  // delete one chat, then everything
  assert.equal((await call(other, 'DELETE', `/brain/history/${chat.id}`)).code, 200)
  assert.equal((await call(aman, 'GET', `/brain/history/${chat.id}`)).code, 200, 'someone else deleting does not touch my chat')
  assert.equal((await call(aman, 'DELETE', `/brain/history/${chat.id}`)).code, 200)
  assert.equal((await call(aman, 'GET', `/brain/history/${chat.id}`)).code, 404)
  assert.equal((await call(aman, 'DELETE', '/brain/history')).code, 200)
  assert.equal((await call(aman, 'GET', '/brain/history')).items.length, 0)
  assert.ok(
    (await call(boss, 'GET', '/brain/history')).items.length === 0 && (await call(other, 'GET', '/brain/history')).items.length >= 1,
    'clearing is only for my own chats'
  )
})

test('knowledge management: add a typed document, edit it, review rule, project filter, uploaded files keep their text', async () => {
  const boss = await reg('Boss2')
  await User.updateOne({ email: 'boss2@t.com' }, { role: 'admin' })
  const aman = await reg('Amanb'),
    eve = await reg('Eve')
  const pid = (await call(aman, 'POST', '/projects', { name: 'Zeus' })).project?._id
  const typed = await call(aman, 'POST', '/brain', text('Onboarding guide', 'Step one: get a laptop', { kind: 'document', project: pid }))
  assert.equal(typed.code, 201)
  assert.equal(typed.status, 'pending')
  let list = await call(aman, 'GET', '/brain')
  const row = () => list.items.find((i) => i._id === typed.id)
  assert.equal(row().kind, 'document')
  assert.equal(row().hasFile, false)
  // the admin approves, then the author edits: it goes back for review
  await call(boss, 'PATCH', `/brain/${typed.id}/approve`)
  assert.equal(
    (await call(aman, 'PATCH', `/brain/${typed.id}`, { title: 'Onboarding guide v2', text: 'Step one: get a laptop and a badge' })).status,
    'pending'
  )
  list = await call(aman, 'GET', '/brain')
  assert.equal(row().title, 'Onboarding guide v2')
  assert.equal(row().status, 'pending')
  assert.equal(row().history[0].text, 'Step one: get a laptop', 'the earlier text is kept')
  assert.equal((await call(eve, 'PATCH', `/brain/${typed.id}`, { title: 'hacked' })).code, 403, 'someone else cannot edit')
  assert.equal((await call(aman, 'PATCH', `/brain/${typed.id}`, { title: '  ' })).code, 400)
  assert.equal((await call(aman, 'PATCH', `/brain/${typed.id}`, { text: '' })).code, 400)
  const outsider = await call(eve, 'POST', '/projects', { name: 'Hera' })
  assert.equal((await call(aman, 'PATCH', `/brain/${typed.id}`, { project: outsider.project?._id })).code, 403, 'cannot move it into a project I am not in')
  assert.equal((await call(aman, 'PATCH', `/brain/${typed.id}`, { project: '' })).code, 200, 'whole company')
  // the admin edit stays approved
  await call(boss, 'PATCH', `/brain/${typed.id}/approve`)
  const adm = await call(boss, 'PATCH', `/brain/${typed.id}`, { title: 'Onboarding guide v3' })
  assert.equal(adm.status, 'approved')
  assert.equal((await call(boss, 'PATCH', `/brain/${typed.id}`, { title: 'Onboarding guide v3' })).code, 200, 'no change is fine')
  // the edited text is what answers use
  const ans = await call(aman, 'POST', '/brain/ask', { question: 'badge laptop onboarding' })
  assert.equal(ans.sources[0]?.title, 'Onboarding guide v3')
  // project filter in the list
  await call(aman, 'PATCH', `/brain/${typed.id}`, { project: pid })
  await call(boss, 'PATCH', `/brain/${typed.id}/approve`)
  const other = await call(boss, 'POST', '/brain', text('Company handbook', 'for everyone', { kind: 'document' }))
  assert.equal((await call(boss, 'GET', `/brain?project=${pid}`)).items.map((i) => i._id).join(), typed.id)
  assert.equal((await call(boss, 'GET', '/brain?project=bad')).items.length, (await call(boss, 'GET', '/brain')).items.length, 'a bad filter is ignored')
  // an uploaded file: title and project can change, its text cannot
  const f = new FormData()
  f.append('title', 'Policy')
  f.append('file', new Blob(['Leave policy text']), 'policy.txt')
  const up = await call(boss, 'POST', '/brain', f)
  assert.equal((await call(boss, 'PATCH', `/brain/${up.id}`, { title: 'Leave policy' })).code, 200)
  assert.equal((await call(boss, 'PATCH', `/brain/${up.id}`, { text: 'something else' })).code, 400)
  assert.equal((await call(boss, 'GET', '/brain')).items.find((i) => i._id === up.id).title, 'Leave policy')
  assert.ok(other.id)
})

const file = (name, content, extra = {}) => {
  const f = new FormData()
  f.append('file', new Blob([content]), name)
  for (const [k, v] of Object.entries(extra)) f.append(k, v)
  return f
}

test('duplicates: the same file or the same name is flagged first, and only the person who confirms adds it again', async () => {
  const KnowledgeFile = require('../models/KnowledgeFile')
  const boss = await reg('Boss3')
  await User.updateOne({ email: 'boss3@t.com' }, { role: 'admin' })
  const ann = await reg('Ann'),
    bob = await reg('Bob')
  const secret = (await call(ann, 'POST', '/projects', { name: 'Secret' })).project._id // Bob is not in it
  const first = await call(boss, 'POST', '/brain', file('Holiday Calendar.txt', 'Fifteen public holidays for everyone'))
  assert.equal(first.code, 201)
  assert.ok((await KnowledgeFile.findOne({ item: first.id })).hash.length === 64, 'the file fingerprint is stored')
  // same bytes under another name
  const renamed = await call(ann, 'POST', '/brain', file('copy-of-holidays.txt', 'Fifteen public holidays for everyone'))
  assert.equal(renamed.code, 409)
  assert.equal(renamed.duplicate.title, 'Holiday Calendar.txt')
  assert.match(renamed.message, /already in Company Brain/)
  // same name (the extension and the case do not matter), different content
  const named = await call(ann, 'POST', '/brain', file('x.txt', 'Something else entirely', { title: 'HOLIDAY calendar.pdf' }))
  assert.equal(named.code, 409, 'the same name')
  assert.equal(named.duplicate.id, first.id)
  // confirming adds it
  assert.equal((await call(ann, 'POST', '/brain', file('copy-of-holidays.txt', 'Fifteen public holidays for everyone', { force: '1' }))).code, 201)
  // a typed document and a decision follow the same rule
  assert.equal((await call(boss, 'POST', '/brain', text('Onboarding', 'Step one', { kind: 'document' }))).code, 201)
  assert.equal((await call(boss, 'POST', '/brain', text('onboarding', 'Another text', { kind: 'document' }))).code, 409)
  assert.equal((await call(boss, 'POST', '/brain', text('Onboarding', 'A decision with the same name'))).code, 409)
  assert.equal((await call(boss, 'POST', '/brain', text('Onboarding', 'Step one', { kind: 'document', force: 'true' }))).code, 201)
  // the same name in another project is a different document
  assert.equal((await call(ann, 'POST', '/brain', text('Onboarding', 'For the secret project', { kind: 'document', project: secret }))).code, 201)
  // nothing is revealed about what the person cannot see: Bob is not in "Secret"
  const hidden = await call(ann, 'POST', '/brain', file('plan.txt', 'Only for the secret project', { project: secret }))
  assert.equal(hidden.code, 201)
  const probe = await call(bob, 'POST', '/brain', file('anything.txt', 'Only for the secret project'))
  assert.equal(probe.code, 201, 'Bob is not told that this exists')
  assert.equal((await call(bob, 'POST', '/brain', file('again.txt', 'Only for the secret project'))).code, 409, 'but his own copy is visible to him')
})
