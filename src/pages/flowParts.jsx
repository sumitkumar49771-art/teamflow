// Pieces of the automation builder: block catalogue, canvas node shapes and small helpers.
import { Handle, Position } from '@xyflow/react'
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Columns3,
  Database,
  Eye,
  FileText,
  Flag,
  FolderPlus,
  GitBranch,
  Globe,
  ListPlus,
  Mail,
  Minus,
  Repeat,
  Send,
  Timer,
  UserCheck,
  UserPlus,
  Webhook,
} from 'lucide-react'

export const TONE = {
  emerald: 'bg-emerald-100 text-emerald-600',
  amber: 'bg-amber-100 text-amber-600',
  rose: 'bg-rose-100 text-rose-500',
  blue: 'bg-blue-100 text-blue-600',
  sky: 'bg-sky-100 text-sky-600',
  violet: 'bg-violet-100 text-violet-600',
  slate: 'bg-slate-100 text-slate-600',
}
export const uid = (p = 'n') => p + Math.random().toString(36).slice(2, 9)
export const OPS = [
  ['eq', 'is'],
  ['ne', 'is not'],
  ['contains', 'contains'],
  ['gt', 'is greater than'],
  ['lt', 'is less than'],
  ['exists', 'has a value'],
  ['empty', 'is empty'],
]
const opText = Object.fromEntries(OPS)
const PRIORITY = [
  ['High', 'High'],
  ['Medium', 'Medium'],
  ['Low', 'Low'],
]
export const TASK_STATUS = [
  ['To Do', 'To Do'],
  ['In Progress', 'In Progress'],
  ['Review', 'Review'],
  ['Done', 'Done'],
]
export const PROJECT_STATUS = [
  ['Planning', 'Planning'],
  ['In Progress', 'In Progress'],
  ['On Track', 'On Track'],
  ['Review', 'Review'],
  ['Completed', 'Completed'],
]
// people can also be a role, looked up when the automation runs
export const ROLES = [
  ['@lead', 'Project lead'],
  ['@assignee', 'Task assignee'],
]
export const TASK_TRIGGERS = ['task_done', 'task_created', 'task_review', 'deadline_near']

