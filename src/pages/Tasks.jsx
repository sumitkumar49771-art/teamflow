import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  MoreVertical,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Flame,
  Calendar,
  CheckCheck,
  CheckSquare,
  PlayCircle,
  Clock,
  AlertCircle,
  Zap,
  FolderOpen,
  Activity,
  ArrowRight,
  X,
} from 'lucide-react'

// header icon of the Tasks page: a clipboard with a checklist and a small spark
const TasksIcon = ({ size = 32 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="4.5" y="4" width="14" height="17" rx="3" fill="currentColor" fillOpacity=".16" />
    <rect x="8.5" y="2" width="6" height="4" rx="1.6" fill="currentColor" stroke="none" />
    <path d="M8 10.8l1.6 1.6 2.7-3.1" />
    <path d="M14.3 11.2h2.4" />
    <path d="M8 15.8l1.6 1.6 2.7-3.1" />
    <path d="M14.3 16.2h2.4" />
    <path d="M21 .6l.55 1.55 1.55.55-1.55.55L21 4.8l-.55-1.55-1.55-.55 1.55-.55z" fill="#fde68a" stroke="none" />
  </svg>
)
import { COLS, useMe, addTask, updateTask, moveTask, removeTask } from '../store'
import { api } from '../api'
import { Modal, Field, ask, btn, fmt, today, dayKey, Avatar, inputCls, Num } from '../ui'
import { colorOf, dkInput, ago, everyone, fmtLong } from './projectParts'

// ---------------- shared vocab ----------------
const prio = {
  High: 'bg-red-500/15 text-red-600 dark:text-red-400',
  Medium: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  Low: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
}
const PrioIcon = { High: ArrowUp, Medium: Flame, Low: ArrowDown }
const badge = {
  'To Do': 'bg-slate-500/25 text-pj-fg2',
  'In Progress': 'bg-blue-600 text-white',
  Review: 'bg-purple-600 text-white',
  Done: 'bg-emerald-600 text-white',
  Overdue: 'bg-red-600 text-white',
}
const RANK = { High: 0, Medium: 1, Low: 2 }
const PER_PAGE = 6

const isLate = (t) => t.col !== 'Done' && !!t.due && t.due < today()
const shown = (t) => (isLate(t) ? 'Overdue' : t.col) // the status the person sees: a missed deadline outranks the column
const parse = (d) => {
  const [y, m, x] = d.split('-').map(Number)
  return new Date(y, m - 1, x)
}
const daysTo = (d) => Math.round((parse(d) - parse(today())) / 864e5)
const dueText = (t) => {
  if (!t.due) return 'No deadline'
  if (t.col === 'Done') return 'Completed'
  const n = daysTo(t.due)
  if (n === 0) return 'Due today'
  if (n === 1) return 'Due tomorrow'
  return n > 0 ? `Due in ${n} days` : `${-n} day${n === -1 ? '' : 's'} overdue`
}

// the task as the person may change it: the server enforces the same rules (creator, assignee, project owner, admin)
function useRights() {
  const me = useMe()
  const projects = useSelector((s) => s.projects)
  return {
    change: (t) => me.access === 'admin' || t.assignee === me.id || t.createdBy === me.id || projects.find((p) => p.id === t.project)?.owner === me.id,
    remove: (t) => me.access === 'admin' || t.createdBy === me.id,
  }
}

// ---------------- Task form (also used by Project Details and Admin) ----------------
export function TaskModal({ task, onClose, dark = false }) {
  const dispatch = useDispatch()
  const me = useMe()
  const team = useSelector((s) => s.team)
  // only projects you may put work into: your own, ones you were added to (admins: all). Others would be refused by the server.
  const projects = useSelector((s) => s.projects).filter(
    (p) => me.access === 'admin' || p.owner === me.id || p.members.some((m) => m.id === me.id) || p.id === task?.project
  )
  const [f, setF] = useState({ title: '', desc: '', project: projects[0]?.id || '', assignee: me.id, priority: 'Medium', due: today(), col: 'To Do', ...task })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const cls = dark ? dkInput : inputCls
  const submit = async (e) => {
    e.preventDefault()
    if (!f.title.trim() || busy) return
    setBusy(true)
    const r = await dispatch(f.id ? updateTask({ ...f, title: f.title.trim() }) : addTask({ ...f, title: f.title.trim() }))
    setBusy(false)
    if (!r.error) onClose()
  }
  return (
    <Modal title={f.id ? 'Edit task' : 'New task'} onClose={onClose} dark={dark}>
      <form onSubmit={submit}>
        <Field label="Title">
          <input autoFocus className={cls} value={f.title} onChange={set('title')} />
        </Field>
        <Field label="Description">
          <textarea rows={2} className={`${cls} resize-none`} value={f.desc || ''} onChange={set('desc')} placeholder="Optional" />
        </Field>
        <Field label="Project">
          <select className={cls} value={f.project} onChange={set('project')}>
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Assigned to">
          <select className={cls} value={f.assignee} onChange={set('assignee')}>
            <option value="">Unassigned</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority">
            <select className={cls} value={f.priority} onChange={set('priority')}>
              {Object.keys(prio).map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select className={cls} value={f.col} onChange={set('col')}>
              {COLS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Due date">
          <input type="date" className={cls} value={f.due} onChange={set('due')} />
        </Field>
        <button disabled={busy} className={`${btn} w-full justify-center`}>
          {f.id ? 'Save changes' : 'Add task'}
        </button>
      </form>
    </Modal>
  )
}

// ---------------- View details ----------------
function DetailsModal({ task, onClose, onEdit, canEdit }) {
  const project = useSelector((s) => s.projects.find((p) => p.id === task.project))
  const who = useSelector((s) => s.team.find((m) => m.id === task.assignee))
  const by = useSelector((s) => s.team.find((m) => m.id === task.createdBy))
  const [full, setFull] = useState(null)
  const [comments, setComments] = useState(null)
  useEffect(() => {
    // the list leaves out the long text; it is fetched only when a task is opened
    let live = true
    api
      .get(`/tasks/${task.id}`)
      .then((r) => live && setFull(r.data.task))
      .catch(() => live && setFull({}))
    api
      .get(`/tasks/${task.id}/comments`)
      .then((r) => live && setComments(r.data.comments))
      .catch(() => live && setComments([]))
    return () => {
      live = false
    }
  }, [task.id])
  const row = (k, v) => (
    <div className="flex items-center justify-between gap-4 border-t border-pj-hair py-2.5 text-sm">
      <span className="text-pj-dim">{k}</span>
      <span className="text-right font-medium text-pj-fg2">{v}</span>
    </div>
  )
  return (
    <Modal title="Task details" onClose={onClose} dark wide>
      <h3 className="text-lg font-semibold text-pj-fg">{task.title}</h3>
      <p className="mb-3 mt-1 whitespace-pre-wrap text-sm text-pj-mute">{full === null ? 'Loading…' : full.description || 'No description added.'}</p>
      {row('Status', <span className={`rounded-full px-2.5 py-0.5 text-xs ${badge[shown(task)]}`}>{shown(task)}</span>)}
      {row('Priority', <span className={`rounded-md px-2 py-0.5 text-xs ${prio[task.priority]}`}>{task.priority}</span>)}
      {row('Project', project?.name || 'No project')}
      {row('Due date', task.due ? `${fmtLong(task.due)} · ${dueText(task)}` : 'No deadline')}
      {row(
        'Assigned to',
        who ? (
          <span className="flex items-center gap-2">
            <Avatar name={who.name} size={22} />
            {who.name}
          </span>
        ) : (
          'Unassigned'
        )
      )}
      {row('Created by', by?.name || '—')}
      <div className="border-t border-pj-hair pt-3">
        <p className="mb-2 text-sm font-semibold text-pj-fg2">Comments {comments && <span className="font-normal text-pj-dim">({comments.length})</span>}</p>
        {comments === null ? (
          <p className="text-xs text-pj-dim">Loading…</p>
        ) : comments.length === 0 ? (
          <p className="text-xs text-pj-dim">No comments yet.</p>
        ) : (
          <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto">
            {comments.map((c) => (
              <li key={c._id} className="rounded-lg bg-pj-soft px-3 py-2 text-sm">
                <b className="text-xs text-pj-link">{c.author?.name}</b>
                <p className="text-pj-fg2">{c.text}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {canEdit && (
        <button type="button" onClick={onEdit} className={`${btn} mt-4 w-full justify-center`}>
          <Pencil size={14} /> Edit task
        </button>
      )}
    </Modal>
  )
}

// ---------------- the "more" menu: change status / priority / assignee, delete ----------------
function RowMenu({ t, anchor, onClose, rights }) {
  const dispatch = useDispatch()
  const team = useSelector((s) => s.team)
  const project = useSelector((s) => s.projects.find((p) => p.id === t.project))
  const ref = useRef(null)
  const r = anchor.getBoundingClientRect()
  const people = project ? team.filter((m) => everyone(project).some((x) => x.id === m.id)) : team
  const can = rights.change(t)
  useEffect(() => {
    const down = (e) => {
      if (!ref.current?.contains(e.target) && !anchor.contains(e.target)) onClose()
    }
    const key = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', onClose, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', onClose, true)
      window.removeEventListener('resize', onClose)
    }
  }, [anchor, onClose])
  const left = Math.max(8, Math.min(r.right - 240, window.innerWidth - 248))
  const flip = r.bottom + 360 > window.innerHeight
  const chip = (on, label, fn) => (
    <button
      key={label}
      type="button"
      onClick={fn}
      className={`rounded-md px-2 py-1 text-xs ${on ? 'bg-indigo-500 text-white' : 'bg-pj-soft text-pj-mute hover:bg-pj-soft2'}`}
    >
      {label}
    </button>
  )
  const head = (x) => <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-pj-dim first:mt-0">{x}</p>
  return createPortal(
    <div
      ref={ref}
      role="menu"
      style={{ left, ...(flip ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) }}
      className="menu-pop fixed z-50 max-h-[70vh] w-60 overflow-y-auto rounded-xl border border-pj-line bg-pj-card p-3 text-pj-fg2 shadow-2xl shadow-slate-400/40 dark:shadow-black/50"
    >
      {can ? (
        <>
          {head('Change status')}
          <div className="flex flex-wrap gap-1.5">
            {COLS.map((c) =>
              chip(t.col === c, c, () => {
                onClose()
                if (c !== t.col) dispatch(moveTask({ id: t.id, col: c }))
              })
            )}
          </div>
          {head('Change priority')}
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(prio).map((p) =>
              chip(t.priority === p, p, () => {
                onClose()
                if (p !== t.priority) dispatch(updateTask({ ...t, priority: p }))
              })
            )}
          </div>
          {head('Assign member')}
          <div className="max-h-36 overflow-y-auto">
            {people.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onClose()
                  if (m.id !== t.assignee) dispatch(updateTask({ ...t, assignee: m.id }))
                }}
                className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm hover:bg-pj-soft2 ${m.id === t.assignee ? 'text-pj-link' : ''}`}
              >
                <Avatar name={m.name} size={20} />
                <span className="flex-1 truncate">{m.name}</span>
                {m.id === t.assignee && <CheckCheck size={13} />}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="text-xs text-pj-dim">Only the task creator, assignee, project owner or an admin can change this task.</p>
      )}
      {rights.remove(t) && (
        <button
          type="button"
          onClick={async () => {
            onClose()
            if (await ask(`"${t.title}" will be permanently deleted.`, { title: 'Delete task?', confirmLabel: 'Delete task' })) dispatch(removeTask(t.id))
          }}
          className="mt-3 flex w-full items-center gap-2 border-t border-pj-hair pt-2.5 text-sm text-red-600 dark:text-red-400 hover:text-red-300"
        >
          <Trash2 size={14} /> Delete task
        </button>
      )}
    </div>,
    document.body
  )
}

// ---------------- one row ----------------
function Row({ t, picked, onPick, onView, onEdit, showWho, rights }) {
  const project = useSelector((s) => s.projects.find((p) => p.id === t.project))
  const who = useSelector((s) => s.team.find((m) => m.id === t.assignee))
  const [menu, setMenu] = useState(null)
  const s = shown(t)
  const P = PrioIcon[t.priority]
  const [c1, c2] = project ? colorOf(project.id) : ['#475569', '#64748b']
  const done = t.col === 'Done'
  return (
    <tr className="row-in border-t border-pj-hair transition-colors hover:bg-pj-soft">
      <td className="w-10 py-3 pl-4">
        <input type="checkbox" aria-label={`Select ${t.title}`} checked={picked} onChange={onPick} className="h-4 w-4 accent-indigo-500" />
      </td>
      <td className="min-w-0 max-w-[16rem] py-3 pr-3">
        <button type="button" onClick={onView} className="block max-w-full text-left">
          <span className={`flex items-center gap-2 text-sm font-semibold ${done ? 'text-pj-dim line-through' : 'text-pj-fg'}`}>
            {showWho && who && <Avatar name={who.name} size={18} />}
            <span className="truncate">{t.title}</span>
          </span>
          <span className={`block truncate text-xs ${isLate(t) ? 'text-red-600 dark:text-red-400' : 'text-pj-dim'}`}>{dueText(t)}</span>
        </button>
      </td>
      <td className="py-3 pr-3">
        <span
          style={{ background: `linear-gradient(135deg, ${c1}55, ${c2}33)`, borderColor: c2 }}
          className="inline-block max-w-[9.5rem] truncate rounded-full border px-3 py-1 align-middle text-xs font-medium text-pj-fg"
        >
          {project?.name || 'No project'}
        </span>
      </td>
      <td className="py-3 pr-3">
        <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${prio[t.priority]}`}>
          <P size={12} />
          {t.priority}
        </span>
      </td>
      <td className="whitespace-nowrap py-3 pr-3 text-sm text-pj-fg2">
        <span className="inline-flex items-center gap-2">
          <Calendar size={14} className="text-pj-dim" />
          {t.due ? fmtLong(t.due) : '—'}
        </span>
      </td>
      <td className="py-3 pr-3">
        <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${badge[s]}`}>{s}</span>
      </td>
      <td className="py-3 pr-4">
        <div className="flex items-center gap-1.5 text-pj-mute">
          <button
            type="button"
            onClick={onView}
            aria-label="View details"
            title="View details"
            className="grid h-8 w-8 place-items-center rounded-lg hover:bg-pj-soft2 hover:text-pj-fg"
          >
            <Eye size={16} />
          </button>
          {rights.change(t) && (
            <button
              type="button"
              onClick={onEdit}
              aria-label="Edit task"
              title="Edit task"
              className="grid h-8 w-8 place-items-center rounded-lg hover:bg-pj-soft2 hover:text-pj-fg"
            >
              <Pencil size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => setMenu(menu ? null : e.currentTarget)}
            aria-label="More actions"
            aria-haspopup="menu"
            title="More"
            className="grid h-8 w-8 place-items-center rounded-lg hover:bg-pj-soft2 hover:text-pj-fg"
          >
            <MoreVertical size={16} />
          </button>
          {menu && <RowMenu t={t} anchor={menu} onClose={() => setMenu(null)} rights={rights} />}
        </div>
      </td>
    </tr>
  )
}

// ---------------- side widgets ----------------
function Calendar30({ tasks, picked, onPick }) {
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const first = new Date(ym.y, ym.m, 1)
  const start = new Date(ym.y, ym.m, 1 - first.getDay())
  const by = useMemo(() => {
    const o = {}
    tasks.forEach((t) => {
      if (t.due) (o[t.due] ||= []).push(t)
    })
    return o
  }, [tasks])
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  const go = (n) =>
    setYm(({ y, m }) => {
      const d = new Date(y, m + n, 1)
      return { y: d.getFullYear(), m: d.getMonth() }
    })
  return (
    <section className="rounded-2xl border border-pj-line bg-pj-panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold text-pj-fg">
          <Calendar size={17} className="text-pj-acc" />
          My Calendar
        </h2>
        <button
          type="button"
          onClick={() => {
            setYm({ y: now.getFullYear(), m: now.getMonth() })
            onPick('')
          }}
          className="flex items-center gap-1 text-xs text-pj-link hover:text-pj-fg"
        >
          Today <ArrowRight size={12} />
        </button>
      </div>
      <div className="mb-2 flex items-center justify-between text-pj-fg2">
        <button type="button" onClick={() => go(-1)} aria-label="Previous month" className="grid h-7 w-7 place-items-center rounded-md hover:bg-pj-soft2">
          <ChevronLeft size={16} />
        </button>
        <span className="text-sm font-semibold">{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
        <button type="button" onClick={() => go(1)} aria-label="Next month" className="grid h-7 w-7 place-items-center rounded-md hover:bg-pj-soft2">
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <span key={d} className="py-1 text-[11px] text-pj-dim">
            {d}
          </span>
        ))}
        {days.map((d) => {
          const k = dayKey(d)
          const list = by[k] || []
          const out = d.getMonth() !== ym.m
          const isToday = k === today()
          const sel = picked === k
          const late = list.some((t) => isLate(t))
          const open = list.some((t) => t.col !== 'Done')
          return (
            <button
              key={k}
              type="button"
              onClick={() => onPick(sel ? '' : k)}
              title={list.length ? `${list.length} task${list.length > 1 ? 's' : ''} due` : undefined}
              aria-pressed={sel}
              className={`relative mx-auto grid h-8 w-8 place-items-center rounded-lg text-[13px] ${sel ? 'bg-indigo-500 text-white' : isToday ? 'bg-violet-600 text-white ring-2 ring-violet-400/50' : out ? 'text-pj-dim hover:bg-pj-soft' : 'text-pj-fg2 hover:bg-pj-soft2'}`}
            >
              {d.getDate()}
              {list.length > 0 && (
                <i className={`absolute bottom-0.5 h-1 w-1 rounded-full ${late ? 'bg-red-400' : open ? 'bg-amber-400' : 'bg-emerald-400'}`} />
              )}
            </button>
          )
        })}
      </div>
      {picked && (
        <p className="mt-3 flex items-center justify-between rounded-lg bg-indigo-500/15 px-3 py-1.5 text-xs text-pj-link2">
          Showing tasks due {fmtLong(picked)}
          <button type="button" onClick={() => onPick('')} aria-label="Clear date" className="hover:text-pj-fg">
            <X size={13} />
          </button>
        </p>
      )}
    </section>
  )
}

function Donut({ done, prog, pend }) {
  const total = done + prog + pend
  const R = 40
  const C = 2 * Math.PI * R
  let off = 0
  const seg = (n, color) => {
    const len = total ? (n / total) * C : 0
    const el = n > 0 && (
      <circle
        key={color}
        cx="50"
        cy="50"
        r={R}
        fill="none"
        stroke={color}
        strokeWidth="11"
        strokeDasharray={`${len} ${C - len}`}
        strokeDashoffset={-off}
        transform="rotate(-90 50 50)"
      />
    )
    off += len
    return el
  }
  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={`${total ? Math.round((100 * done) / total) : 0}% of tasks completed`}>
        <circle cx="50" cy="50" r={R} fill="none" strokeWidth="11" style={{ stroke: 'var(--pj-donut-track)' }} />
        {seg(done, '#10b981')}
        {seg(prog, '#3b82f6')}
        {seg(pend, '#f59e0b')}
      </svg>
      <span className="absolute inset-0 grid place-items-center text-2xl font-bold text-pj-fg">{total ? Math.round((100 * done) / total) : 0}%</span>
    </div>
  )
}

function Progress({ done, prog, pend }) {
  const L = [
    ['Completed', done, 'bg-emerald-500'],
    ['In Progress', prog, 'bg-blue-500'],
    ['Pending', pend, 'bg-amber-500'],
  ]
  return (
    <section className="rounded-2xl border border-pj-line bg-pj-panel p-4">
      <h2 className="mb-3 flex items-center gap-2 font-semibold text-pj-fg">
        <CheckSquare size={17} className="text-pj-acc" />
        Task Progress
      </h2>
      <div className="flex items-center gap-5">
        <Donut done={done} prog={prog} pend={pend} />
        <ul className="flex-1 space-y-2 text-sm">
          {L.map(([k, n, c]) => (
            <li key={k} className="flex items-center gap-2 text-pj-fg2">
              <i className={`h-2.5 w-2.5 rounded-full ${c}`} />
              <span className="flex-1">{k}</span>
              <b className="text-pj-fg">{n}</b>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

const Card = ({ icon: Icon, title, action, children, className = '' }) => (
  <section className={`rounded-2xl border border-pj-line bg-pj-panel p-4 ${className}`}>
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 font-semibold text-pj-fg">
        <Icon size={17} className="text-pj-acc" />
        {title}
      </h2>
      {action}
    </div>
    {children}
  </section>
)

function RecentActivity({ sig }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let live = true
    api
      .get('/audit', { params: { days: 30, limit: 30 } })
      .then((r) => live && setRows((r.data.rows || []).filter((x) => /task/i.test(x.action)).slice(0, 4)))
      .catch(() => live && setRows([]))
    return () => {
      live = false
    }
  }, [sig])
  return (
    <Card icon={Activity} title="Recent Activity" className="md:col-span-1">
      {rows === null ? (
        <p className="text-sm text-pj-dim">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-pj-dim">Nothing yet. Task updates will show up here.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-3">
              <Avatar name={r.user} size={30} />
              <div className="min-w-0 flex-1 text-sm">
                <p className="truncate text-pj-fg2">
                  <b>{r.user}</b> {r.action.toLowerCase()}
                </p>
                {r.details && <p className="truncate text-xs text-pj-dim">{r.details}</p>}
              </div>
              <span className="shrink-0 text-[11px] text-pj-dim">{ago(r.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// ---------------- the page ----------------
const STAT = [
  ['Total Tasks', CheckSquare, 'border-blue-500/50 bg-gradient-to-br from-blue-600/25 to-pj-tile', 'bg-blue-600'],
  ['In Progress', PlayCircle, 'border-emerald-500/50 bg-gradient-to-br from-emerald-600/25 to-pj-tile', 'bg-emerald-600'],
  ['Pending', Clock, 'border-amber-500/50 bg-gradient-to-br from-amber-600/25 to-pj-tile', 'bg-amber-500'],
  ['Overdue', AlertCircle, 'border-red-500/50 bg-gradient-to-br from-red-600/25 to-pj-tile', 'bg-red-600'],
]
const FILTERS = ['All', 'To Do', 'In Progress', 'Completed', 'Overdue']
const SORTS = {
  due: ['Due Date', (a, b) => (a.due || '9999').localeCompare(b.due || '9999')],
  priority: ['Priority', (a, b) => RANK[a.priority] - RANK[b.priority] || (a.due || '9999').localeCompare(b.due || '9999')],
  status: ['Status', (a, b) => COLS.indexOf(a.col) - COLS.indexOf(b.col)],
  title: ['Title A–Z', (a, b) => a.title.localeCompare(b.title)],
  newest: ['Newest', (a, b) => String(b.created).localeCompare(String(a.created))],
}
const inFilter = (t, f) =>
  f === 'All' ||
  (f === 'To Do'
    ? t.col === 'To Do' && !isLate(t)
    : f === 'In Progress'
      ? (t.col === 'In Progress' || t.col === 'Review') && !isLate(t)
      : f === 'Completed'
        ? t.col === 'Done'
        : isLate(t))
const weekAgo = () => new Date(Date.now() - 7 * 864e5).toISOString()

function pages(cur, n) {
  // 1 2 3 … 9
  if (n <= 5) return Array.from({ length: n }, (_, i) => i + 1)
  const s = new Set([1, n, cur - 1, cur, cur + 1].filter((x) => x >= 1 && x <= n))
  const out = []
  let last = 0
  ;[...s]
    .sort((a, b) => a - b)
    .forEach((x) => {
      if (x - last > 1) out.push('…')
      out.push(x)
      last = x
    })
  return out
}

export default function Tasks() {
  const me = useMe()
  const nav = useNavigate()
  const dispatch = useDispatch()
  const rights = useRights()
  const [sp] = useSearchParams()
  const all = useSelector((s) => s.tasks)
  const [scope, setScope] = useState('mine') // admins can switch to the whole team
  const [filter, setFilter] = useState('All')
  const [q, setQ] = useState(sp.get('q') || '')
  const [sort, setSort] = useState('due')
  const [day, setDay] = useState('')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState(new Set())
  const [modal, setModal] = useState(null)
  const [view, setView] = useState(null)

  // My Tasks: only what is assigned to the signed-in person. Nobody else's work appears here unless an admin asks for the team view.
  const team = me.access === 'admin' && scope === 'team'
  const base = useMemo(() => all.filter((t) => team || t.assignee === me.id), [all, me.id, team])
  const count = (f) => base.filter((t) => inFilter(t, f)).length
  const wk = weekAgo()
  const fresh = (f) => base.filter((t) => inFilter(t, f) && t.created > wk).length
  const done = base.filter((t) => t.col === 'Done').length
  const prog = base.filter((t) => t.col === 'In Progress' || t.col === 'Review').length
  const pend = base.filter((t) => t.col === 'To Do').length
  const stats = [base.length, prog, pend, count('Overdue')]
  const trend = [fresh('All'), fresh('In Progress'), fresh('To Do'), fresh('Overdue')]

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return base.filter((t) => inFilter(t, filter) && (!day || t.due === day) && (!needle || t.title.toLowerCase().includes(needle))).sort(SORTS[sort][1])
  }, [base, filter, q, sort, day])
  const pageCount = Math.max(1, Math.ceil(list.length / PER_PAGE))
  const cur = Math.min(page, pageCount)
  const rows = list.slice((cur - 1) * PER_PAGE, cur * PER_PAGE)
  const reset = (fn) => (v) => {
    fn(v)
    setPage(1)
    setSel(new Set())
  }

  const upcoming = useMemo(
    () =>
      base
        .filter((t) => t.col !== 'Done' && t.due)
        .sort((a, b) => a.due.localeCompare(b.due))
        .slice(0, 3),
    [base]
  )
  const sig = useMemo(() => base.map((t) => `${t.id}${t.col}${t.priority}${t.assignee}`).join('|').length + ':' + base.length, [base])

  const picked = rows.filter((t) => sel.has(t.id))
  const allPicked = rows.length > 0 && picked.length === rows.length
  const toggle = (id) =>
    setSel((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  const bulkDone = () => {
    picked.filter((t) => rights.change(t) && t.col !== 'Done').forEach((t) => dispatch(moveTask({ id: t.id, col: 'Done' })))
    setSel(new Set())
  }
  const bulkDelete = async () => {
    const ok = picked.filter(rights.remove)
    if (!ok.length) return
    if (await ask(`${ok.length} task${ok.length > 1 ? 's' : ''} will be permanently deleted.`, { title: 'Delete selected tasks?', confirmLabel: 'Delete' })) {
      ok.forEach((t) => dispatch(removeTask(t.id)))
      setSel(new Set())
    }
  }

  return (
    <div className="pj-page mx-auto flex max-w-[1500px] flex-col gap-4">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/40 sm:h-[72px] sm:w-[72px]">
            <TasksIcon size={32} />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-pj-fg sm:text-3xl">{team ? 'Team Tasks' : 'My Tasks'}</h1>
            <p className="text-sm text-pj-mute">{team ? 'Every task you can see across the team' : 'Track and manage your assigned tasks'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {me.access === 'admin' && (
            <div className="flex rounded-xl border border-pj-line bg-pj-field p-1 text-sm" role="group" aria-label="Task scope">
              {[
                ['mine', 'My tasks'],
                ['team', 'Team tasks'],
              ].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setScope(v)
                    setPage(1)
                    setSel(new Set())
                  }}
                  aria-pressed={scope === v}
                  className={`rounded-lg px-3 py-1.5 ${scope === v ? 'bg-indigo-500 text-white' : 'text-pj-mute hover:text-white'}`}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setModal({ assignee: me.id })}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-base font-semibold text-white shadow-lg shadow-indigo-600/40 hover:brightness-110"
          >
            <Plus size={18} />
            Add Task
          </button>
        </div>
      </div>

      {/* counters */}
      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STAT.map(([label, Icon, tone, dot], i) => (
          <button
            key={label}
            type="button"
            onClick={() => reset(setFilter)(['All', 'In Progress', 'To Do', 'Overdue'][i])}
            className={`lift flex items-center gap-4 rounded-2xl border p-4 text-left ${tone}`}
          >
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full text-white shadow-lg ${dot}`}>
              <Icon size={26} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-medium text-pj-fg2">{label}</span>
              <span className="block text-3xl font-bold text-pj-fg">
                <Num value={stats[i]} />
              </span>
            </span>
            {trend[i] > 0 && (
              <span className="flex items-center gap-0.5 self-end text-xs font-medium text-emerald-600 dark:text-emerald-400" title="Added in the last 7 days">
                <ArrowUp size={13} />+{trend[i]}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 flex-wrap gap-2" role="tablist" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              type="button"
              onClick={() => reset(setFilter)(f)}
              className={`rounded-full px-4 py-2 text-sm font-medium ${filter === f ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/40' : 'border border-pj-line bg-pj-field text-pj-fg2 hover:bg-pj-btnh'}`}
            >
              {f} ({count(f)})
            </button>
          ))}
        </div>
        <label className="relative min-w-[12rem] flex-1 sm:max-w-xs">
          <span className="sr-only">Search tasks</span>
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-pj-mute" />
          <input value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder="Search tasks..." className={`${dkInput} !rounded-full !py-2.5 pl-10`} />
        </label>
        <label className="relative">
          <span className="sr-only">Sort tasks</span>
          <select
            value={sort}
            onChange={(e) => reset(setSort)(e.target.value)}
            className="appearance-none rounded-full border border-pj-line bg-pj-field py-2.5 pl-4 pr-10 text-sm text-pj-fg2 outline-none hover:border-indigo-400/50"
          >
            {Object.entries(SORTS).map(([k, [l]]) => (
              <option key={k} value={k}>
                Sort: {l}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-pj-mute" />
        </label>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* table */}
        <section className="overflow-hidden rounded-2xl border border-pj-line bg-pj-panel">
          {picked.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 border-b border-pj-hair bg-indigo-500/15 px-4 py-2 text-sm text-pj-fg2">
              <b>{picked.length} selected</b>
              <button type="button" onClick={bulkDone} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500">
                Mark done
              </button>
              <button type="button" onClick={bulkDelete} className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500">
                Delete
              </button>
              <button type="button" onClick={() => setSel(new Set())} className="ml-auto text-xs text-pj-mute hover:text-pj-fg">
                Clear
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <thead>
                <tr className="text-sm text-pj-mute">
                  <th className="w-10 py-3.5 pl-4 font-medium">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      checked={allPicked}
                      onChange={() => setSel(allPicked ? new Set() : new Set(rows.map((t) => t.id)))}
                      className="h-4 w-4 accent-indigo-500"
                    />
                  </th>
                  {['Task Details', 'Project', 'Priority', 'Due Date', 'Status', 'Actions'].map((h) => (
                    <th key={h} className="py-3.5 pr-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <Row
                    key={t.id}
                    t={t}
                    rights={rights}
                    showWho={team}
                    picked={sel.has(t.id)}
                    onPick={() => toggle(t.id)}
                    onView={() => setView(t)}
                    onEdit={() => setModal(t)}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {rows.length === 0 && (
            <div className="px-4 py-14 text-center">
              <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-indigo-500/20 text-pj-link">
                <CheckSquare size={24} />
              </span>
              <p className="text-sm font-semibold text-pj-fg2">
                {base.length === 0 ? (team ? 'No tasks yet' : 'No tasks assigned to you') : 'No tasks match these filters'}
              </p>
              <p className="mx-auto mt-1 max-w-xs text-xs text-pj-dim">
                {base.length === 0 ? 'Tasks assigned to you will appear here.' : 'Try another status, date or search.'}
              </p>
              {base.length === 0 && (
                <button type="button" onClick={() => setModal({ assignee: me.id })} className={`${btn} mx-auto mt-4`}>
                  <Plus size={14} />
                  Add Task
                </button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-pj-hair px-4 py-3 text-sm text-pj-mute">
            <span>
              {list.length ? `Showing ${(cur - 1) * PER_PAGE + 1}–${Math.min(cur * PER_PAGE, list.length)} of ${list.length} tasks` : 'Showing 0 tasks'}
            </span>
            <nav aria-label="Pages" className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={cur === 1}
                onClick={() => setPage(cur - 1)}
                aria-label="Previous page"
                className="grid h-8 w-8 place-items-center rounded-lg border border-pj-line bg-pj-field hover:bg-pj-btnh"
              >
                <ChevronLeft size={15} />
              </button>
              {pages(cur, pageCount).map((p, i) =>
                p === '…' ? (
                  <span key={`d${i}`} className="px-1 text-slate-500">
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    aria-current={p === cur ? 'page' : undefined}
                    className={`grid h-8 w-8 place-items-center rounded-lg text-sm ${p === cur ? 'bg-indigo-600 text-white' : 'border border-pj-line bg-pj-field hover:bg-pj-btnh'}`}
                  >
                    {p}
                  </button>
                )
              )}
              <button
                type="button"
                disabled={cur === pageCount}
                onClick={() => setPage(cur + 1)}
                aria-label="Next page"
                className="grid h-8 w-8 place-items-center rounded-lg border border-pj-line bg-pj-field hover:bg-pj-btnh"
              >
                <ChevronRight size={15} />
              </button>
            </nav>
          </div>
        </section>

        {/* calendar + progress */}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
          <Calendar30 tasks={base} picked={day} onPick={reset(setDay)} />
          <Progress done={done} prog={prog} pend={pend} />
        </div>
      </div>

      {/* bottom row */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card icon={Zap} title="Quick Actions">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setModal({ assignee: me.id })}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/40 hover:bg-indigo-500"
            >
              <Plus size={15} />
              Add Task
            </button>
            <button
              type="button"
              onClick={() => nav('/projects')}
              className="inline-flex items-center gap-2 rounded-xl border border-pj-line bg-pj-btn px-4 py-2.5 text-sm text-pj-fg2 hover:bg-pj-btnh"
            >
              <FolderOpen size={15} />
              View Projects
            </button>
            <button
              type="button"
              onClick={() => nav('/workflows')}
              className="inline-flex items-center gap-2 rounded-xl border border-pj-line bg-pj-btn px-4 py-2.5 text-sm text-pj-fg2 hover:bg-pj-btnh"
            >
              <Zap size={15} />
              Automation
            </button>
          </div>
        </Card>
        <Card
          icon={Calendar}
          title="Upcoming Deadlines"
          action={
            <button
              type="button"
              onClick={() => {
                reset(setFilter)('All')
                reset(setSort)('due')
                reset(setDay)('')
              }}
              className="flex items-center gap-1 text-xs text-pj-link hover:text-pj-fg"
            >
              View All <ArrowRight size={12} />
            </button>
          }
        >
          {upcoming.length === 0 ? (
            <p className="text-sm text-pj-dim">No upcoming deadlines.</p>
          ) : (
            <ul className="space-y-2.5">
              {upcoming.map((t) => {
                const n = daysTo(t.due)
                const late = n < 0
                return (
                  <li key={t.id}>
                    <button type="button" onClick={() => setView(t)} className="flex w-full items-center gap-3 text-left">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-500/20 text-pj-link">
                        <CheckSquare size={17} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-pj-fg">{t.title}</span>
                        <span className="block truncate text-xs text-pj-dim">{fmt(t.due)}</span>
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${late ? 'bg-red-500/20 text-red-600 dark:text-red-300' : n === 0 ? 'bg-red-500/20 text-red-600 dark:text-red-300' : n <= 2 ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' : 'bg-pj-soft2 text-pj-mute'}`}
                      >
                        {late ? `${-n}d late` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days`}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
        <RecentActivity sig={sig} />
      </div>

      {modal && <TaskModal task={modal} dark onClose={() => setModal(null)} />}
      {view && (
        <DetailsModal
          task={all.find((t) => t.id === view.id) || view}
          canEdit={rights.change(view)}
          onClose={() => setView(null)}
          onEdit={() => {
            const t = view
            setView(null)
            setModal(t)
          }}
        />
      )}
    </div>
  )
}
