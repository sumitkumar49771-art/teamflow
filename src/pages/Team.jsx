import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LabelList, Cell } from 'recharts'
import {
  Users,
  Wifi,
  FolderKanban,
  Star,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  MoreHorizontal,
  UserPlus,
  Crown,
  Code2,
  Palette,
  User,
  BadgeCheck,
  Mail,
  Zap,
  ShieldCheck,
  Settings,
  FolderPlus,
  ListPlus,
  UserCog,
  UserMinus,
  Copy,
  Check,
  Activity,
  BarChart3,
} from 'lucide-react'
import { useMe, setRole, removeMember, updateProject, inviteMember } from '../store'
import { api } from '../api'
import { Modal, Field, Num, ask, btn, today } from '../ui'
import { useDark } from '../theme'
import { dkInput, ago, everyone, canManage, isActive, fmtLong } from './projectParts'
import { TaskModal } from './Tasks'

const PER_PAGE = 6
const TITLES = ['Member', 'Developer', 'Designer', 'Manager', 'QA Engineer']
const META = {
  Admin: [
    Crown,
    'bg-violet-500/15 text-violet-700 dark:bg-violet-500/25 dark:text-violet-200',
    'text-violet-600 dark:text-violet-300',
    'bg-violet-500/15 dark:bg-violet-500/20',
  ],
  Developer: [
    Code2,
    'bg-blue-500/15 text-blue-700 dark:bg-blue-500/25 dark:text-blue-200',
    'text-blue-600 dark:text-blue-300',
    'bg-blue-500/15 dark:bg-blue-500/20',
  ],
  Designer: [
    Palette,
    'bg-orange-500/15 text-orange-700 dark:bg-orange-500/25 dark:text-orange-200',
    'text-orange-600 dark:text-orange-300',
    'bg-orange-500/15 dark:bg-orange-500/20',
  ],
  Member: [
    User,
    'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-200',
    'text-emerald-600 dark:text-emerald-300',
    'bg-emerald-500/15 dark:bg-emerald-500/20',
  ],
}
const meta = (label) =>
  META[label] || [
    BadgeCheck,
    'bg-sky-500/15 text-sky-700 dark:bg-sky-500/25 dark:text-sky-200',
    'text-sky-600 dark:text-sky-300',
    'bg-sky-500/15 dark:bg-sky-500/20',
  ]
const labelOf = (p) => (p.access === 'admin' ? 'Admin' : p.role || 'Member')
const late = (t) => t.col !== 'Done' && !!t.due && t.due < today()
const panel = 'rounded-2xl border border-pj-line bg-pj-panel p-4 shadow-sm shadow-slate-400/10 dark:shadow-none md:p-5'
const iconBtn = 'grid h-9 w-9 place-items-center rounded-lg bg-pj-btn text-pj-fg2 hover:bg-pj-btnh hover:text-pj-fg'

