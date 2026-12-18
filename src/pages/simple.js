// Pure helpers (no React) for the simple "Workflow Builder" panel: one trigger, optional conditions, then one or more actions.
// A simple automation is saved as the same block graph the canvas editor uses, so both editors can open every automation
// that is a straight line (trigger -> conditions -> actions). Anything with branches, loops or waits is "advanced".

const uid = (p = 'n') => p + Math.random().toString(36).slice(2, 9)

export const TASK_TRIGGERS = ['task_created', 'task_review', 'task_done', 'deadline_near']
// [type, label]. Only triggers that make sense without extra setup in the simple panel
export const TRIGGERS = [
  ['task_created', 'Task Created'], ['task_review', 'Task Moved to Review'], ['task_done', 'Task Completed'], ['deadline_near', 'Task Deadline Near'],
  ['all_tasks_done', 'All Tasks Completed'], ['project_created', 'New Project Created'],
  ['schedule', 'On a Schedule'], ['webhook', 'Incoming Webhook'], ['form', 'Form Submitted'],
]
export const TRIGGER_INIT = {
  task_created: {}, task_review: {}, task_done: {}, deadline_near: { days: 2 }, all_tasks_done: {}, project_created: {},
  schedule: { mode: 'interval', every: 60, at: '09:00' }, webhook: {}, form: { title: 'Request form', fields: 'Name\nEmail\nMessage' },
}
// [type, label, needs a task]
export const ACTIONS = [
  ['notify', 'Send Notification', false], ['assign', 'Assign Task', true], ['task', 'Create Task', false], ['task_status', 'Change Task Status', true],
<<<<<<< HEAD
  ['project_status', 'Update Project Status', false], ['email', 'Send Email', false], ['http', 'Call a Web Address (webhook)', false],
=======
  ['project_status', 'Update Project Status', false], ['email', 'Send Email', false], ['http', 'Call a Web Address (webhook)', false], ['wait', 'Wait (delay)', false],
>>>>>>> a348609 (Add preview, builder test run and wait action)
]
export const ACTION_INIT = {
  notify: { message: '', user: '@lead' }, assign: { user: '@lead' }, task: { title: '', description: '', assignee: '@lead', dueDays: 3, priority: 'Medium' },
  task_status: { status: 'Review' }, project_status: { status: 'Completed' }, email: { to: '', subject: '', body: '' },
<<<<<<< HEAD
  http: { method: 'POST', url: '', headers: '', body: '{"automation": "{{automation.name}}"}' },
=======
  http: { method: 'POST', url: '', headers: '', body: '{"automation": "{{automation.name}}"}' }, wait: { amount: 5, unit: 'minutes' },
>>>>>>> a348609 (Add preview, builder test run and wait action)
}
export const CONDITION_FIELDS = {
  'task.priority': { label: 'Priority', options: ['High', 'Medium', 'Low'] },
  'task.status': { label: 'Status', options: ['To Do', 'In Progress', 'Review', 'Done'] },
  'task.title': { label: 'Title' }, 'task.assignee.name': { label: 'Assignee' }, 'project.name': { label: 'Project name' },
}
export const COND_OPS = [['eq', 'is'], ['ne', 'is not'], ['contains', 'contains']]
export const conditionFieldsFor = (trigger) => (TASK_TRIGGERS.includes(trigger) ? Object.keys(CONDITION_FIELDS) : ['project.name'])
export const newCondition = (trigger) => { const field = conditionFieldsFor(trigger)[0]; return { id: uid('c'), field, op: 'eq', value: CONDITION_FIELDS[field].options?.[0] || '' } }
export const newAction = (type = 'notify') => ({ id: uid('a'), type, config: { ...ACTION_INIT[type] } })
export const blankDraft = () => ({ name: '', enabled: true, trigger: { type: 'task_review', config: {} }, conditions: [], actions: [newAction('notify')] })

const SIMPLE_TRIGGERS = new Set(TRIGGERS.map(([t]) => t))
const SIMPLE_ACTIONS = new Set(ACTIONS.map(([t]) => t))
const ALL_TRIGGERS = new Set([...SIMPLE_TRIGGERS, 'user_signup'])

// draft -> { nodes, edges } in the shape the server wants
export function toGraph(d, tz = 0) {
  const nodes = [], edges = []; let y = 20, prev = null
  const add = (type, config) => {
    const id = uid(); nodes.push({ id, type, x: 240, y, config }); y += 130
    if (prev) edges.push({ id: uid('e'), source: prev.id, sourceHandle: prev.handle, target: id })
    prev = { id, handle: type === 'if' ? 'yes' : 'out' }
  }
  add(d.trigger.type, d.trigger.type === 'schedule' ? { ...d.trigger.config, tz } : { ...d.trigger.config })
  for (const c of d.conditions) add('if', { field: c.field, op: c.op, value: c.value })
  for (const a of d.actions) add(a.type, { ...a.config })
  return { nodes, edges }
}

