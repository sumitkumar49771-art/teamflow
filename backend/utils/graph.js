// Pure helpers for the automation builder: block catalogue, validation, templates, conditions, schedule times.
// No database or network in here, so everything can be unit-tested.
const crypto = require('crypto')
const { httpError } = require('./http')

const TRIGGERS = [
  'task_done',
  'task_created',
  'task_review',
  'deadline_near',
  'all_tasks_done',
  'project_created',
  'user_signup',
  'schedule',
  'webhook',
  'form',
]
const TASK_TRIGGERS = ['task_done', 'task_created', 'task_review', 'deadline_near'] // triggers that come with a task ({{task.title}} ...)
const ACTIONS = ['task', 'notify', 'assign', 'task_status', 'project_status', 'email', 'http', 'database']
const LOGIC = ['if', 'loop', 'wait']
const LABELS = {
  task_done: 'Task done',
  task_created: 'Task created',
  task_review: 'Task moved to Review',
  deadline_near: 'Deadline near',
  all_tasks_done: 'All tasks done',
  project_created: 'New project',
  user_signup: 'User sign-up',
  schedule: 'Schedule',
  webhook: 'Webhook',
  form: 'Form submit',
  task: 'Create task',
  notify: 'Notify',
  assign: 'Assign task',
  task_status: 'Change task status',
  project_status: 'Update project status',
  email: 'Send email',
  http: 'HTTP request',
  database: 'Save record',
  if: 'If / else',
  loop: 'Loop',
  wait: 'Wait',
}
const HANDLES = { if: ['yes', 'no'], loop: ['each', 'done'] }
const LIMITS = { nodes: 40, edges: 80, steps: 100, loop: 50, configBytes: 6000, waitMax: 30 * 864e5 }
const OPS = ['eq', 'ne', 'contains', 'gt', 'lt', 'exists', 'empty']
const OP_TEXT = { eq: 'is', ne: 'is not', contains: 'contains', gt: 'is greater than', lt: 'is less than', exists: 'has a value', empty: 'is empty' }
const UNIT_MS = { seconds: 1e3, minutes: 6e4, hours: 36e5, days: 864e5 }
const PRIORITIES = ['High', 'Medium', 'Low']
const TASK_STATUSES = ['To Do', 'In Progress', 'Review', 'Done']
const PROJECT_STATUSES = ['Planning', 'In Progress', 'On Track', 'Review', 'Completed']
// a person can be a real id, or one of two roles that are looked up when the automation runs
const LEAD = '@lead',
  ASSIGNEE = '@assignee'
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

const isId = (v) => /^[a-f\d]{24}$/i.test(String(v || ''))
const isWho = (v) => isId(v) || v === LEAD || v === ASSIGNEE
const handlesOf = (type) => HANDLES[type] || ['out']
const isTrigger = (type) => TRIGGERS.includes(type)
const newToken = () => crypto.randomBytes(18).toString('base64url')
const slug = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)

// ---- templates: {{task.title}} ------------------------------------------------------------------------------------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
// only own properties are readable, so templates can never reach prototypes or constructors
const get = (obj, path) =>
  String(path || '')
    .replace(/^\{\{\s*|\s*\}\}$/g, '')
    .split('.')
    .filter(Boolean)
    .reduce((o, k) => (o !== null && typeof o === 'object' && has(o, k) ? o[k] : undefined), obj)