// fields: how the settings panel is drawn. kind: text | area | json | select | person | number | time
export const SPEC = {
  task_done: {
    title: 'Task done',
    Icon: CheckCircle2,
    tone: 'emerald',
    trigger: true,
    init: {},
    note: 'Runs when a task in this project is marked Done. Each automation acts once per task, even if the task is reopened.',
  },
  task_created: { title: 'Task created', Icon: ListPlus, tone: 'emerald', trigger: true, init: {}, note: 'Runs when someone creates a task in this project.' },
  schedule: {
    title: 'Schedule',
    Icon: Clock,
    tone: 'emerald',
    trigger: true,
    init: { mode: 'interval', every: 60, at: '09:00' },
    note: 'Runs by the clock. The server checks every 20 seconds, so allow a short delay.',
    fields: [
      {
        k: 'mode',
        label: 'Repeat',
        kind: 'select',
        options: [
          ['interval', 'Every few minutes'],
          ['daily', 'Every day'],
        ],
      },
      { k: 'every', label: 'Every (minutes)', kind: 'number', min: 1, show: (c) => c.mode !== 'daily' },
      { k: 'at', label: 'At (your local time)', kind: 'time', show: (c) => c.mode === 'daily' },
    ],
  },
  form: {
    title: 'Form submit',
    Icon: FileText,
    tone: 'emerald',
    trigger: true,
    init: { title: 'Request form', fields: 'Name\nEmail\nMessage' },
    note: 'Gives you a public page with a form. Each submit starts the automation.',
    fields: [
      { k: 'title', label: 'Form title', kind: 'text' },
      { k: 'fields', label: 'Fields (one per line)', kind: 'area', rows: 4, hint: 'A field called "Full name" is available as {{trigger.fields.full_name}}.' },
    ],
  },
  webhook: {
    title: 'Webhook',
    Icon: Webhook,
    tone: 'violet',
    trigger: true,
    init: {},
    note: 'Runs when another app sends data to the address below. The data is available as {{trigger.body.…}}.',
  },
  user_signup: {
    title: 'User sign-up',
    Icon: UserPlus,
    tone: 'emerald',
    trigger: true,
    admin: true,
    init: {},
    note: 'Runs when a new person registers in TeamFlow. Only admins can use this trigger.',
  },
  task_review: { title: 'Moved to Review', Icon: Eye, tone: 'emerald', trigger: true, init: {}, note: 'Runs when a task in this project is moved to Review.' },
  deadline_near: {
    title: 'Deadline near',
    Icon: CalendarClock,
    tone: 'emerald',
    trigger: true,
    init: { days: 2 },
    note: 'Runs once per task when its due date is within this many days (checked every minute). Finished tasks are skipped. Use {{daysLeft}} in messages.',
    fields: [{ k: 'days', label: 'Days before the due date', kind: 'number', min: 0 }],
  },
  all_tasks_done: {
    title: 'All tasks done',
    Icon: CheckCheck,
    tone: 'emerald',
    trigger: true,
    init: {},
    note: 'Runs when the last open task of this project is marked Done.',
  },
  project_created: {
    title: 'New project',
    Icon: FolderPlus,
    tone: 'emerald',
    trigger: true,
    init: {},
    note: 'Runs when you create a new project. Keep this automation in one of your existing projects: its blocks then work on the NEW project, for example to add default tasks.',
  },
  task: {
    title: 'Create task',
    Icon: ClipboardPlus,
    tone: 'amber',
    init: { title: '', description: '', assignee: '', dueDays: 3, priority: 'Medium' },
    fields: [
      { k: 'title', label: 'Task title', kind: 'text', placeholder: 'e.g. Review: {{task.title}}' },
      { k: 'description', label: 'Description', kind: 'area', rows: 2 },
      { k: 'assignee', label: 'Assign to', kind: 'person' },
      { k: 'dueDays', label: 'Due in (days)', kind: 'number', min: 0 },
      { k: 'priority', label: 'Priority', kind: 'select', options: PRIORITY },
    ],
  },
  notify: {
    title: 'Notify',
    Icon: Bell,
    tone: 'rose',
    init: { message: '', user: '' },
    fields: [
      { k: 'message', label: 'Message', kind: 'text', placeholder: 'e.g. {{task.title}} is ready for review' },
      { k: 'user', label: 'Notify', kind: 'person' },
    ],
  },
  assign: {
    title: 'Assign task',
    Icon: UserCheck,
    tone: 'blue',
    init: { user: '@lead' },
    note: 'Assigns the task that started this automation.',
    fields: [{ k: 'user', label: 'Assign to', kind: 'person' }],
  },
  task_status: {
    title: 'Change task status',
    Icon: ArrowRightLeft,
    tone: 'violet',
    init: { status: 'Review' },
    note: 'Moves the task that started this automation to another column. "Moved to Review" automations hear about it.',
    fields: [{ k: 'status', label: 'New status', kind: 'select', options: TASK_STATUS }],
  },
  project_status: {
    title: 'Update project status',
    Icon: Columns3,
    tone: 'amber',
    init: { status: 'Completed' },
    fields: [{ k: 'status', label: 'New project status', kind: 'select', options: PROJECT_STATUS }],
  },
  email: {
    title: 'Send email',
    Icon: Mail,
    tone: 'blue',
    init: { to: '', subject: '', body: '' },
    fields: [
      { k: 'to', label: 'To (up to 5, comma separated)', kind: 'text', placeholder: 'name@example.com or {{task.assignee.email}}' },
      { k: 'subject', label: 'Subject', kind: 'text' },
      { k: 'body', label: 'Email body (HTML)', kind: 'area', rows: 5, mono: true },
    ],
  },
  http: {
    title: 'HTTP request',
    Icon: Globe,
    tone: 'sky',
    init: { method: 'GET', url: '', headers: '', body: '' },
    fields: [
      { k: 'method', label: 'Method', kind: 'select', options: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => [m, m]) },
      { k: 'url', label: 'URL', kind: 'text', placeholder: 'https://example.com/api' },
      { k: 'headers', label: 'Headers (JSON)', kind: 'area', rows: 2, mono: true, placeholder: '{"Authorization": "Bearer …"}' },
      {
        k: 'body',
        label: 'Body (JSON or text)',
        kind: 'area',
        rows: 3,
        mono: true,
        show: (c) => c.method !== 'GET',
        hint: 'The answer is available to the next blocks as {{http.status}} and {{http.body}}.',
      },
    ],
  },
  database: {
    title: 'Save record',
    Icon: Database,
    tone: 'amber',
    init: { table: 'records', data: '{}' },
    fields: [
      { k: 'table', label: 'Table name', kind: 'text' },
      { k: 'data', label: 'Record (JSON)', kind: 'area', rows: 4, mono: true, hint: 'For example {"title": "{{task.title}}"}' },
    ],
  },
  if: {
    title: 'If / else',
    Icon: GitBranch,
    tone: 'blue',
    init: { field: '', op: 'eq', value: '' },
    note: 'Yes continues from the left point, No from the right point.',
    fields: [
      { k: 'field', label: 'Check this value', kind: 'text', list: true, placeholder: 'e.g. task.priority' },
      { k: 'op', label: 'Condition', kind: 'select', options: OPS },
      { k: 'value', label: 'Compared with', kind: 'text', show: (c) => !['exists', 'empty'].includes(c.op) },
    ],
  },
  loop: {
    title: 'Loop',
    Icon: Repeat,
    tone: 'emerald',
    init: { mode: 'list', source: '', times: 3 },
    note: '"Each" runs once per item (inside it {{item}} and {{index}} are available), then "Done" continues. Up to 50 times.',
    fields: [
      {
        k: 'mode',
        label: 'Repeat',
        kind: 'select',
        options: [
          ['list', 'For each item in a list'],
          ['times', 'A fixed number of times'],
        ],
      },
      { k: 'source', label: 'List to go through', kind: 'text', list: true, placeholder: 'e.g. trigger.body.items', show: (c) => c.mode !== 'times' },
      { k: 'times', label: 'How many times', kind: 'number', min: 1, show: (c) => c.mode === 'times' },
    ],
  },
  wait: {
    title: 'Wait',
    Icon: Timer,
    tone: 'slate',
    init: { amount: 5, unit: 'minutes' },
    note: 'Pauses this path and continues later, even if the server restarts. Up to 30 days.',
    fields: [
      { k: 'amount', label: 'For', kind: 'number', min: 1 },
      {
        k: 'unit',
        label: 'Unit',
        kind: 'select',
        options: [
          ['seconds', 'Seconds'],
          ['minutes', 'Minutes'],
          ['hours', 'Hours'],
          ['days', 'Days'],
        ],
      },
    ],
  },
}
export const isTrigger = (t) => !!SPEC[t]?.trigger
export const HANDLES = { if: ['yes', 'no'], loop: ['each', 'done'] }