function Face({ p, size = 72 }) {
  const [bad, setBad] = useState(false)
  const initials = (p.name || '?')
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return p.avatar && !bad ? (
    <img
      src={p.avatar}
      alt={p.name}
      onError={() => setBad(true)}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full object-cover ring-2 ring-indigo-400/30"
    />
  ) : (
    <span
      style={{ width: size, height: size, fontSize: size / 2.6 }}
      className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 font-semibold text-white ring-2 ring-indigo-400/30"
    >
      {initials}
    </span>
  )
}
const RoleBadge = ({ p }) => {
  const l = labelOf(p)
  const [Icon, tone] = meta(l)
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${tone}`}>
      <Icon size={12} />
      {l}
    </span>
  )
}

// small floating menu anchored to a button
function Pop({ anchor, onClose, children }) {
  const ref = useRef(null)
  const r = anchor.getBoundingClientRect()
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
  const left = Math.max(8, Math.min(r.right - 220, window.innerWidth - 228))
  const flip = r.bottom + 280 > window.innerHeight
  return createPortal(
    <div
      ref={ref}
      role="menu"
      style={{ left, ...(flip ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) }}
      className="menu-pop fixed z-50 w-52 rounded-xl border border-pj-line bg-pj-card p-1.5 text-pj-fg2 shadow-2xl shadow-slate-400/40 dark:shadow-black/50"
    >
      {children}
    </div>,
    document.body
  )
}
const Item = ({ icon: Icon, children, onClick, danger, href }) => {
  const cls = `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm ${danger ? 'text-red-600 dark:text-red-400 hover:bg-red-500/10' : 'hover:bg-pj-soft2'}`
  return href ? (
    <a href={href} role="menuitem" className={cls}>
      <Icon size={15} />
      {children}
    </a>
  ) : (
    <button type="button" role="menuitem" onClick={onClick} className={cls}>
      <Icon size={15} />
      {children}
    </button>
  )
}

// ---------------- Invite by email ----------------
function InviteModal({ onClose }) {
  const dispatch = useDispatch()
  const [f, setF] = useState({ email: '', name: '' })
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState(null)
  const [copied, setCopied] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    const r = await dispatch(inviteMember({ email: f.email.trim(), ...(f.name.trim() && { name: f.name.trim() }) }))
    setBusy(false)
    if (!r.error) setRes(r.payload)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(res.link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* the link is shown, it can be copied by hand */
    }
  }
  return (
    <Modal title="Invite member" onClose={onClose} dark>
      {res ? (
        <div>
          <p
            className={`mb-3 flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm ${res.sent ? 'bg-emerald-500/15 text-emerald-200' : 'bg-amber-500/15 text-amber-200'}`}
          >
            {res.sent ? <Check size={16} className="mt-0.5 shrink-0" /> : <Mail size={16} className="mt-0.5 shrink-0" />}
            {res.message}
          </p>
          <p className="mb-1 text-xs text-pj-dim">Sign-up link</p>
          <div className="flex gap-2">
            <input readOnly value={res.link} onFocus={(e) => e.target.select()} className={dkInput} />
            <button type="button" onClick={copy} className={`${btn} shrink-0`}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-3 text-xs text-pj-dim">
            After they sign up, use <b>Assign Project</b> and <b>Change Role</b> on their card.
          </p>
          <button type="button" onClick={onClose} className={`${btn} mt-4 w-full justify-center`}>
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <Field label="Email address">
            <input
              autoFocus
              type="email"
              required
              className={dkInput}
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
              placeholder="name@company.com"
            />
          </Field>
          <Field label="Name (optional)">
            <input className={dkInput} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Used in the greeting" />
          </Field>
          <p className="mb-4 text-xs text-pj-dim">They get an email with a link to create their account.</p>
          <button disabled={busy} className={`${btn} w-full justify-center`}>
            <UserPlus size={15} />
            {busy ? 'Sending…' : 'Send invitation'}
          </button>
        </form>
      )}
    </Modal>
  )
}

// ---------------- Assign project ----------------
function AssignProject({ m, onClose }) {
  const dispatch = useDispatch()
  const me = useMe()
  const projects = useSelector((s) => s.projects).filter((p) => canManage(p, me))
  const [busy, setBusy] = useState('')
  const add = async (p) => {
    setBusy(p.id)
    await dispatch(updateProject({ ...p, members: [...p.members, { id: m.id, name: m.name }] }))
    setBusy('')
  }
  return (
    <Modal title={`Assign project to ${m.name.split(' ')[0]}`} onClose={onClose} dark>
      {projects.length === 0 ? (
        <p className="py-4 text-sm text-pj-mute">
          You can only add people to projects you own{me.access === 'admin' ? '' : '. Ask a project owner or an admin.'}.
        </p>
      ) : (
        <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
          {projects.map((p) => {
            const inIt = everyone(p).some((x) => x.id === m.id)
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-xl bg-pj-soft px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-pj-fg">{p.name}</span>
                  <span className="text-xs text-pj-dim">{p.status}</span>
                </span>
                {inIt ? (
                  <span className="flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-300">
                    <Check size={13} />
                    On the team
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy === p.id}
                    onClick={() => add(p)}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    {busy === p.id ? 'Adding…' : 'Add'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Modal>
  )
}

// ---------------- Change role (admin) ----------------
function RoleModal({ m, self, onClose }) {
  const dispatch = useDispatch()
  const [access, setAccess] = useState(m.access)
  const [title, setTitle] = useState(m.role || 'Member')
  const [busy, setBusy] = useState(false)
  const titles = [...new Set([...TITLES, m.role].filter(Boolean))]
  const submit = async (e) => {
    e.preventDefault()
    const body = { id: m.id, ...(access !== m.access && { role: access }), ...(title !== m.role && { title }) }
    if (!body.role && !body.title) return onClose()
    setBusy(true)
    const r = await dispatch(setRole(body))
    setBusy(false)
    if (!r.error) onClose()
  }
  return (
    <Modal title={`Change role · ${m.name}`} onClose={onClose} dark>
      <form onSubmit={submit}>
        <Field label="Permission">
          <select disabled={self} className={dkInput} value={access} onChange={(e) => setAccess(e.target.value)}>
            <option value="member">Member — works on projects and tasks</option>
            <option value="admin">Admin — manages people and everything else</option>
          </select>
        </Field>
        {self && <p className="-mt-2 mb-3 text-xs text-pj-dim">You cannot change your own permission.</p>}
        <Field label="Job title">
          <select className={dkInput} value={title} onChange={(e) => setTitle(e.target.value)}>
            {titles.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <button disabled={busy} className={`${btn} w-full justify-center`}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </Modal>
  )
}

// ---------------- View profile ----------------
function Profile({ p, on, onClose, onTask, nav, isMe }) {
  const tasks = useSelector((s) => s.tasks).filter((t) => t.assignee === p.id)
  const projects = useSelector((s) => s.projects).filter((x) => everyone(x).some((e) => e.id === p.id))
  const open = tasks.filter((t) => t.col !== 'Done').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
  const stat = (k, v, c = 'text-pj-fg') => (
    <div className="rounded-xl bg-pj-soft py-2.5 text-center">
      <p className={`text-xl font-bold ${c}`}>{v}</p>
      <p className="text-[11px] text-pj-dim">{k}</p>
    </div>
  )
  return (
    <Modal title="Profile" onClose={onClose} dark wide>
      <div className="mb-4 flex items-center gap-4">
        <Face p={p} size={72} />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-pj-fg">
            {p.name}
            {isMe && ' (you)'}
          </p>
          <div className="mt-1">
            <RoleBadge p={p} />
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-pj-mute">
            <i className={`h-2 w-2 rounded-full ${on ? 'bg-emerald-500' : 'bg-slate-500'}`} />
            {on ? 'Online' : 'Offline'}
            {p.joined && ` · Joined ${fmtLong(p.joined)}`}
          </p>
        </div>
      </div>
      <a href={`mailto:${p.email}`} className="mb-4 flex items-center gap-2 text-sm text-pj-link hover:text-pj-fg">
        <Mail size={14} />
        {p.email}
      </a>
      <div className="mb-4 grid grid-cols-3 gap-2">
        {stat('Open tasks', open.length)}
        {stat('Completed', tasks.length - open.length, 'text-emerald-600 dark:text-emerald-300')}
        {stat('Overdue', tasks.filter(late).length, 'text-red-600 dark:text-red-300')}
      </div>
      <p className="mb-1.5 text-sm font-semibold text-pj-fg2">Projects ({projects.length})</p>
      <p className="mb-4 flex flex-wrap gap-1.5">
        {projects.length ? (
          projects.map((x) => (
            <span key={x.id} className="rounded-full bg-indigo-500/20 px-2.5 py-1 text-xs text-pj-link2">
              {x.name}
            </span>
          ))
        ) : (
          <span className="text-xs text-pj-dim">No shared projects.</span>
        )}
      </p>
      <p className="mb-1.5 text-sm font-semibold text-pj-fg2">Open tasks</p>
      {open.length === 0 ? (
        <p className="text-xs text-pj-dim">Nothing open.</p>
      ) : (
        <ul className="flex max-h-36 flex-col gap-1.5 overflow-y-auto">
          {open.slice(0, 6).map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 rounded-lg bg-pj-soft px-3 py-2 text-sm">
              <span className="truncate text-pj-fg2">{t.title}</span>
              <span className={`shrink-0 text-xs ${late(t) ? 'text-red-600 dark:text-red-400' : 'text-pj-dim'}`}>{t.due ? fmtLong(t.due) : '—'}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex gap-2">
        {!isMe && (
          <button type="button" onClick={() => nav(`/chat?with=${p.id}`)} className={`${btn} flex-1 justify-center`}>
            <MessageSquare size={15} />
            Message
          </button>
        )}
        <button
          type="button"
          onClick={onTask}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-pj-line bg-pj-btn px-3 py-2 text-sm font-medium text-pj-fg2 hover:bg-pj-btnh"
        >
          <ListPlus size={15} />
          Assign task
        </button>
      </div>
    </Modal>
  )
}

// ---------------- one member card ----------------
function MemberCard({ p, on, isMe, admin, canAssignProject, onAct }) {
  const [menu, setMenu] = useState(null)
  return (
    <article className="lift rounded-2xl border border-pj-line bg-pj-card p-4">
      <div className="flex items-start gap-4">
        <span className="relative">
          <Face p={p} size={76} />
          <i
            title={on ? 'Online' : 'Offline'}
            className={`absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full ring-[3px] ring-pj-card ${on ? 'bg-emerald-500' : 'bg-slate-500'}`}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold text-pj-fg">
            {p.name}
            {isMe && <span className="ml-1.5 rounded bg-indigo-500/25 px-1.5 text-[10px] font-medium align-middle text-pj-link2">You</span>}
          </p>
          <div className="my-1.5">
            <RoleBadge p={p} />
          </div>
          <p className="truncate text-sm text-pj-mute">{p.email}</p>
          <p className="mt-0.5 text-xs text-pj-dim">
            {on ? 'Online' : 'Offline'} · {p.open} open
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={() => onAct('profile', p)} aria-label={`View ${p.name}'s profile`} title="View profile" className={iconBtn}>
          <User size={16} />
        </button>
        {!isMe && (
          <button type="button" onClick={() => onAct('message', p)} aria-label={`Message ${p.name}`} title="Message" className={iconBtn}>
            <MessageSquare size={16} />
          </button>
        )}
        <button
          type="button"
          onClick={(e) => setMenu(menu ? null : e.currentTarget)}
          aria-label="More actions"
          aria-haspopup="menu"
          title="More actions"
          className={iconBtn}
        >
          <MoreHorizontal size={16} />
        </button>
        {menu && (
          <Pop anchor={menu} onClose={() => setMenu(null)}>
            <Item
              icon={ListPlus}
              onClick={() => {
                setMenu(null)
                onAct('task', p)
              }}
            >
              Assign task
            </Item>
            {canAssignProject && (
              <Item
                icon={FolderPlus}
                onClick={() => {
                  setMenu(null)
                  onAct('project', p)
                }}
              >
                Assign project
              </Item>
            )}
            <Item icon={Mail} href={`mailto:${p.email}`}>
              Send email
            </Item>
            {admin && (
              <Item
                icon={UserCog}
                onClick={() => {
                  setMenu(null)
                  onAct('role', p)
                }}
              >
                Change role
              </Item>
            )}
            {admin && !isMe && (
              <Item
                icon={UserMinus}
                danger
                onClick={() => {
                  setMenu(null)
                  onAct('remove', p)
                }}
              >
                Remove member
              </Item>
            )}
          </Pop>
        )}
      </div>
    </article>
  )
}

