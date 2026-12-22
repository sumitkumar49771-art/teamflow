// Runs without a database: the two models are replaced with small fakes, so this checks only the rules of notify()
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')

const saved = []
const prefsOf = { off: { risk: false } } // user "off" switched risk notifications off
const stub = (file, exports) => {
  const id = require.resolve(path.join('..', file))
  require.cache[id] = { id, filename: id, loaded: true, exports }
}
stub('models/Notification.js', {
  insertMany: async (docs) => {
    const out = docs.map((d, i) => ({ ...d, _id: `n${saved.length + i}` }))
    saved.push(...out)
    return out
  },
})
stub('models/User.js', { find: ({ _id }) => ({ select: () => ({ lean: async () => _id.$in.map((id) => ({ _id: id, notifPrefs: prefsOf[id] })) }) }) })
const svc = require('../services/notify')

test.beforeEach(() => {
  saved.length = 0
})

test('an explicit type and title are saved and pushed over the socket', async () => {
  const pushed = []
  svc.setIo({ to: (room) => ({ emit: (ev, d) => pushed.push([room, ev, d.type]) }) })
  await svc.notify(['a'], 'Project "X" is at High Risk (72%).', '/projects/1', 'actor', { type: 'risk', title: 'Project Risk Alert' })
  assert.equal(saved[0].type, 'risk')
  assert.equal(saved[0].title, 'Project Risk Alert')
  assert.deepEqual(pushed, [['user:a', 'notification', 'risk']])
})

test('the type is guessed when a caller does not give one', async () => {
  svc.setIo(null)
  await svc.notify(['a'], 'Rahul sent you a message', '/chat?room=1', 'x')
  await svc.notify(['a'], 'Automation "Flow": you were assigned "T"', '/tasks', 'x')
  await svc.notify(['a'], 'Sam assigned you "T"', '/tasks', 'x')
  assert.deepEqual(
    saved.map((n) => n.type),
    ['chat', 'automation', 'task']
  )
})

test('people who switched a type off get nothing, others still do', async () => {
  svc.setIo(null)
  await svc.notify(['off', 'on'], 'Project "X" is at High Risk', '/projects/1', null, { type: 'risk' })
  assert.deepEqual(
    saved.map((n) => n.user),
    ['on']
  )
  await svc.notify(['off'], 'Sam assigned you "T"', '/tasks', null, { type: 'task' }) // only risk is off
  assert.equal(saved.length, 2)
})

test('the person who caused it is never notified', async () => {
  svc.setIo(null)
  await svc.notify(['me'], 'x', '/tasks', 'me', { type: 'task' })
  assert.equal(saved.length, 0)
})