// [label, icon, tone, block type, settings to start with]. Every entry is a block the server already runs; "Priority Check" is an If / else
// that starts out checking the task priority, and "Send to Slack" is an HTTP request to a Slack incoming-webhook address.
export const PALETTE = [
  [
    'Triggers',
    [
      ['Task Created', ListPlus, 'emerald', 'task_created'],
      ['Task Deadline Near', CalendarClock, 'emerald', 'deadline_near'],
      ['Task Completed', CheckCircle2, 'emerald', 'task_done'],
      ['Moved to Review', Eye, 'emerald', 'task_review'],
      ['All Tasks Done', CheckCheck, 'emerald', 'all_tasks_done'],
      ['Project Created', FolderPlus, 'emerald', 'project_created'],
      ['Schedule', Clock, 'emerald', 'schedule'],
      ['Form Submit', FileText, 'emerald', 'form'],
      ['Webhook', Webhook, 'violet', 'webhook'],
      ['User Sign-up', UserPlus, 'emerald', 'user_signup'],
    ],
  ],
  [
    'Conditions',
    [
      ['If / Else', GitBranch, 'violet', 'if'],
      ['Priority Check', Flag, 'violet', 'if', { field: 'task.priority', op: 'eq', value: 'High' }],
    ],
  ],
  [
    'Actions',
    [
      ['Send Notification', Bell, 'rose', 'notify'],
      ['Send Email', Mail, 'blue', 'email'],
      ['Create Task', ClipboardPlus, 'amber', 'task'],
      ['Assign Task', UserCheck, 'blue', 'assign'],
      ['Update Task', ArrowRightLeft, 'violet', 'task_status'],
      ['Update Project', Columns3, 'amber', 'project_status'],
      ['Send to Slack', Send, 'sky', 'http', { method: 'POST', body: '{"text": "{{automation.name}}: {{task.title}}"}' }],
      ['HTTP Request', Globe, 'sky', 'http'],
      ['Save Record', Database, 'amber', 'database'],
    ],
  ],
  [
    'Logic',
    [
      ['Loop', Repeat, 'emerald', 'loop'],
      ['Wait / Delay', Timer, 'slate', 'wait'],
    ],
  ],
]