// saved automation -> draft, or null when it is not a straight line the simple panel can show
export function fromRule(r) {
  const nodes = r.nodes || [], edges = r.edges || []
  const trig = nodes.find((n) => ALL_TRIGGERS.has(n.type)); if (!trig || !SIMPLE_TRIGGERS.has(trig.type)) return null
  const byId = new Map(nodes.map((n) => [n.id, n])), seen = new Set([trig.id]), conditions = [], actions = []
  let cur = trig
  for (;;) {
    const handle = cur.type === 'if' ? 'yes' : 'out'
    const outs = edges.filter((e) => e.source === cur.id), next = outs.filter((e) => (e.sourceHandle || 'out') === handle)
    if (outs.length !== next.length || next.length > 1) return null // a branch, or something hanging off the "No" side
    if (!next.length) break
    const n = byId.get(next[0].target); if (!n || seen.has(n.id)) return null
    seen.add(n.id); const c = n.config || {}
    if (n.type === 'if') {
      if (actions.length || !CONDITION_FIELDS[c.field] || !COND_OPS.some(([o]) => o === c.op)) return null
      conditions.push({ id: n.id, field: c.field, op: c.op, value: c.value ?? '' })
    } else if (SIMPLE_ACTIONS.has(n.type)) actions.push({ id: n.id, type: n.type, config: { ...ACTION_INIT[n.type], ...c } })
    else return null
    cur = n
  }
  if (seen.size !== nodes.length) return null // blocks that are not on the line
  return { _id: r._id, name: r.name, enabled: r.enabled, trigger: { type: trig.type, config: { ...TRIGGER_INIT[trig.type], ...(trig.config || {}) } }, conditions, actions: actions.length ? actions : [newAction('notify')], hookToken: r.hookToken }
}

// ---- words ---------------------------------------------------------------------------------------------------------
const TRIGGER_WORDS = {
  task_created: 'Task Created', task_review: 'Task Moved to Review', task_done: 'Task Completed', all_tasks_done: 'All Tasks Completed', project_created: 'New Project Created',
  user_signup: 'User Sign-up', webhook: 'Incoming Webhook', form: 'Form Submitted',
}
export const triggerPill = ({ type, config: c = {} }) => (type === 'deadline_near' ? `${c.days ?? 2} Day${Number(c.days ?? 2) === 1 ? '' : 's'} Before Due` : type === 'schedule' ? (c.mode === 'daily' ? `Daily at ${c.at || '09:00'}` : `Every ${c.every || 60} min`) : TRIGGER_WORDS[type] || type)
export const actionPill = ({ type, config: c = {} }) => ({
  notify: 'Send Notification', assign: c.user === '@lead' ? 'Assign to Lead' : 'Assign Task', task: 'Create Task', task_status: `Change Status to ${c.status || '…'}`,
<<<<<<< HEAD
  project_status: 'Update Project Status', email: 'Send Email', http: 'Call Web Address', database: 'Save Record', wait: 'Wait', loop: 'Loop',
=======
  project_status: 'Update Project Status', email: 'Send Email', http: 'Call Web Address', database: 'Save Record', wait: `Wait ${c.amount || ''} ${c.unit || ''}`.trim(), loop: 'Loop',
>>>>>>> a348609 (Add preview, builder test run and wait action)
}[type] || type)
const lineOf = (r) => {
  const nodes = r.nodes || [], trigger = nodes.find((n) => ALL_TRIGGERS.has(n.type)); const rest = nodes.filter((n) => n !== trigger)
  return { trigger, ifs: rest.filter((n) => n.type === 'if'), acts: rest.filter((n) => n.type !== 'if').sort((a, b) => (a.y || 0) - (b.y || 0)) }
}
// the two pills of a rule row: "Trigger: Task Created", "Action: Assign to Lead" (+2 more)
export function pillsOf(r) {
  const { trigger, acts } = lineOf(r)
  const more = acts.length > 1 ? ` +${acts.length - 1}` : ''
  return { trigger: trigger ? triggerPill(trigger) : '—', action: acts.length ? actionPill(acts[0]) + more : 'No action yet', first: acts[0]?.type || trigger?.type }
}
const roleWord = (v, people) => (v === '@lead' ? 'the project lead' : v === '@assignee' ? 'the task assignee' : people.find((p) => p._id === v)?.name || 'someone')
const WHEN = {
  task_created: 'a task is created', task_review: 'a task moves to Review', task_done: 'a task is completed', all_tasks_done: 'all tasks are completed', project_created: 'a new project is created',
  user_signup: 'someone signs up', webhook: 'another app calls the webhook', form: 'the form is submitted',
}
const THEN = (n, people) => {
  const c = n.config || {}
  return ({
    notify: `notify ${roleWord(c.user, people)}`, assign: `assign the task to ${roleWord(c.user, people)}`, task: `create the task “${c.title || '…'}”`,
    task_status: `move the task to ${c.status || '…'}`, project_status: `set the project to ${c.status || '…'}`, email: 'send an email', http: 'call a web address',
<<<<<<< HEAD
    database: 'save a record', wait: 'wait', loop: 'repeat some steps',
=======
    database: 'save a record', wait: `wait ${c.amount || '…'} ${c.unit || ''}`.trim(), loop: 'repeat some steps',
>>>>>>> a348609 (Add preview, builder test run and wait action)
  })[n.type] || n.type
}
// "When a task moves to Review, notify the project lead."
export function sentenceOf(r, people = []) {
  const { trigger, ifs, acts } = lineOf(r); if (!trigger) return ''
  const c = trigger.config || {}
  const when = trigger.type === 'deadline_near' ? `a task is ${Number(c.days ?? 2) === 0 ? 'due today' : `${c.days ?? 2} day${Number(c.days) === 1 ? '' : 's'} from its deadline`}`
    : trigger.type === 'schedule' ? (c.mode === 'daily' ? `it is ${c.at || '09:00'} every day` : `every ${c.every || 60} minutes pass`) : WHEN[trigger.type]
  const then = acts.length ? acts.map((n) => THEN(n, people)).join(', then ') : 'do nothing yet'
  return `When ${when}${ifs.length ? ' and the conditions match' : ''}, ${then}.`
}

