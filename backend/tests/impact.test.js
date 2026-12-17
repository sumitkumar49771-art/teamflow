const { test } = require('node:test')
const assert = require('node:assert')
const { analyze, loops } = require('../utils/impact')

const now = Date.parse('2026-12-16T10:00:00Z')
const task = (_id, due, o) => ({ _id, title: _id, status: 'To Do', priority: 'Medium', createdAt: new Date(now - 864e5), dueDate: new Date(due), ...o })
const project = { members: [], dueDate: new Date('2026-12-20') }
const tasks = [task('api', '2026-12-18'), task('app', '2026-12-19', { dependsOn: ['api'] }), task('docs', '2026-12-20', { dependsOn: ['app'] }), task('other', '2026-12-17')]

test('impact: a delay travels down the dependency chain', () => {
  const r = analyze(project, tasks, 'api', { type: 'delay', value: 2 }, now)
  assert.deepEqual(r.affected.map((t) => t.id), ['app', 'docs'])
  assert.equal(r.delay, 2)
})
test('impact: circles are refused', () => {
  assert.equal(loops(tasks, 'api', ['docs']), true)
  assert.equal(loops(tasks, 'other', ['docs']), false)
})
