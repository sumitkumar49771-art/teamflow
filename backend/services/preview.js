// "Preview": walks an automation's blocks with sample data and says what each block WOULD do.
// Nothing is saved, sent or called, so it is safe to use before saving (unlike a test run, which really runs the blocks).
const G = require('../utils/graph')

const host = (url) => {
  try {
    return new URL(url).host
  } catch {
    return 'the web address'
  }
}
const LIMIT = 60

// project: { name, status, owner, members } with names filled in; people: [{ _id, name }]; me: the person asking (the sample assignee)
function preview({ nodes, edges }, { project, people, me, emailReady, sample = {} }) {
  const byId = new Map(nodes.map((n) => [n.id, n])),
    steps = []
  const trigger = nodes.find((n) => G.isTrigger(n.type))
  const task = {
    id: '',
    title: 'Sample task',
    description: 'A sample task',
    priority: sample.priority || 'High',
    status: sample.status || (trigger.type === 'task_review' ? 'Review' : trigger.type === 'task_done' ? 'Done' : 'To Do'),
    dueDate: '',
    assignee: { id: me.id, name: me.name, email: me.email },
  }
  const fields = Object.fromEntries(G.formFields(trigger.config || {}).map((f) => [f.key, `Sample ${f.label}`]))
  const base = {
    test: true,
    firedAt: new Date().toISOString(),
    user: me,
    fields,
    body: { example: 'value', items: ['one', 'two', 'three'] },
    query: {},
    task,
    daysLeft: Number(trigger.config?.days ?? 2),
    tasks: { total: 5 },
    newProject: { id: '', name: 'Sample project' },
  }
  const ctx0 = {
    ...base,
    trigger: base,
    project: { id: '', name: trigger.type === 'project_created' ? 'Sample project' : project.name },
    automation: { name: 'Preview' },
  }
  const nameOf = (id) => people.find((p) => String(p._id) === String(id))?.name || 'someone'
  const who = (v) => (v === G.LEAD ? `the project lead (${project.ownerName})` : v === G.ASSIGNEE ? `the task assignee (${me.name} in this sample)` : nameOf(v))
  const add = (n, status, message) => steps.push({ node: n.id, type: n.type, label: G.LABELS[n.type], status, message })
  const SAY = {
    task: (c, ctx) =>
      `Would create the task “${G.render(c.title, ctx)}” for ${who(c.assignee)}, due in ${Number(c.dueDays) || 0} day(s), priority ${c.priority || 'Medium'}`,
    notify: (c, ctx) => `Would notify ${who(c.user)}: “${G.render(c.message, ctx)}”`,
    assign: (c) => `Would assign the task to ${who(c.user)}`,
    task_status: (c, ctx) => `Would move the task from ${ctx.task.status} to ${c.status}`,
    project_status: (c) => `Would change the project from ${project.status || 'its current status'} to ${c.status}`,
    email: (c, ctx) => `Would email ${G.emailList(G.render(c.to, ctx)).join(', ') || 'nobody yet'}: “${G.render(c.subject, ctx)}”`,
    http: (c, ctx) => `Would send ${c.method || 'GET'} to ${host(G.render(c.url, ctx))} (nothing is sent in a preview)`,
    database: (c) => `Would save a record in “${G.slug(c.table) || 'records'}”`,
  }
  function visit(id, ctx) {
    const n = byId.get(id)
    if (!n || steps.length >= LIMIT) return
    const c = n.config || {}
    if (n.type === 'if') {
      const field = String(c.field || '').replace(/^\{\{\s*|\s*\}\}$/g, ''),
        val = G.get(ctx, field),
        ok = G.test(c.op, val, G.render(c.value, ctx))
      add(
        n,
        'ok',
        `${field} (“${G.show(val)}” in this sample) ${G.OP_TEXT[c.op] || c.op} ${G.render(c.value, ctx)}: ${ok ? 'yes, continues' : 'no, stops here unless the No side is connected'}`
      )
      return G.nextIds(edges, n.id, ok ? 'yes' : 'no').forEach((x) => visit(x, ctx))
    }
    if (n.type === 'loop') {
      const list =
        c.mode === 'times' ? Array.from({ length: Math.min(Math.max(Number(c.times) || 1, 1), G.LIMITS.loop) }, (_x, i) => i + 1) : G.get(ctx, c.source)
      if (!Array.isArray(list)) {
        add(n, 'warn', `“${c.source}” is not a list in the sample data, so a real run would stop here with an error unless the data has one`)
        return
      }
      add(n, 'ok', `Would repeat ${list.length} time(s). The steps inside are shown once, for the first item`)
      G.nextIds(edges, n.id, 'each').forEach((x) => visit(x, { ...ctx, item: list[0], index: 1 }))
      return G.nextIds(edges, n.id, 'done').forEach((x) => visit(x, ctx))
    }
    if (n.type === 'wait') {
      add(n, 'ok', `Would pause this path for ${G.human(c)}, then continue`)
      return G.nextIds(edges, n.id, 'out').forEach((x) => visit(x, ctx))
    }
    const problem = G.problem(n)
    if (problem) add(n, 'warn', `Not ready: ${problem}`)
    else if (n.type === 'email' && !emailReady) add(n, 'warn', `${SAY.email(c, ctx)}. Email is not set up on the server yet, so this cannot be turned on`)
    else add(n, 'ok', SAY[n.type](c, ctx))
    if (n.type === 'task') return G.nextIds(edges, n.id, 'out').forEach((x) => visit(x, { ...ctx, newTask: { id: '', title: G.render(c.title, ctx) } }))
    if (n.type === 'task_status') return G.nextIds(edges, n.id, 'out').forEach((x) => visit(x, { ...ctx, task: { ...ctx.task, status: c.status } }))
    G.nextIds(edges, n.id, 'out').forEach((x) => visit(x, ctx))
  }
  add(trigger, 'ok', when(trigger, project))
  G.nextIds(edges, trigger.id, 'out').forEach((x) => visit(x, ctx0))
  const issue = G.firstProblem(nodes)
  return { steps, ready: !issue && !(nodes.some((n) => n.type === 'email') && !emailReady), problem: issue, truncated: steps.length >= LIMIT }
}
function when(t, project) {
  const c = t.config || {}
  return (
    {
      task_created: 'Starts when someone creates a task in this project',
      task_review: 'Starts when a task is moved to Review',
      task_done: 'Starts when a task is marked Done (once per task)',
      deadline_near: `Starts, once per task, when its due date is ${Number(c.days ?? 2) === 0 ? 'today' : `within ${c.days ?? 2} day(s)`} and it is not Done`,
      all_tasks_done: 'Starts when the last open task is marked Done',
      project_created: `Starts when you create a new project. The steps then work on the new project, not on “${project.name}”`,
      user_signup: 'Starts when someone registers (admins only)',
      webhook: 'Starts when another app sends data to the webhook address',
      form: 'Starts when someone submits the form',
      schedule: c.mode === 'daily' ? `Starts every day at ${c.at || '09:00'} (the time zone you saved it in)` : `Starts every ${c.every || 60} minute(s)`,
    }[t.type] || G.LABELS[t.type]
  )
}
module.exports = { preview }