// ---------------- performance: of the tasks due in each period, how many are done ----------------
const dayKey2 = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function buckets(mode) {
  const now = new Date()
  const y = now.getFullYear(),
    m = now.getMonth()
  if (mode === 'week') {
    const mon = new Date(now)
    mon.setDate(now.getDate() - ((now.getDay() + 6) % 7))
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((l, i) => {
      const d = new Date(mon)
      d.setDate(mon.getDate() + i)
      const k = dayKey2(d)
      return { label: l, from: k, to: k }
    })
  }
  if (mode === 'month') {
    const last = new Date(y, m + 1, 0).getDate()
    return [[1, 7], [8, 14], [15, 21], [22, 28], ...(last > 28 ? [[29, last]] : [])].map(([a, b], i) => ({
      label: `Week ${i + 1}`,
      from: dayKey2(new Date(y, m, a)),
      to: dayKey2(new Date(y, m, b)),
    }))
  }
  const q = Math.floor(m / 3) * 3
  return [0, 1, 2].map((i) => ({
    label: new Date(y, q + i, 1).toLocaleDateString('en-US', { month: 'short' }),
    from: dayKey2(new Date(y, q + i, 1)),
    to: dayKey2(new Date(y, q + i + 1, 0)),
  }))
}
const MODES = { week: 'This Week', month: 'This Month', quarter: 'This Quarter' }
function Performance({ tasks }) {
  const [mode, setMode] = useState('week')
  const data = useMemo(
    () =>
      buckets(mode).map((b) => {
        const due = tasks.filter((t) => t.due && t.due >= b.from && t.due <= b.to)
        return {
          name: b.label,
          v: b.from > today() || due.length === 0 ? null : Math.round((100 * due.filter((t) => t.col === 'Done').length) / due.length),
          n: due.length,
        }
      }),
    [tasks, mode]
  )
  const dark = useDark()
  const tick = { fontSize: 12, fill: dark ? '#c7cdf5' : '#64748b' }
  const grid = dark ? 'rgba(255,255,255,.08)' : 'rgba(30,34,53,.10)'
  return (
    <section className={panel}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2.5 text-lg font-semibold text-pj-fg">
          <BarChart3 size={20} className="text-pj-acc" />
          Team Performance
        </h2>
        <div className="flex rounded-full bg-pj-field p-1 text-sm" role="tablist">
          {Object.entries(MODES).map(([k, l]) => (
            <button
              key={k}
              role="tab"
              aria-selected={mode === k}
              type="button"
              onClick={() => setMode(k)}
              className={`rounded-full px-3.5 py-1.5 ${mode === k ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/40' : 'text-pj-fg2 hover:text-white'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 22, right: 8, left: -10, bottom: 0 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="name" tick={tick} tickLine={false} axisLine={{ stroke: grid }} />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tick={tick} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: dark ? 'rgba(255,255,255,.05)' : 'rgba(99,102,241,.08)' }}
              formatter={(v, _n, { payload }) => [v == null ? 'No tasks due' : `${v}% of ${payload.n} done`, 'Completion']}
              contentStyle={{ background: '#2a2f8f', border: 'none', borderRadius: 10, color: '#fff', fontSize: 12 }}
              itemStyle={{ color: '#fff' }}
              labelStyle={{ color: '#c7d2fe' }}
            />
            <Bar dataKey="v" radius={[6, 6, 0, 0]} maxBarSize={64}>
              {data.map((d) => (
                <Cell key={d.name} fill="#6d5cff" />
              ))}
              <LabelList
                dataKey="v"
                position="top"
                formatter={(v) => (v == null ? '' : `${v}%`)}
                fill={dark ? '#fff' : '#312e81'}
                fontSize={12}
                fontWeight={600}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-xs text-pj-dim">Share of the tasks due in each period that are completed. Periods with no tasks, or still to come, stay empty.</p>
    </section>
  )
}

// ---------------- the page ----------------
function useAudit(sig) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let live = true
    api
      .get('/audit', { params: { days: 30, limit: 6 } })
      .then((r) => live && setRows(r.data.rows || []))
      .catch(() => live && setRows([]))
    return () => {
      live = false
    }
  }, [sig])
  return rows
}
const actIcon = (a) => (/task/i.test(a) ? ListPlus : /project/i.test(a) ? FolderKanban : /invite|user|role/i.test(a) ? UserPlus : Activity)

export default function Team() {
  const me = useMe()
  const nav = useNavigate()
  const dispatch = useDispatch()
  const admin = me.access === 'admin'
  const team = useSelector((s) => s.team)
  const tasks = useSelector((s) => s.tasks)
  const online = useSelector((s) => s.online)
  const projects = useSelector((s) => s.projects)
  const [q, setQ] = useState('')
  const [roleF, setRoleF] = useState('All')
  const [page, setPage] = useState(1)
  const [dlg, setDlg] = useState(null)
  const listRef = useRef(null)
  const canInvite = admin || projects.some((p) => p.owner === me.id)
  const canAssignProject = projects.some((p) => canManage(p, me))

  const people = useMemo(() => team.map((m) => ({ ...m, open: tasks.filter((t) => t.assignee === m.id && t.col !== 'Done').length })), [team, tasks])
  const isOn = (p) => !!online[p.id] || p.id === me.id
  const labels = useMemo(() => {
    const c = {}
    people.forEach((p) => {
      const l = labelOf(p)
      c[l] = (c[l] || 0) + 1
    })
    return c
  }, [people])
  const roleList = [...new Set(['Admin', 'Developer', 'Designer', 'Member', ...Object.keys(labels)])]

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase()
    return people.filter((p) => (roleF === 'All' || labelOf(p) === roleF) && (!n || `${p.name} ${p.email}`.toLowerCase().includes(n)))
  }, [people, q, roleF])
  const pageCount = Math.max(1, Math.ceil(shown.length / PER_PAGE))
  const cur = Math.min(page, pageCount)
  const rows = shown.slice((cur - 1) * PER_PAGE, cur * PER_PAGE)

  const wk = new Date(Date.now() - 7 * 864e5).toISOString()
  const done = tasks.filter((t) => t.col === 'Done')
  const overdue = tasks.filter(late)
  const onTime = done.filter((t) => !t.due || !t.doneAt || t.doneAt <= t.due).length
  const eff = done.length + overdue.length ? Math.round((100 * onTime) / (done.length + overdue.length)) : null
  const doneWeek = done.filter((t) => t.updated > wk).length
  const joined = team.filter((m) => m.joined > wk).length
  const newProj = projects.filter((p) => String(p.created) > wk).length
  const activeProjects = projects.filter(isActive).length
  const onlineN = people.filter(isOn).length
  const stats = [
    ['Total Members', Users, <Num key="a" value={people.length} />, joined ? `+${joined}` : '', 'border-blue-500/50 from-blue-600/25', 'bg-blue-600'],
    ['Online Now', Wifi, <Num key="b" value={onlineN} />, `of ${people.length}`, 'border-emerald-500/50 from-emerald-600/25', 'bg-emerald-600'],
    [
      'Active Projects',
      FolderKanban,
      <Num key="c" value={activeProjects} />,
      newProj ? `+${newProj}` : '',
      'border-violet-500/50 from-violet-600/25',
      'bg-violet-600',
    ],
    [
      'Team Efficiency',
      Star,
      eff == null ? (
        '—'
      ) : (
        <>
          <Num value={eff} />%
        </>
      ),
      doneWeek ? `+${doneWeek} done` : '',
      'border-amber-500/50 from-amber-600/25',
      'bg-amber-500',
    ],
  ]
  const activity = useAudit(people.length + ':' + projects.length)
  const find = (id) => people.find((p) => p.id === id)
  const act = async (kind, p) => {
    if (kind === 'message') return nav(`/chat?with=${p.id}`)
    if (kind === 'remove') {
      if (
        await ask(`${p.name} will be removed from the team. Their tasks become unassigned and they are taken off every project.`, {
          title: 'Remove member?',
          confirmLabel: 'Remove member',
        })
      )
        dispatch(removeMember(p.id))
      return
    }
    setDlg({ kind, id: p.id })
  }
  const target = dlg?.id && find(dlg.id)

  return (
    <div className={`pj-page mx-auto flex max-w-[1500px] flex-col gap-4 `}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/40 sm:h-[72px] sm:w-[72px]">
            <Users size={30} />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-pj-fg sm:text-3xl">Our Team</h1>
            <p className="text-sm text-pj-mute">Collaborate, manage and grow together</p>
          </div>
        </div>
        {canInvite && (
          <button
            type="button"
            onClick={() => setDlg({ kind: 'invite' })}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3 text-base font-semibold text-white shadow-lg shadow-indigo-600/40 hover:brightness-110"
          >
            <UserPlus size={18} />
            Invite Member
          </button>
        )}
      </div>

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, Icon, val, delta, tone, dot]) => (
          <div key={label} className={`lift flex items-center gap-4 rounded-2xl border bg-gradient-to-br to-pj-tile p-4 ${tone}`}>
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full text-white shadow-lg ${dot}`}>
              <Icon size={26} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-medium text-pj-fg2">{label}</span>
              <span className="block text-3xl font-bold text-pj-fg">{val}</span>
            </span>
            {delta && <span className="self-end text-xs font-medium text-emerald-600 dark:text-emerald-400">{delta}</span>}
          </div>
        ))}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section ref={listRef} className={panel}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2.5 text-xl font-semibold text-pj-fg">
                <Users size={22} className="text-pj-acc" />
                Team Members <span className="text-sm font-normal text-pj-dim">({shown.length})</span>
              </h2>
              <div className="flex flex-1 flex-wrap justify-end gap-2">
                <label className="relative min-w-[11rem] max-w-xs flex-1">
                  <span className="sr-only">Search team members</span>
                  <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-pj-mute" />
                  <input
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value)
                      setPage(1)
                    }}
                    placeholder="Search team members..."
                    className={`${dkInput} !rounded-xl pl-10`}
                  />
                </label>
                <label className="relative">
                  <span className="sr-only">Filter by role</span>
                  <select
                    value={roleF}
                    onChange={(e) => {
                      setRoleF(e.target.value)
                      setPage(1)
                    }}
                    className="appearance-none rounded-xl border border-pj-line bg-pj-field py-2 pl-4 pr-9 text-sm text-pj-fg2 outline-none hover:border-indigo-400/50"
                  >
                    <option value="All">All Roles</option>
                    {roleList.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-pj-mute" />
                </label>
              </div>
            </div>
            {rows.length === 0 ? (
              <p className="py-12 text-center text-sm text-pj-dim">No members match your search.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {rows.map((p) => (
                  <MemberCard key={p.id} p={p} on={isOn(p)} isMe={p.id === me.id} admin={admin} canAssignProject={canAssignProject} onAct={act} />
                ))}
              </div>
            )}
            {pageCount > 1 && (
              <nav aria-label="Pages" className="mt-4 flex items-center justify-end gap-2 text-sm text-pj-mute">
                <button
                  type="button"
                  disabled={cur === 1}
                  onClick={() => setPage(cur - 1)}
                  aria-label="Previous page"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-pj-line bg-pj-field hover:bg-pj-btnh"
                >
                  <ChevronLeft size={15} />
                </button>
                <span>
                  {cur} / {pageCount}
                </span>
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
            )}
          </section>
          <Performance tasks={tasks} />
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
          <section className={panel}>
            <h2 className="mb-3 flex items-center gap-2.5 text-lg font-semibold text-pj-fg">
              <Zap size={20} className="text-pj-acc" />
              Team Activity
            </h2>
            {activity === null ? (
              <p className="text-sm text-pj-dim">Loading…</p>
            ) : activity.length === 0 ? (
              <p className="text-sm text-pj-dim">No activity yet.</p>
            ) : (
              <ul className="space-y-3.5">
                {activity.slice(0, 5).map((r) => {
                  const I = actIcon(r.action)
                  const who = people.find((p) => p.name === r.user)
                  return (
                    <li key={r.id} className="flex items-center gap-3">
                      {who ? (
                        <Face p={who} size={40} />
                      ) : (
                        <span className="grid h-10 w-10 place-items-center rounded-full bg-pj-soft2 text-pj-mute">
                          <User size={18} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block truncate text-pj-fg2">
                          <b>{r.user}</b> {r.action.toLowerCase()}
                        </span>
                        <span className="block truncate text-xs text-pj-dim">
                          {r.details ? `${r.details} · ` : ''}
                          {ago(r.at)}
                        </span>
                      </span>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-indigo-500/25 text-pj-link2">
                        <I size={16} />
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className={panel}>
            <h2 className="mb-3 flex items-center gap-2.5 text-base font-semibold text-pj-fg">
              <ShieldCheck size={19} className="text-pj-acc" />
              Team Roles
            </h2>
            <ul className="space-y-1.5">
              {roleList.map((r) => {
                const [I, , text, bg] = meta(r)
                const n = labels[r] || 0
                return (
                  <li key={r}>
                    <button
                      type="button"
                      onClick={() => {
                        setRoleF(r)
                        setPage(1)
                        listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-pj-soft"
                    >
                      <span className={`grid h-7 w-7 place-items-center rounded-md ${bg} ${text}`}>
                        <I size={14} />
                      </span>
                      <span className="flex-1 text-sm text-pj-fg2">{r}</span>
                      <span className="text-sm text-pj-mute">
                        {n} {n === 1 ? 'member' : 'members'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className={`${panel} md:col-span-2 xl:col-span-1`}>
            <h2 className="mb-3 flex items-center gap-2.5 text-base font-semibold text-pj-fg">
              <Zap size={19} className="text-pj-acc" />
              Quick Actions
            </h2>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                ...(canInvite ? [['Invite Member', UserPlus, 'from-indigo-600 to-violet-600', () => setDlg({ kind: 'invite' })]] : []),
                ['Create Project', FolderPlus, 'from-blue-600 to-sky-500', () => nav('/projects?new=1')],
                [
                  'Manage Team',
                  Settings,
                  'from-emerald-600 to-green-500',
                  () => (admin ? nav('/admin/users') : listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })),
                ],
              ].map(([l, I, g, fn]) => (
                <button
                  key={l}
                  type="button"
                  onClick={fn}
                  className={`flex min-h-[5.5rem] flex-col items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br px-2 text-center text-sm font-semibold text-white shadow-lg hover:brightness-110 ${g}`}
                >
                  <I size={22} />
                  {l}
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      {dlg?.kind === 'invite' && <InviteModal onClose={() => setDlg(null)} />}
      {dlg?.kind === 'profile' && target && (
        <Profile
          p={target}
          on={isOn(target)}
          isMe={target.id === me.id}
          nav={nav}
          onClose={() => setDlg(null)}
          onTask={() => setDlg({ kind: 'task', id: target.id })}
        />
      )}
      {dlg?.kind === 'task' && target && <TaskModal dark task={{ assignee: target.id }} onClose={() => setDlg(null)} />}
      {dlg?.kind === 'project' && target && <AssignProject m={target} onClose={() => setDlg(null)} />}
      {dlg?.kind === 'role' && target && <RoleModal m={target} self={target.id === me.id} onClose={() => setDlg(null)} />}
    </div>
  )
}
