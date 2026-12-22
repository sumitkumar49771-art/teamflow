const { test } = require('node:test')
const assert = require('node:assert')
const { assess, confidence } = require('../utils/risk')
const { matchNotes } = require('../utils/riskLinks')

const now = Date.parse('2026-12-14T10:00:00Z'),
  ago = (d) => new Date(now - d * 864e5)
const project = { members: ['a'], dueDate: ago(2) }
const task = (o) => ({ createdAt: ago(20), updatedAt: ago(20), status: 'To Do', priority: 'High', dueDate: ago(3), ...o })

test('risk: no tasks is "not enough data"', () => assert.equal(assess(project, [], { now }).score, null))
test('risk: overdue work is high risk, finished work is not', () => {
  assert.equal(assess(project, [task()], { now }).level, 'High')
  assert.equal(assess(project, [task({ status: 'Done', completedAt: ago(1) })], { now }).score, 0)
})
test('risk: more people and more days never raise the score', () => {
  const tasks = [task({ status: 'Done', completedAt: ago(1) }), ...Array.from({ length: 8 }, () => task({ assignee: 'a', dueDate: ago(-9) }))]
  const p = { members: ['a'], dueDate: ago(-10) }
  assert.ok(assess(p, tasks, { now, addPeople: 3, addDays: 90 }).score < assess(p, tasks, { now }).score)
})

// --- Risk Predictor page: factors, on-time chance, confidence ---
const live = { members: ['a'], createdAt: ago(60), dueDate: ago(-10) }
const mk = (i, o) => ({ _id: `t${i}`, createdAt: ago(30), updatedAt: ago(30), status: 'To Do', priority: 'Medium', assignee: 'a', dueDate: ago(-5), ...o })
const busy = [...Array.from({ length: 3 }, (_, i) => mk(i, { status: 'Done', completedAt: ago(2) })), ...Array.from({ length: 12 }, (_, i) => mk(10 + i))]

test('risk: every factor is 0-100 and has a detail sentence', () => {
  const a = assess(live, busy, { now })
  assert.deepEqual(a.factors.map((f) => f.key).sort(), ['deadline', 'dependencies', 'resource', 'scope', 'workload'])
  for (const f of a.factors) {
    assert.ok(f.value >= 0 && f.value <= 100)
    assert.ok(f.detail.length > 10)
  }
  assert.deepEqual(
    a.factors.map((f) => f.value),
    [...a.factors.map((f) => f.value)].sort((x, y) => y - x)
  ) // worst first
})
test('risk: a task that waits for an open task raises the dependency factor; scope grows with new tasks', () => {
  const dep = (a) => assess(live, a, { now }).factors.find((f) => f.key === 'dependencies').value
  assert.equal(dep(busy), 0)
  assert.ok(dep(busy.map((t, i) => (i === 5 ? { ...t, dependsOn: ['t11'] } : t))) > 0)
  const scope = (a) => assess(live, a, { now }).factors.find((f) => f.key === 'scope').value
  assert.ok(scope([...busy, ...Array.from({ length: 6 }, (_, i) => mk(50 + i, { createdAt: ago(3) }))]) > scope(busy))
})
test('risk: on-time chance falls as the forecast finish passes the deadline; no deadline = no chance', () => {
  const slow = assess(live, busy, { now }),
    fast = assess(live, [...busy.slice(0, 3), mk(99)], { now })
  assert.ok(fast.success > slow.success)
  assert.equal(assess({ ...live, dueDate: null }, busy, { now }).success, null)
  assert.equal(assess(live, busy.slice(0, 3), { now }).success, 100) // nothing left to do
  const [lo, hi] = slow.delayRange
  assert.ok(lo <= slow.delay && slow.delay <= hi)
})
test('risk: confidence is Low with little saved history, High only with history, tasks and speed', () => {
  const a = assess(live, busy, { now })
  const few = confidence(a, 2)
  assert.equal(few.level, 'Low')
  assert.ok(few.reasons.some((r) => /saved risk records/.test(r)))
  const rich = [...Array.from({ length: 8 }, (_, i) => mk(i, { status: 'Done', completedAt: ago(2) })), ...Array.from({ length: 10 }, (_, i) => mk(20 + i))]
  assert.equal(confidence(assess(live, rich, { now }), 30).level, 'High')
  assert.equal(confidence(assess(live, [], { now }), 30).level, 'Low') // no tasks is never "confident"
  assert.equal(confidence(assess(live, rich, { now }), 3).level, 'Low') // plenty of tasks, but only 3 days of saved records
  assert.equal(confidence(assess(live, rich, { now }), 10).level, 'Medium')
})
test('risk links: Company Brain notes are matched to the top factors only, once each', () => {
  const notes = [
    { _id: 'n1', kind: 'decision', title: 'Deadline extension policy', text: 'When the schedule slips we agree an extension with the client.' },
    { _id: 'n2', kind: 'document', title: 'Lunch menu', text: 'Pizza on Friday.' },
    { _id: 'n3', kind: 'document', title: 'Staffing', text: 'Use a contractor when capacity is short; keep the deadline in view.' },
  ]
  const factors = [
    { key: 'deadline', name: 'Deadline Pressure', value: 90 },
    { key: 'resource', name: 'Resource Shortage', value: 75 },
    { key: 'scope', name: 'Scope Changes', value: 10 },
  ]
  const hits = matchNotes(notes, factors)
  assert.deepEqual(
    hits.map((h) => [h.id, h.factor]),
    [
      ['n1', 'deadline'],
      ['n3', 'deadline'],
    ]
  )
  assert.ok(!hits.some((h) => h.id === 'n2'))
})
