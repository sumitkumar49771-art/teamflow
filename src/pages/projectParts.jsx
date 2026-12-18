import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { X, Code2, BarChart3, ShieldCheck, Smartphone, Cloud, Layers, Rocket, Database, Crown } from 'lucide-react'
import { addProject, updateProject, useMe } from '../store'
import { Avatar, Modal, Field, inputCls, btn, btn2, statuses, grad, today } from '../ui'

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

const pill = {
  Planning: 'bg-orange-50 text-orange-600', 'In Progress': 'bg-blue-50 text-blue-600', 'On Track': 'bg-emerald-50 text-emerald-600',
  Review: 'bg-purple-50 text-purple-600', Completed: 'bg-green-100 text-green-700', 'On Hold': 'bg-amber-50 text-amber-600', Archived: 'bg-slate-100 text-slate-500',
}
export const StatusPill = ({ status }) => <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${pill[status] || 'bg-slate-100 text-slate-500'}`}>{status}</span>

const ICONS = [Code2, BarChart3, ShieldCheck, Smartphone, Cloud, Layers, Rocket, Database]
export function ProjectIcon({ p, size = 44 }) {
  const Icon = ICONS[[...p.id].reduce((a, c) => a + c.charCodeAt(0), 0) % ICONS.length]
  return <span style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md ${grad(p.id)}`}><Icon size={size * 0.5} /></span>
}

export const AvatarStack = ({ list, max = 4, size = 24 }) => (
  <span className="flex -space-x-1.5">
    {list.slice(0, max).map((m) => <span key={m.id} title={m.name} className="rounded-full ring-2 ring-white"><Avatar name={m.name} size={size} /></span>)}
    {list.length > max && <span className="grid place-items-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-500 ring-2 ring-white" style={{ width: size, height: size }}>+{list.length - max}</span>}
  </span>
)

// ---- team picker used by both the create/edit form and the Manage Members dialog ----
function TeamPicker({ ownerId, members, setMembers }) {
  const team = useSelector((s) => s.team)
  const options = team.filter((u) => u.access !== 'admin' && u.id !== ownerId && !members.some((m) => m.id === u.id))
  const add = (e) => { const u = team.find((x) => x.id === e.target.value); if (u) setMembers([...members, { id: u.id, name: u.name }]) }
  const drop = (id) => setMembers(members.filter((m) => m.id !== id))
  return (
    <>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {members.length === 0 && <span className="text-xs text-slate-400">Only the owner so far.</span>}
        {members.map((m) => (
          <span key={m.id} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">{m.name}
            <button type="button" onClick={() => drop(m.id)} aria-label={`Remove ${m.name}`} className="hover:text-red-500"><X size={11} /></button></span>))}
      </div>
      <select className={inputCls} value="" onChange={add} disabled={options.length === 0}>
        <option value="">{options.length ? '+ Add a teammate…' : 'No one else to add yet'}</option>
        {options.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
      </select>
      <p className="mt-1 text-[11px] text-slate-400">Everyone in the team can chat in this project. Workspace admins can also view chats.</p>
    </>
  )
}

// ---- Create project / Edit project ----
export function ProjectModal({ project, onClose }) {
  const dispatch = useDispatch(); const me = useMe()
  const [f, setF] = useState({ name: '', desc: '', status: 'Planning', due: today(), members: [], ...project })
  const ownerId = f.owner || me.id
  const mayEditTeam = !f.id || f.owner === me.id || me.access === 'admin' // only the owner (or an admin) edits the team
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = (e) => {
    e.preventDefault(); if (!f.name.trim()) return
    dispatch(f.id ? updateProject({ ...f, name: f.name.trim() }) : addProject({ ...f, name: f.name.trim() })); onClose()
  }
  return (
    <Modal title={f.id ? 'Edit project' : 'Create project'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Project name"><input autoFocus required maxLength={80} placeholder="e.g. TeamFlow Web App" className={inputCls} value={f.name} onChange={set('name')} /></Field>
        <Field label="Description"><textarea rows={2} maxLength={500} placeholder="What is this project about?" className={inputCls} value={f.desc} onChange={set('desc')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status"><select className={inputCls} value={f.status} onChange={set('status')}>{statuses.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Deadline"><input type="date" className={inputCls} value={f.due} onChange={set('due')} /></Field>
        </div>
        {mayEditTeam && <Field label="Team members"><TeamPicker ownerId={ownerId} members={f.members} setMembers={(members) => setF({ ...f, members })} /></Field>}
        <div className="mt-1 flex gap-2">
          <button type="button" className={`${btn2} flex-1 justify-center`} onClick={onClose}>Cancel</button>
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
  const save = () => { dispatch(updateProject({ ...project, members })); onClose() }
  return (
    <Modal title={`Members · ${project.name}`} onClose={onClose}>
      <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-slate-50 px-3 py-2">
        <Avatar name={project.ownerName || 'Owner'} size={28} />
        <span className="flex-1 text-sm font-medium">{project.ownerName || 'Owner'}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-600"><Crown size={11} /> Owner</span>
      </div>
      <TeamPicker ownerId={project.owner} members={members} setMembers={setMembers} />
      <div className="mt-4 flex gap-2">
        <button type="button" className={`${btn2} flex-1 justify-center`} onClick={onClose}>Cancel</button>
        <button type="button" className={`${btn} flex-1 justify-center`} onClick={save}>Save members</button>
      </div>
    </Modal>
  )
}