// ---- templates -------------------------------------------------------------------------------------------------------
const T = (id, name, blurb, tone, rule) => ({ id, name, blurb, tone, rule })
const act = (type, config = {}) => ({ type, config: { ...ACTION_INIT[type], ...config } })
export const TEMPLATES = [
  T('auto-assign', 'Auto Assign Task', 'Assign task to the project lead when created', 'blue',
    { name: 'Task Assignment on Creation', trigger: { type: 'task_created', config: {} }, conditions: [], actions: [act('assign', { user: '@lead' })] }),
  T('deadline', 'Deadline Reminder', 'Notify the assignee before the deadline (e.g., 2 days)', 'green',
    { name: 'Deadline Alert', trigger: { type: 'deadline_near', config: { days: 2 } }, conditions: [], actions: [act('notify', { user: '@assignee', message: '“{{task.title}}” is due in {{daysLeft}} day(s)' })] }),
  T('project-status', 'Update Project Status', 'Change project status when all tasks are done', 'orange',
    { name: 'Project Completion Update', trigger: { type: 'all_tasks_done', config: {} }, conditions: [], actions: [act('project_status', { status: 'Completed' })] }),
  T('to-review', 'Move to Review', "Move task to 'Review' when marked complete", 'purple',
    { name: 'Move to Review', trigger: { type: 'task_done', config: {} }, conditions: [], actions: [act('task_status', { status: 'Review' })] }),
  T('review-ping', 'Review Notification', 'Tell the project lead when a task moves to Review', 'blue',
    { name: 'Send Review Notification', trigger: { type: 'task_review', config: {} }, conditions: [], actions: [act('notify', { user: '@lead', message: '“{{task.title}}” is ready for review' })] }),
  T('starter-tasks', 'New Project Starter Tasks', 'Create default tasks in every new project you make', 'green',
    { name: 'Default Tasks for New Projects', trigger: { type: 'project_created', config: {} }, conditions: [], actions: [
      act('task', { title: 'Kickoff meeting for {{project.name}}', assignee: '@lead', dueDays: 2 }), act('task', { title: 'Define scope and goals', assignee: '@lead', dueDays: 4 }), act('task', { title: 'Plan milestones', assignee: '@lead', dueDays: 7 })] }),
  T('high-priority', 'High Priority Alert', 'Notify the lead when a High priority task is created', 'orange',
    { name: 'High Priority Alert', trigger: { type: 'task_created', config: {} }, conditions: [{ field: 'task.priority', op: 'eq', value: 'High' }], actions: [act('notify', { user: '@lead', message: 'High priority task created: {{task.title}}' })] }),
  T('call-out', 'Tell Another App', 'Call a web address when a task is completed', 'purple',
    { name: 'Notify External App', trigger: { type: 'task_done', config: {} }, conditions: [], actions: [act('http', { method: 'POST', body: '{"task": "{{task.title}}", "project": "{{project.name}}"}' })] }),
]
// a template as an unsaved draft, with fresh ids
export const draftFromTemplate = (t) => ({
  name: t.rule.name, enabled: true, trigger: { type: t.rule.trigger.type, config: { ...TRIGGER_INIT[t.rule.trigger.type], ...t.rule.trigger.config } },
  conditions: t.rule.conditions.map((c) => ({ ...c, id: uid('c') })), actions: t.rule.actions.map((a) => ({ id: uid('a'), type: a.type, config: { ...a.config } })),
})
