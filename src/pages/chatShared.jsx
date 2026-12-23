import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { Check, CheckCheck, Sparkles, Users } from 'lucide-react'
import { addTask } from '../store'
import { Field, Modal, btn, clock, dayKey, fmt, grad, inputCls } from '../ui'
import { dkInput } from './projectParts'

export const EMPTY = []

// the same six the server accepts (escapes, so the heart keeps its emoji form)
export const REACTIONS = ['\u{1F44D}', '\u2764\uFE0F', '\u{1F602}', '\u{1F62E}', '\u{1F622}', '\u{1F64F}']

export const EMOJIS = ['😀', '😂', '😊', '😍', '🥰', '😎', '🤔', '😮', '😢', '😡', '👍', '👎', '👏', '🙌', '🙏', '💪', '🔥', '🎉', '✅', '❌', '❤️', '💯', '🚀', '👀']

export const kb = (n = 0) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export const MAX_FILE = 5 * 1024 * 1024

export const MAX_VOICE = 120 // seconds

export const dur = (s = 0) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

// Safari cannot play webm/opus, so offer Cloudinary's mp3 version of the same recording as a fallback source
export const mp3 = (url) => (url.includes('/video/upload/') ? url.replace(/\.[a-z0-9]+$/i, '.mp3') : null)

export const firstName = (n = '') => n.split(' ')[0]

export const dmKey = (a, b) => [a, b].sort().join('_') // the same key the server uses for a private chat

const yesterday = () => dayKey(new Date(Date.now() - 864e5))

export const when = (at) => {
  // time in the chat list: clock today, then "Yesterday", weekday, date
  if (!at) return ''
  const d = new Date(at)
  const k = dayKey(d)
  if (k === dayKey()) return clock(d)
  if (k === yesterday()) return 'Yesterday'
  return Date.now() - d < 6 * 864e5 ? d.toLocaleDateString('en-IN', { weekday: 'short' }) : fmt(d)
}

export const dayLabel = (iso) =>
  dayKey(new Date(iso)) === dayKey()
    ? 'Today'
    : dayKey(new Date(iso)) === yesterday()
      ? 'Yesterday'
      : new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// colours that follow the light / dark switch (tokens live in index.css)
export const box = 'rounded-2xl border border-pj-line bg-pj-panel shadow-sm shadow-slate-400/10 dark:shadow-none'

export const ghostBtn = 'grid h-9 w-9 place-items-center rounded-lg bg-pj-btn text-pj-fg2 hover:bg-pj-btnh hover:text-pj-fg disabled:opacity-40'

export const actionBtn =
  'flex w-full items-center justify-center gap-2 rounded-xl border border-pj-line bg-pj-btn px-3 py-2.5 text-sm font-medium text-pj-fg2 hover:bg-pj-btnh hover:text-pj-fg disabled:cursor-not-allowed disabled:opacity-50'

export const chipBtn =
  'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-pj-line bg-pj-btn px-3 py-1.5 text-xs font-medium text-pj-fg2 hover:bg-pj-btnh hover:text-pj-fg disabled:cursor-not-allowed disabled:opacity-50'

export const gradBtn = 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30 hover:brightness-110 active:brightness-95'

// ---- small pieces ----------------------------------------------------------
// a person's photo, or their initials when they have none; the green dot means online
export function Face({ name = '?', src, size = 36, online = false }) {
  const [bad, setBad] = useState(false)
  const ini = name
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {src && !bad ? (
        <img src={src} alt="" onError={() => setBad(true)} className="h-full w-full rounded-full object-cover" />
      ) : (
        <span
          style={{ fontSize: size / 2.7 }}
          className="grid h-full w-full place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 font-semibold text-white"
        >
          {ini}
        </span>
      )}
      {online && <i title="Online" className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0f1538]" />}
    </span>
  )
}