// values a block can use, depending on what starts the automation
export const varsFor = (trigger) => {
  const t = trigger?.type
  const c = trigger?.config || {}
  const own = TASK_TRIGGERS.includes(t)
    ? [
        'task.title',
        'task.priority',
        'task.status',
        'task.dueDate',
        'task.assignee.name',
        'task.assignee.email',
        ...(t === 'deadline_near' ? ['daysLeft'] : []),
      ]
    : t === 'all_tasks_done'
      ? ['tasks.total']
      : t === 'user_signup'
        ? ['user.name', 'user.email']
        : t === 'form'
          ? String(c.fields || '')
              .split('\n')
              .map((l) =>
                l
                  .trim()
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '_')
                  .replace(/^_+|_+$/g, '')
              )
              .filter(Boolean)
              .map((k) => `trigger.fields.${k}`)
          : t === 'webhook'
            ? ['trigger.body', 'trigger.query']
            : ['trigger.firedAt']
  return [...own, 'project.name', 'automation.name']
}

const host = (u) => {
  try {
    return new URL(u).host
  } catch {
    return u || '…'
  }
}
export const whoName = (people, id) => ROLES.find(([v]) => v === id)?.[1] || people.find((p) => p._id === id)?.name
const named = whoName
export const describe = ({ type, config: c = {} }, people) =>
  ({
    task_done: 'When a task is Done',
    task_created: 'When a task is created',
    task_review: 'When a task moves to Review',
    deadline_near: `${c.days ?? 2} day(s) before the due date`,
    all_tasks_done: 'When all tasks are done',
    project_created: 'When a new project is created',
    assign: `→ ${named(people, c.user) || '?'}`,
    task_status: `→ ${c.status || '?'}`,
    project_status: `→ ${c.status || '?'}`,
    user_signup: 'When someone signs up',
    webhook: 'When called from outside',
    schedule: c.mode === 'daily' ? `Every day at ${c.at || '09:00'}` : `Every ${c.every || 60} min`,
    form: `Form: ${c.title || 'untitled'}`,
    task: `${c.title || '…'} → ${named(people, c.assignee) || '?'}`,
    notify: `${c.message || '…'} → ${named(people, c.user) || '?'}`,
    email: c.to || '…',
    http: `${c.method || 'GET'} ${host(c.url)}`,
    database: `Save to ${c.table || 'records'}`,
    if: `${c.field || '…'} ${opText[c.op] || ''} ${['exists', 'empty'].includes(c.op) ? '' : c.value || ''}`.trim(),
    loop: c.mode === 'times' ? `${c.times} times` : `Each of ${c.source || '…'}`,
    wait: `${c.amount} ${c.unit}`,
  })[type]
const okId = (v) => /^[a-f\d]{24}$/i.test(String(v || '')) || v === '@lead' || v === '@assignee'
const json = (t) => {
  try {
    const o = JSON.parse(t)
    return !!o && typeof o === 'object' && !Array.isArray(o)
  } catch {
    return false
  }
}
// what is still missing before the block can go live (same rules as the server)
export const problemOf = ({ type, config: c = {} }) =>
  ({
    schedule: c.mode === 'daily' && !/^\d{1,2}:\d{2}$/.test(c.at || '') ? 'Choose a time' : '',
    form: String(c.fields || '').trim() ? '' : 'Add at least one field',
    task: !c.title?.trim() ? 'Add a task title' : !okId(c.assignee) ? 'Choose who gets the task' : '',
    notify: !c.message?.trim() ? 'Write a message' : !okId(c.user) ? 'Choose who to notify' : '',
    assign: okId(c.user) ? '' : 'Choose who gets the task',
    email: !String(c.to || '').trim() ? 'Add a recipient' : !c.subject?.trim() ? 'Add a subject' : !c.body?.trim() ? 'Write the email' : '',
    http: !/^https?:\/\/\S+/i.test(String(c.url || '').trim())
      ? 'Add a URL starting with http:// or https://'
      : c.headers?.trim() && !json(c.headers)
        ? 'Headers must be a JSON object'
        : '',
    database: json(c.data) ? '' : 'The record must be a JSON object',
    if: c.field?.trim() ? '' : 'Choose what to check',
    loop: c.mode === 'times' || c.source?.trim() ? '' : 'Say which list to go through',
  })[type] || ''

