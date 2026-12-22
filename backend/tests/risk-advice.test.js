const { test } = require('node:test')
const assert = require('node:assert')
const { recommend, rise, historyRow } = require('../utils/riskAdvice')

const now = Date.parse('2026-12-14T10:00:00Z'),
  ago = (d) => new Date(now - d * 864e5)
const project = { owner: 'boss', members: ['a', 'b', 'c'], createdAt: ago(60) }
const team = [
  { _id: 'boss', name: 'Boss' },
  { _id: 'a', name: 'Asha' },
  { _id: 'b', name: 'Bilal' },
  { _id: 'c', name: 'Chen' },
]
const mk = (i, o) => ({
  _id: `t${i}`,
  title: `Task ${i}`,
  createdAt: ago(30),
  updatedAt: ago(30),
  status: 'To Do',
  priority: 'Medium',
  assignee: 'b',
  dueDate: ago(-20),
  ...o,
})

test('advice: a calm project gets no recommendation at all', () => {
  const r = recommend(project, [mk(1), mk(2, { assignee: 'c' }), mk(3, { assignee: 'a' })], { now, team })
  assert.equal(r.any, false)
  assert.equal(r.deadline.total, 0)
  assert.deepEqual(r.blockers, [])
  assert.deepEqual(r.overloaded, [])
  assert.equal(r.affected.total, 0)
})

test('advice: critical deadlines are overdue or due within 3 days, overdue first; finished tasks never count', () => {
  const r = recommend(
    project,
    [mk(1, { dueDate: ago(-2) }), mk(2, { dueDate: ago(4) }), mk(3, { dueDate: ago(-10) }), mk(4, { dueDate: ago(5), status: 'Done', completedAt: ago(6) })],
    { now, team }
  )
  assert.deepEqual(
    r.deadline.items.map((x) => x.id),
    ['t2', 't1']
  )
  assert.equal(r.deadline.items[0].overdue, true)
  assert.match(r.deadline.items[0].why, /4 day\(s\) overdue/)
  assert.equal(r.deadline.items[0].assignee, 'Bilal') // the name comes from the team list
})

test('advice: overloaded = 4+ open tasks and 1.5x the team average; unstarted tasks move to the emptiest teammate', () => {
  const heavy = Array.from({ length: 9 }, (_, i) => mk(i, { assignee: 'a', status: i < 2 ? 'In Progress' : 'To Do', dueDate: ago(-5 - i) }))
  const r = recommend(project, [...heavy, mk(20, { assignee: 'b' })], { now, team })
  assert.equal(r.overloaded.length, 1)
  const o = r.overloaded[0]
  assert.equal(o.name, 'Asha')
  assert.equal(o.open, 9)
  assert.match(o.why, /9 open task\(s\); the team average is 2\.5/)
  assert.ok(o.move.length > 0 && o.move.length <= 3)
  assert.ok(o.move.every((m) => m.to.id !== 'a' && !['t0', 't1'].includes(m.taskId))) // never to herself, never a task already in progress
  assert.ok(o.move.every((m) => m.to.name === 'Chen' || m.to.name === 'Boss' || m.to.name === 'Bilal'))
  // a person with only a few tasks is never flagged, even when others have none
  assert.equal(recommend(project, [mk(1, { assignee: 'a' }), mk(2, { assignee: 'a' }), mk(3, { assignee: 'a' })], { now, team }).overloaded.length, 0)
  // nobody to give work to: no one is "overloaded" in a one-person project
  assert.equal(recommend({ owner: 'a', members: [] }, heavy, { now, team: [{ _id: 'a', name: 'Asha' }] }).overloaded.length, 0)
})

test('advice: blockers are overdue tasks that others wait for, counted through the whole chain', () => {
  const tasks = [mk(1, { dueDate: ago(3) }), mk(2, { dependsOn: ['t1'] }), mk(3, { dependsOn: ['t2'] }), mk(4, { dueDate: ago(3) })] // t4 is overdue but nobody waits for it
  const r = recommend(project, tasks, { now, team })
  assert.equal(r.blockers.length, 1)
  assert.equal(r.blockers[0].id, 't1')
  assert.equal(r.blockers[0].blocks, 2)
  assert.match(r.blockers[0].why, /2 open task\(s\) wait for it/)
  // a dependency loop must not hang or count the task itself
  const loop = recommend(project, [mk(1, { dueDate: ago(3), dependsOn: ['t2'] }), mk(2, { dependsOn: ['t1'] })], { now, team })
  assert.equal(loop.blockers[0].blocks, 1)
})

test('advice: affected tasks list the reasons, worst first, and count all of them', () => {
  const tasks = [mk(1, { dueDate: ago(2), priority: 'High' }), mk(2, { assignee: null }), mk(3, { dependsOn: ['t1'] }), mk(4)]
  const r = recommend(project, tasks, { now, team })
  assert.equal(r.affected.total, 3)
  assert.deepEqual(
    r.affected.items.map((x) => x.id),
    ['t1', 't3', 't2']
  )
  assert.deepEqual(r.affected.items[0].flags, ['Overdue', 'High priority'])
  assert.deepEqual(r.affected.items[1].flags, ['Waits for an overdue task'])
  assert.equal(r.affected.items[2].assignee, 'No owner')
})

test('early warning: only a real rise of 15+ points on a saved past score, and never for a Low project', () => {
  assert.deepEqual(rise(50, 'Medium', { score: 30 }), { from: 30, to: 50, by: 20 })
  assert.equal(rise(44, 'Medium', { score: 30 }), null) // 14 points is not enough
  assert.equal(rise(50, 'Medium', null), null) // no saved row a week ago: nothing to compare with, nothing invented
  assert.equal(rise(50, 'Medium', { score: null }), null)
  assert.equal(rise(null, 'Not enough data', { score: 10 }), null)
  assert.equal(rise(25, 'Low', { score: 0 }), null)
})

test('history row: a saved record becomes a table row with its biggest factor; a no-data day shows no delay and no factor', () => {
  const row = historyRow({
    day: new Date('2026-12-10T00:00:00Z'),
    score: 54,
    level: 'Medium',
    success: 31,
    delay: 6,
    open: 10,
    factors: { deadline: 80, resource: 20, workload: 55 },
  })
  assert.deepEqual(row, { date: '2026-12-10', score: 54, success: 31, level: 'Medium', delay: 6, open: 10, top: { name: 'Deadline Pressure', value: 80 } })
  const empty = historyRow({ day: new Date('2026-12-11T00:00:00Z'), score: null, level: 'Not enough data', delay: 0, open: 0, factors: {} })
  assert.equal(empty.score, null)
  assert.equal(empty.delay, null)
  assert.equal(empty.top, null)
  assert.equal(empty.success, null)
})
