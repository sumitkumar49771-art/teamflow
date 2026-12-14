const { test } = require('node:test')
const assert = require('node:assert')
const { assess } = require('../utils/risk')

const now = Date.parse('2026-12-14T10:00:00Z'), ago = (d) => new Date(now - d * 864e5)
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