// ---- canvas nodes -------------------------------------------------------------------------------------------------
const dot = { width: 10, height: 10, background: '#ffffff', border: '2px solid #6366f1' }
const Warn = () => (
  <span className="flex items-center gap-1 text-amber-600">
    <AlertTriangle size={11} />
    Needs setup
  </span>
)
const Pill = ({ tone, children, style }) => (
  <span style={style} className={`absolute -bottom-6 -translate-x-1/2 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-sm ${tone}`}>
    {children}
  </span>
)
// colour of the frame: starting block blue, condition purple, everything else light blue; the selected one is ringed
const frame = (kind, selected) =>
  `${kind === 'trigger' ? 'border-blue-500' : kind === 'if' ? 'border-violet-500' : 'border-blue-300'} ${selected ? 'shadow-[0_0_0_4px_rgba(99,102,241,.22)]' : 'shadow-sm shadow-slate-300/60'}`

export function CardNode({ data, selected }) {
  const s = SPEC[data.type]
  const Icon = s.Icon
  return (
    <div
      className={`relative flex h-[68px] w-[250px] items-center gap-3 rounded-2xl border-2 bg-white px-3 text-left ${frame(s.trigger ? 'trigger' : 'action', selected)}`}
    >
      {!s.trigger && <Handle type="target" position={Position.Top} style={dot} />}
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${TONE[s.tone]}`}>
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-slate-900">{s.trigger ? `Trigger: ${s.title}` : s.title}</span>
        <span className="block truncate text-[12px] leading-4 text-slate-500">
          {data.problem ? (
            <Warn />
          ) : (
            <>
              {data.live !== undefined && <span className={data.live ? 'text-emerald-500' : 'text-slate-400'}>● </span>}
              {data.sub}
            </>
          )}
        </span>
      </span>
      {data.type === 'loop' ? (
        <>
          <Handle type="source" id="each" position={Position.Bottom} style={{ ...dot, left: '28%' }} />
          <Handle type="source" id="done" position={Position.Bottom} style={{ ...dot, left: '72%' }} />
          <Pill tone="bg-emerald-500" style={{ left: '28%' }}>
            Each
          </Pill>
          <Pill tone="bg-slate-400" style={{ left: '72%' }}>
            Done
          </Pill>
        </>
      ) : (
        <Handle type="source" id="out" position={Position.Bottom} style={dot} />
      )}
    </div>
  )
}

// the condition: a card like the others, with a green "Yes" and a red "No" branch point at the bottom
export function IfNode({ data, selected }) {
  const s = SPEC.if
  const Icon = s.Icon
  return (
    <div className={`relative flex h-[68px] w-[250px] items-center gap-3 rounded-2xl border-2 bg-white px-3 text-left ${frame('if', selected)}`}>
      <Handle type="target" position={Position.Top} style={dot} />
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${TONE.violet}`}>
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-slate-900">Condition</span>
        <span className="block truncate text-[12px] leading-4 text-slate-500">{data.problem ? <Warn /> : data.sub}</span>
      </span>
      <Handle type="source" id="yes" position={Position.Bottom} style={{ ...dot, left: '25%' }} />
      <Handle type="source" id="no" position={Position.Bottom} style={{ ...dot, left: '75%' }} />
      <Pill tone="bg-emerald-500" style={{ left: '25%' }}>
        Yes
      </Pill>
      <Pill tone="bg-rose-500" style={{ left: '75%' }}>
        No
      </Pill>
    </div>
  )
}

// not a saved block: shows where a path stops. "finish" ends a path that was built; "skip" is a Yes / No branch left empty (nothing happens there).
export function EndNode({ data }) {
  const skip = data.kind === 'skip'
  return (
    <div className={`flex h-[52px] w-[170px] items-center gap-2.5 rounded-2xl border-2 bg-white px-3 ${skip ? 'border-slate-300' : 'border-emerald-400'}`}>
      <Handle type="target" position={Position.Top} style={{ ...dot, opacity: 0 }} isConnectable={false} />
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${skip ? 'bg-slate-200 text-slate-500' : 'bg-emerald-500 text-white'}`}>
        {skip ? <Minus size={16} /> : <CheckCircle2 size={17} />}
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold leading-4 text-slate-800">End</span>
        {skip && <span className="block text-[11px] leading-3 text-slate-500">Do nothing</span>}
      </span>
    </div>
  )
}
export const nodeTypes = { card: CardNode, if: IfNode, end: EndNode }
