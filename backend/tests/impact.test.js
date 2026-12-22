const { test } = require('node:test')
const assert = require('node:assert')
const { analyze, loops } = require('../utils/impact')

const now = Date.parse('2026-12-16T10:00:00Z')
const task = (_id, due, o) => ({ _id, title: _id, status: 'To Do', priority: 'Medium', createdAt: new Date(now - 864e5), dueDate: new Date(due), ...o })
const project = { members: [], dueDate: new Date('2026-12-20') }
const tasks = [
  task('api', '2026-12-18'),
  task('app', '2026-12-19', { dependsOn: ['api'] }),
  task('docs', '2026-12-20', { dependsOn: ['app'] }),
  task('other', '2026-12-17'),
]

test('impact: a delay travels down the dependency chain', () => {
  const r = analyze(project, tasks, 'api', { type: 'delay', value: 2 }, now)
  assert.deepEqual(
    r.affected.map((t) => t.id),
    ['app', 'docs']
  )
  assert.equal(r.delay, 2)
})
test('impact: circles are refused', () => {
  assert.equal(loops(tasks, 'api', ['docs']), true)
  assert.equal(loops(tasks, 'other', ['docs']), false)
})

const { score } = require('../utils/impact')
test('impact: the score grows with delay, people, tasks and risk, and stays inside 0-100', () => {
  const r = analyze(project, tasks, 'api', { type: 'delay', value: 2 }, now)
  const s = score(r, 4, 3)
  assert.ok(s.total > 0 && s.total <= 100)
  assert.deepEqual(Object.keys(s.parts), ['delay', 'team', 'work', 'risk'])
  const shift = [r.target, ...r.affected].reduce((n, t) => n + Math.round((t.to - t.from) / 864e5), 0)
  assert.equal(s.parts.delay, Math.round(((r.delay * 2 + shift) / 28) * 100))
  assert.ok(shift > 0, 'tasks that move later count even when the project end stays')
  assert.equal(s.parts.work, Math.round(((r.affected.length + 1) / 4) * 100)) // 3 affected + the task itself, of 4 open
  const huge = score({ delay: 90, people: Array(20).fill({}), affected: Array(50).fill({}), riskAfter: { level: 'High' } }, 5, 2)
  assert.ok(huge.total >= 95 && huge.total <= 100)
  const none = score({ delay: 0, people: [], affected: [], riskAfter: { level: 'Low' } }, 10, 5)
  assert.ok(none.total < 20)
  assert.equal(score({ delay: 0, people: [], affected: [], riskAfter: { level: 'Not enough data' } }, 0, 0).parts.risk, 40) // no division by zero
})
test('impact: a longer delay of a task scores higher, even if the project end does not move', () => {
  const small = score(analyze(project, tasks, 'other', { type: 'delay', value: 2 }, now), 4, 3)
  const big = score(analyze(project, tasks, 'api', { type: 'delay', value: 7 }, now), 4, 3)
  assert.ok(big.total > small.total, `${big.total} should be above ${small.total}`)
})
