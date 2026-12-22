import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { X, Code2, BarChart3, ShieldCheck, Smartphone, Cloud, Layers, Rocket, Database, Crown } from 'lucide-react'
import { addProject, updateProject, useMe } from '../store'
import { Avatar, Modal, Field, inputCls, btn, btn2, statuses, today } from '../ui'

// ---- small helpers shared by the Projects list and the Project Details page ----
export const DONE_LIKE = ['Completed', 'Archived']
export const isActive = (p) => !['Completed', 'On Hold', 'Archived'].includes(p.status)
export const isOverdue = (p) => !!p.due && p.due < today() && !DONE_LIKE.includes(p.status)
export const canManage = (p, me) => p.owner === me.id || me.access === 'admin' // the server enforces the same rule
export const ago = (d) => {
  const s = Math.max(0, (Date.now() - new Date(d)) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
export const everyone = (p) => [{ id: p.owner, name: p.ownerName || 'Owner' }, ...p.members]

// ---- design tokens (light and dark values live in index.css, so these follow the theme switch) ----
export const panelCls = 'rounded-2xl border border-pj-line bg-pj-panel p-4 shadow-lg shadow-slate-400/20 dark:shadow-black/20 md:p-5'
export const dkInput =
  'w-full rounded-xl border border-pj-line bg-pj-field px-3 py-2 text-sm text-pj-fg2 outline-none placeholder:text-pj-dim hover:border-indigo-400/60 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/20'
export const btnDark = 'inline-flex items-center gap-1.5 rounded-lg border border-pj-line bg-pj-btn px-3 py-2 text-sm font-medium text-pj-fg2 hover:bg-pj-btnh'
export const fmtLong = (d) => {
  if (!d) return ''
  const [y, m, day] = d.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// every project gets its own colour (icon tile, progress bar, bottom edge of its card)
const PALETTE = [
  ['#2563eb', '#60a5fa'],
  ['#2563eb', '#60a5fa'],
  ['#10b981', '#34d399'],
  ['#f59e0b', '#fbbf24'],
  ['#6366f1', '#f472b6'],
  ['#6366f1', '#818cf8'],
]
export const colorOf = (id) => PALETTE[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length]

const pill = {
  Planning: 'bg-sky-500 text-white',
  'In Progress': 'bg-blue-500 text-white',
  'On Track': 'bg-emerald-600 text-white',
  Review: 'bg-purple-500 text-white',
  Completed: 'bg-emerald-600 text-white',
  'On Hold': 'bg-amber-400 text-slate-900',
  Archived: 'bg-slate-500 text-white',
}
// grouped: the list shows every running project simply as "Active" (the exact status is on the details page)
export const StatusPill = ({ status, grouped }) => {
  const label = grouped && isActive({ status }) ? 'Active' : status
  const tone = grouped && isActive({ status }) ? 'bg-emerald-600 text-white' : pill[status]
  return <span className={`shrink-0 rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${tone || 'bg-slate-500 text-white'}`}>{label}</span>
}

const ICONS = [Code2, BarChart3, ShieldCheck, Smartphone, Cloud, Layers, Rocket, Database]
export function ProjectIcon({ p, size = 48 }) {
  const Icon = ICONS[[...p.id].reduce((a, c) => a + c.charCodeAt(0), 0) % ICONS.length]
  const [a, b] = colorOf(p.id)
  return (
    <span
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${a}, ${b})`, boxShadow: `0 6px 18px -6px ${a}` }}
      className="grid shrink-0 place-items-center rounded-xl text-pj-fg"
    >
      <Icon size={size * 0.5} />
    </span>
  )
}

export const Meter = ({ value, color, className = '' }) => (
  <div
    className={`h-2 flex-1 overflow-hidden rounded-full bg-pj-soft2 ${className}`}
    role="progressbar"
    aria-valuenow={value}
    aria-valuemin={0}
    aria-valuemax={100}
  >
    <div className="bar h-full rounded-full" style={{ width: `${value}%`, background: color }} />
  </div>
)

export const Empty = ({ icon: Icon, title, text, children }) => (
  <div className="anim-rise rounded-2xl border-2 border-dashed border-pj-line bg-pj-soft px-4 py-10 text-center">
    {Icon && (
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-indigo-500/20 text-pj-link">
        <Icon size={24} />
      </div>
    )}
    <p className="text-sm font-semibold text-pj-fg2">{title}</p>
    {text && <p className="mx-auto mt-1 max-w-xs text-xs text-pj-dim">{text}</p>}
    {children && <div className="mt-4 flex justify-center">{children}</div>}
  </div>
)

export const AvatarStack = ({ list, max = 4, size = 24 }) => (
  <span className="flex -space-x-1.5">
    {list.slice(0, max).map((m) => (
      <span key={m.id} title={m.name} className="rounded-full ring-2 ring-pj-card">
        <Avatar name={m.name} size={size} />
      </span>
    ))}
    {list.length > max && (
      <span
        className="grid place-items-center rounded-full bg-pj-soft2 text-[10px] font-semibold text-pj-mute ring-2 ring-pj-card"
        style={{ width: size, height: size }}
      >
        +{list.length - max}
      </span>
    )}
  </span>
)

// ---- team picker used by both the create/edit form and the Manage Members dialog ----
function TeamPicker({ ownerId, members, setMembers }) {
  const team = useSelector((s) => s.team)
  const options = team.filter((u) => u.access !== 'admin' && u.id !== ownerId && !members.some((m) => m.id === u.id))
  const add = (e) => {
    const u = team.find((x) => x.id === e.target.value)
    if (u) setMembers([...members, { id: u.id, name: u.name }])
  }
  const drop = (id) => setMembers(members.filter((m) => m.id !== id))
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {members.length === 0 && <span className="text-xs text-pj-dim">Only the owner so far.</span>}
        {members.map((m) => (
          <span key={m.id} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
            {m.name}
            <button type="button" onClick={() => drop(m.id)} aria-label={`Remove ${m.name}`} className="hover:text-red-500">
              <X size={11} />
            </button>
          </span>
        ))}
      </div>
      <select className={inputCls} value="" onChange={add} disabled={options.length === 0}>
        <option value="">{options.length ? '+ Add a teammate…' : 'No one else to add yet'}</option>
        {options.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} ({u.email})
          </option>
        ))}
      </select>
      <p className="mt-1 text-[11px] text-pj-dim">Everyone in the team can chat in this project. Workspace admins can also view chats.</p>
    </>
  )
}

// ---- Create project / Edit project ----
export function ProjectModal({ project, onClose }) {
  const dispatch = useDispatch()
  const me = useMe()
  const [f, setF] = useState({ name: '', desc: '', status: 'Planning', due: today(), members: [], ...project })
  const ownerId = f.owner || me.id
  const mayEditTeam = !f.id || f.owner === me.id || me.access === 'admin' // only the owner (or an admin) edits the team
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = (e) => {
    e.preventDefault()
    if (!f.name.trim()) return
    dispatch(f.id ? updateProject({ ...f, name: f.name.trim() }) : addProject({ ...f, name: f.name.trim() }))
    onClose()
  }
  return (
    <Modal title={f.id ? 'Edit project' : 'Create project'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Project name">
          <input autoFocus required maxLength={80} placeholder="e.g. TeamFlow Web App" className={inputCls} value={f.name} onChange={set('name')} />
        </Field>
        <Field label="Description">
          <textarea rows={2} maxLength={500} placeholder="What is this project about?" className={inputCls} value={f.desc} onChange={set('desc')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status">
            <select className={inputCls} value={f.status} onChange={set('status')}>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Deadline">
            <input type="date" className={inputCls} value={f.due} onChange={set('due')} />
          </Field>
        </div>
        {mayEditTeam && (
          <Field label="Team members">
            <TeamPicker ownerId={ownerId} members={f.members} setMembers={(members) => setF({ ...f, members })} />
          </Field>
        )}
        <div className="mt-1 flex gap-2">
          <button type="button" className={`${btn2} flex-1 justify-center`} onClick={onClose}>
            Cancel
          </button>
          <button className={`${btn} flex-1 justify-center`}>{f.id ? 'Save changes' : 'Create project'}</button>
        </div>
      </form>
    </Modal>
  )
}

// ---- Manage members ----
export function MembersModal({ project, onClose }) {
  const dispatch = useDispatch()
  const [members, setMembers] = useState(project.members)
  const save = () => {
    dispatch(updateProject({ ...project, members }))
    onClose()
  }
  return (
    <Modal title={`Members · ${project.name}`} onClose={onClose}>
      <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-slate-50 px-3 py-2">
        <Avatar name={project.ownerName || 'Owner'} size={28} />
        <span className="flex-1 text-sm font-medium">{project.ownerName || 'Owner'}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-600">
          <Crown size={11} /> Owner
        </span>
      </div>
      <TeamPicker ownerId={project.owner} members={members} setMembers={setMembers} />
      <div className="mt-4 flex gap-2">
        <button type="button" className={`${btn2} flex-1 justify-center`} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={`${btn} flex-1 justify-center`} onClick={save}>
          Save members
        </button>
      </div>
    </Modal>
  )
}