const show = (v) => (v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const render = (text, ctx, html) => String(text ?? '').replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_m, p) => (html ? esc(show(get(ctx, p))) : show(get(ctx, p))))
// walks parsed JSON and fills in every string; a value that is exactly "{{path}}" keeps its type (number, list ...)
const deep = (v, ctx) => {
  if (typeof v === 'string') {
    const m = v.match(/^\{\{\s*([\w.-]+)\s*\}\}$/)
    return m ? (get(ctx, m[1]) ?? '') : render(v, ctx)
  }
  if (Array.isArray(v)) return v.map((x) => deep(x, ctx))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, ctx)]))
  return v
}
const parseObject = (text, what) => {
  let o
  try {
    o = JSON.parse(text)
  } catch {
    throw new Error(`${what} must be valid JSON`)
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(`${what} must be a JSON object, like {"key": "value"}`)
  return o
}

// ---- conditions ---------------------------------------------------------------------------------------------------
const filled = (a) => a !== undefined && a !== null && a !== ''
const lower = (a) => show(a).toLowerCase()
function test(op, a, b) {
  switch (op) {
    case 'eq':
      return lower(a) === lower(b)
    case 'ne':
      return lower(a) !== lower(b)
    case 'contains':
      return lower(a).includes(lower(b))
    case 'gt':
      return Number(a) > Number(b)
    case 'lt':
      return Number(a) < Number(b)
    case 'exists':
      return filled(a)
    case 'empty':
      return !filled(a)
    default:
      return false
  }
}

// ---- time ---------------------------------------------------------------------------------------------------------
const waitMs = (c) => Math.min(Math.max(Number(c.amount) || 0, 0) * (UNIT_MS[c.unit] || 0), LIMITS.waitMax)
const human = (c) => `${Number(c.amount)} ${Number(c.amount) === 1 ? String(c.unit).replace(/s$/, '') : c.unit}`
// tz is the browser's getTimezoneOffset() (minutes, UTC minus local), so "daily at 09:00" means 09:00 for the person who set it
function nextRun(c, from = new Date()) {
  if (c.mode === 'daily') {
    const [h, m] = String(c.at || '09:00')
      .split(':')
      .map(Number)
    const d = new Date(from)
    d.setUTCHours(0, 0, 0, 0)
    d.setUTCMinutes((((h * 60 + m + (Number(c.tz) || 0)) % 1440) + 1440) % 1440)
    if (d <= from) d.setUTCDate(d.getUTCDate() + 1)
    return d
  }
  return new Date(from.getTime() + Math.max(1, Number(c.every) || 60) * 6e4)
}
const formFields = (c) =>
  String(c.fields || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((label) => ({ label: label.slice(0, 60), key: slug(label) }))
    .filter((f) => f.key)

// ---- per-block config: clean (shape + size) and problems (what is missing before it can go live) -------------------
const S = (max) => ['s', max]
const N = (min, max, def) => ['n', min, max, def]
const E = (list, def) => ['e', list, def]
const SHAPE = {
  task_done: {},
  task_created: {},
  task_review: {},
  all_tasks_done: {},
  project_created: {},
  user_signup: {},
  webhook: {},
  deadline_near: { days: N(0, 30, 2) },
  schedule: { mode: E(['interval', 'daily'], 'interval'), every: N(1, 10080, 60), at: S(5), tz: N(-840, 840, 0) },
  form: { title: S(80), fields: S(700) },
  task: { title: S(200), description: S(1000), assignee: S(24), dueDays: N(0, 365, 3), priority: E(PRIORITIES, 'Medium') },
  notify: { message: S(200), user: S(24) },
  assign: { user: S(24) },
  task_status: { status: E(TASK_STATUSES, 'Review') },
  project_status: { status: E(PROJECT_STATUSES, 'Completed') },
  email: { to: S(300), subject: S(150), body: S(5000) },
  http: { method: E(METHODS, 'GET'), url: S(500), headers: S(1000), body: S(3000) },
  database: { table: S(40), data: S(3000) },
  if: { field: S(100), op: E(OPS, 'eq'), value: S(200) },
  loop: { mode: E(['list', 'times'], 'list'), source: S(100), times: N(1, LIMITS.loop, 3) },
  wait: { amount: N(1, 100000, 5), unit: E(Object.keys(UNIT_MS), 'minutes') },
}
function clean(type, c = {}) {
  const out = {}
  for (const [k, [kind, a, b, d]] of Object.entries(SHAPE[type])) {
    const v = c[k]
    if (kind === 's') out[k] = v === undefined || v === null ? '' : String(v).slice(0, a)
    else if (kind === 'n') out[k] = Number.isFinite(Number(v)) && v !== '' && v !== null ? Math.min(Math.max(Number(v), a), b) : d
    else out[k] = a.includes(v) ? v : b
  }
  return out
}
const emailList = (text) =>
  String(text || '')
    .split(/[,;\s]+/)
    .filter(Boolean)
const EMAIL = /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/
const isJsonObject = (t) => {
  try {
    const o = JSON.parse(t)
    return !!o && typeof o === 'object' && !Array.isArray(o)
  } catch {
    return false
  }
}
function problem(n) {
  const c = n.config || {}
  switch (n.type) {
    case 'schedule':
      return c.mode === 'daily' && !/^\d{1,2}:\d{2}$/.test(c.at) ? 'choose a time' : ''
    case 'form':
      return formFields(c).length ? '' : 'add at least one field'
    case 'task':
      return !c.title?.trim() ? 'add a task title' : !isWho(c.assignee) ? 'choose who gets the task' : ''
    case 'notify':
      return !c.message?.trim() ? 'write a message' : !isWho(c.user) ? 'choose who to notify' : ''
    case 'assign':
      return isWho(c.user) ? '' : 'choose who gets the task'
    case 'email':
      return !emailList(c.to).length ? 'add a recipient' : !c.subject?.trim() ? 'add a subject' : !c.body?.trim() ? 'write the email' : ''
    case 'http':
      return /^https?:\/\/\S+/i.test(String(c.url || '').trim())
        ? c.headers?.trim() && !isJsonObject(c.headers)
          ? 'headers must be a JSON object'
          : ''
        : 'add a URL starting with http:// or https://'
    case 'database':
      return !c.data?.trim() || !isJsonObject(c.data) ? 'data must be a JSON object' : ''
    case 'if':
      return c.field?.trim() ? '' : 'choose what to check'
    case 'loop':
      return c.mode === 'times' || c.source?.trim() ? '' : 'say which list to loop over'
    default:
      return ''
  }
}

// ---- the graph ----------------------------------------------------------------------------------------------------
const nextIds = (edges, id, handle) => edges.filter((e) => e.source === id && e.sourceHandle === handle).map((e) => e.target)
function hasCycle(nodes, edges) {
  const state = new Map()
  const out = (id) => edges.filter((e) => e.source === id).map((e) => e.target)
  const visit = (id) => {
    if (state.get(id) === 1) return true
    if (state.get(id) === 2) return false
    state.set(id, 1)
    const loop = out(id).some(visit)
    state.set(id, 2)
    return loop
  }
  return nodes.some((n) => visit(n.id))
}
// turns whatever the browser sent into a safe, normalised graph, or throws a 400 that says what is wrong
function normalize(rawNodes, rawEdges) {
  if (!Array.isArray(rawNodes) || !Array.isArray(rawEdges)) throw httpError(400, 'The automation has no blocks')
  if (rawNodes.length > LIMITS.nodes) throw httpError(400, `Use at most ${LIMITS.nodes} blocks`)
  if (rawEdges.length > LIMITS.edges) throw httpError(400, `Use at most ${LIMITS.edges} connections`)
  const ids = new Set()
  const nodes = rawNodes.map((n) => {
    if (!n || !/^[\w-]{1,40}$/.test(String(n.id)) || ids.has(n.id)) throw httpError(400, 'A block has a missing or repeated id')
    if (!SHAPE[n.type]) throw httpError(400, 'Unknown block type')
    ids.add(n.id)
    const c = clean(n.type, n.config)
    if (JSON.stringify(c).length > LIMITS.configBytes) throw httpError(400, 'A block has too much text')
    const pos = (v) => Math.min(Math.max(Number(v) || 0, -5000), 5000)
    return { id: n.id, type: n.type, x: pos(n.x), y: pos(n.y), config: c }
  })
  const triggers = nodes.filter((n) => isTrigger(n.type))
  if (triggers.length !== 1) throw httpError(400, 'An automation needs exactly one trigger')
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const seen = new Set()
  const edges = rawEdges.map((e, i) => {
    const from = byId.get(e?.source),
      to = byId.get(e?.target)
    if (!from || !to || from === to) throw httpError(400, 'A connection points to a missing block')
    if (isTrigger(to.type)) throw httpError(400, 'Nothing can connect into the trigger')
    const handle = e.sourceHandle || handlesOf(from.type)[0]
    if (!handlesOf(from.type).includes(handle)) throw httpError(400, 'A connection starts from an unknown output')
    const key = `${from.id}|${handle}|${to.id}`
    if (seen.has(key)) throw httpError(400, 'The same connection appears twice')
    seen.add(key)
    return { id: /^[\w-]{1,40}$/.test(String(e.id)) ? e.id : `e${i}`, source: from.id, sourceHandle: handle, target: to.id }
  })
  if (hasCycle(nodes, edges)) throw httpError(400, 'Connections cannot form a circle. Use a Loop block to repeat steps')
  return { nodes, edges, trigger: triggers[0] }
}
// what must be filled in before an automation may go live
function firstProblem(nodes) {
  for (const n of nodes) {
    const p = problem(n)
    if (p) return `${LABELS[n.type]}: ${p}`
  }
  // blocks that work on "the task" need a trigger that brings one
  const hasTask = TASK_TRIGGERS.includes(nodes.find((n) => isTrigger(n.type))?.type)
  for (const n of nodes) {
    if (!hasTask && (n.type === 'assign' || n.type === 'task_status'))
      return `${LABELS[n.type]}: needs a trigger that has a task (task created, moved to Review, done, or deadline near)`
    if (!hasTask && [n.config?.user, n.config?.assignee].includes(ASSIGNEE)) return `${LABELS[n.type]}: "Task assignee" only exists when the trigger has a task`
  }
  return ''
}

// rules saved by the first editor (one fixed chain) are shown and run as a graph
function legacyToGraph(r) {
  const nodes = [],
    edges = []
  let y = 40
  const add = (id, type, config) => {
    nodes.push({ id, type, x: 300, y, config: clean(type, config) })
    y += 130
  }
  add('t', 'task_done', {})
  let prev = ['t', 'out']
  const link = (to) => edges.push({ id: `e${edges.length}`, source: prev[0], sourceHandle: prev[1], target: to })
  if (r.priority) {
    add('c1', 'if', { field: 'task.priority', op: 'eq', value: r.priority })
    link('c1')
    prev = ['c1', 'yes']
  }
  if (r.titleHas) {
    add('c2', 'if', { field: 'task.title', op: 'contains', value: r.titleHas })
    link('c2')
    prev = ['c2', 'yes']
  }
  if (r.taskTitle || r.assignee) {
    add('a', 'task', { title: r.taskTitle, assignee: String(r.assignee || ''), dueDays: r.dueDays ?? 3 })
    link('a')
    prev = ['a', 'out']
  }
  if (r.message || r.notifyUser) {
    add('n', 'notify', { message: r.message, user: String(r.notifyUser || '') })
    link('n')
  }
  return { nodes, edges }
}
const graphOf = (wf) => (wf.nodes && wf.nodes.length ? { nodes: wf.nodes, edges: wf.edges || [] } : legacyToGraph(wf))

module.exports = {
  PRIORITIES,
  TRIGGERS,
  TASK_TRIGGERS,
  TASK_STATUSES,
  PROJECT_STATUSES,
  LEAD,
  ASSIGNEE,
  isWho,
  ACTIONS,
  LOGIC,
  LABELS,
  LIMITS,
  OPS,
  OP_TEXT,
  HANDLES,
  handlesOf,
  isTrigger,
  isId,
  newToken,
  slug,
  esc,
  get,
  show,
  render,
  deep,
  parseObject,
  test,
  waitMs,
  human,
  nextRun,
  formFields,
  emailList,
  EMAIL,
  clean,
  problem,
  firstProblem,
  normalize,
  nextIds,
  legacyToGraph,
  graphOf,
}
