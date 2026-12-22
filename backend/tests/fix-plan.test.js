const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { assess, fixPlan } = require('../utils/risk')

describe('fix plan', () => {
  const now = Date.now(),
    day = 864e5
  const project = { owner: 'a', members: ['b'] }
  const task = (extra) => ({ status: 'To Do', priority: 'Medium', createdAt: new Date(now - 9 * day), dueDate: new Date(now - 3 * day), ...extra })
  it('only offers steps that really lower the score, best first', () => {
    const tasks = [task(), task({ assignee: 'a' })]
    const before = assess(project, tasks, { now }).score
    const plan = fixPlan(project, tasks, { now })
    assert.ok(plan.length >= 2)
    for (const f of plan) assert.equal(f.drop, before - f.score)
    assert.ok(plan.every((f, i) => f.drop > 0 && (!i || plan[i - 1].drop >= f.drop)))
  })
  it('has nothing to say about a project without tasks', () => assert.deepEqual(fixPlan(project, [], { now }), []))
})