export const GroupIcon = ({ id = '', size = 40 }) => (
  <span style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${grad(id)} text-white`}>
    <Users size={size * 0.46} />
  </span>
)

export const AiIcon = ({ size = 40 }) => (
  <span
    style={{ width: size, height: size }}
    className="grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-fuchsia-500 text-white shadow-lg shadow-orange-500/25"
  >
    <Sparkles size={size * 0.5} />
  </span>
)

// text of a message: links become clickable and @names of the team are highlighted
export function Linked({ text, names = [], mine = false }) {
  const list = [...names].filter(Boolean).sort((a, b) => b.length - a.length)
  const re = new RegExp(`(https?://[^\\s]+${list.length ? `|@(?:${list.map(rx).join('|')})` : ''})`, 'gi')
  return text.split(re).map((p, i) => {
    if (i % 2 === 0) return p
    return /^https?:/i.test(p) ? (
      <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
        {p}
      </a>
    ) : (
      <span key={i} className={`rounded px-0.5 font-medium ${mine ? 'bg-white/20 text-white' : 'bg-sky-500/15 text-sky-700 dark:text-sky-200'}`}>
        {p}
      </span>
    )
  })
}

// one tick = sent, two grey = delivered to everyone, two blue = everyone has seen it (only on my own messages)
export function Ticks({ m, others }) {
  if (m.pending)
    return (
      <span className="opacity-60" title="Sending…">
        …
      </span>
    )
  if (m.deleted || !m.seenBy) return null
  const seen = m.seenBy.length >= others
  const got = m.deliveredTo.length >= others
  const Icon = got ? CheckCheck : Check
  const label = seen
    ? others > 1
      ? `Seen by all ${others}`
      : 'Seen'
    : got
      ? others > 1
        ? `Delivered to all ${others} (seen by ${m.seenBy.length})`
        : 'Delivered'
      : m.deliveredTo.length
        ? `Delivered to ${m.deliveredTo.length} of ${others}`
        : 'Sent'
  return (
    <Icon size={13} className={`inline ${seen ? 'text-sky-300' : 'text-indigo-200'}`} aria-label={label}>
      <title>{label}</title>
    </Icon>
  )
}

// chat -> work: turn a message (or what you typed) into a task. You pick the project (if more than one), who and when.
// projects: [{ id (plain project id), name, members: [{ id, name }] }]
export function TaskFromChat({ m, projects, me, onClose, dark = false }) {
  const dispatch = useDispatch()
  const base = m.blank ? m.text : (m.text || m.attachment?.name || 'Follow up').replace(/\s+/g, ' ').trim()
  const mine = (list) => (list.some((x) => x.id === me.id) ? me.id : '')
  const [f, setF] = useState({
    title: base.slice(0, 100),
    project: projects[0].id,
    assignee: mine(projects[0].members),
    priority: 'Medium',
    due: dayKey(new Date(Date.now() + 3 * 864e5)),
  })
  const members = projects.find((p) => p.id === f.project)?.members || []
  const input = dark ? dkInput : inputCls
  const submit = async (e) => {
    e.preventDefault()
    if (!f.title.trim()) return
    const r = await dispatch(
      addTask({
        title: f.title.trim(),
        project: f.project,
        assignee: f.assignee || null,
        priority: f.priority,
        col: 'To Do',
        due: f.due,
        desc: m.blank ? 'Created from chat' : `From chat, ${m.sender.name}: "${base.slice(0, 400)}"`,
      })
    )
    if (r.meta.requestStatus === 'fulfilled') onClose()
  }
  return (
    <Modal title={m.blank ? 'Create a task' : 'Make a task from this message'} dark={dark} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label="Task">
          <input autoFocus className={input} value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        {projects.length > 1 && (
          <Field label="Project">
            <select
              className={input}
              value={f.project}
              onChange={(e) => {
                const p = projects.find((x) => x.id === e.target.value)
                setF({ ...f, project: p.id, assignee: mine(p.members) })
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Assign to">
          <select className={input} value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })}>
            <option value="">Nobody yet</option>
            {members.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.id === me.id ? ' (you)' : ''}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority">
            <select className={input} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
              {['High', 'Medium', 'Low'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
          <Field label="Due">
            <input type="date" className={input} value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
          </Field>
        </div>
        <button className={`${btn} w-full justify-center`}>Create task</button>
      </form>
    </Modal>
  )
}

// a bubble that is being sent, or just arrived from someone else, slides in from its own side;
// history, and the server's confirmation of my own message, do not replay it
export const arrival = (m, mine) => (m.pending ? 'msg-in-r' : !mine && Date.now() - new Date(m.createdAt) < 10000 ? 'msg-in-l' : '')
