import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Plus, Pencil, Trash2, Calendar, X, FolderPlus } from 'lucide-react'
import { addProject, updateProject, removeProject, leaveProject, useMe } from '../store'
import { Avatar, Modal, Field, Bar, EmptyState, ask, inputCls, btn, fmt, statuses, statusTone, grad, progressOf, today } from '../ui'

function ProjectModal({ project, onClose }) {
  const dispatch = useDispatch(); const me = useMe(); const team = useSelector((s) => s.team)
  const [f, setF] = useState({ name: '', desc: '', status: 'Planning', due: today(), members: [], ...project })
  const ownerId = f.owner || me.id
  const canManage = !f.id || f.owner === me.id || me.access === 'admin' // only the owner (or an admin) edits the team
  const options = team.filter((u) => u.access !== 'admin' && u.id !== ownerId && !f.members.some((m) => m.id === u.id))
  const addMember = (e) => { const u = team.find((x) => x.id === e.target.value); if (u) setF({ ...f, members: [...f.members, { id: u.id, name: u.name }] }) }
  const dropMember = (id) => setF({ ...f, members: f.members.filter((m) => m.id !== id) })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = (e) => {
    e.preventDefault(); if (!f.name.trim()) return
    dispatch(f.id ? updateProject({ ...f, name: f.name.trim() }) : addProject({ ...f, name: f.name.trim() })); onClose()
  }
  return (
    <Modal title={f.id ? 'Edit project' : 'New project'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Name"><input autoFocus className={inputCls} value={f.name} onChange={set('name')} /></Field>
        <Field label="Description"><textarea rows={2} className={inputCls} value={f.desc} onChange={set('desc')} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status"><select className={inputCls} value={f.status} onChange={set('status')}>{statuses.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Due date"><input type="date" className={inputCls} value={f.due} onChange={set('due')} /></Field>
        </div>
        {canManage && (
          <Field label="Team members">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {f.members.length === 0 && <span className="text-xs text-slate-400">Only you so far.</span>}
              {f.members.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">{m.name}
                  <button type="button" onClick={() => dropMember(m.id)} aria-label={`Remove ${m.name}`} className="hover:text-red-500"><X size={11} /></button></span>))}
            </div>
            <select className={inputCls} value="" onChange={addMember} disabled={options.length === 0}>
              <option value="">{options.length ? '+ Add a teammate…' : 'No one else to add yet'}</option>
              {options.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
            </select>
            <p className="mt-1 text-[11px] text-slate-400">Everyone in the team can chat in this project. Workspace admins can also view chats.</p>
          </Field>)}
        <button className={`${btn} w-full justify-center`}>{f.id ? 'Save changes' : 'Create project'}</button>
      </form>
    </Modal>
  )
}

export default function Projects() {
  const dispatch = useDispatch(); const [sp, setSp] = useSearchParams()
  const projects = useSelector((s) => s.projects); const tasks = useSelector((s) => s.tasks); const me = useMe()
  const [status, setStatus] = useState('All'); const [modal, setModal] = useState(null)
  useEffect(() => { if (sp.get('new')) { setModal({}); setSp({}, { replace: true }) } }, [sp, setSp])
  const list = projects.filter((p) => status === 'All' || p.status === status)
  return (
    <>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div><h1 className="text-2xl font-bold">Projects</h1><p className="text-sm text-slate-500">Progress is calculated from each project's tasks.</p></div>
        <div className="flex gap-2">
          <select className={`${inputCls} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
            {['All', ...statuses].map((s) => <option key={s}>{s}</option>)}</select>
          <button className={btn} onClick={() => setModal({})}><Plus size={15} /> New Project</button>
        </div>
      </div>
      {list.length === 0 && (
        <EmptyState icon={FolderPlus} title={status === 'All' ? 'No projects yet' : `No ${status} projects`} text={status === 'All' ? 'Create a project to start planning and assigning tasks.' : 'Try another status filter, or create a new project.'}>
          <button className={btn} onClick={() => setModal({})}><Plus size={15} /> New Project</button>
        </EmptyState>
      )}
      <div key={status} className="stagger grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((p) => {
          const pr = progressOf(tasks, p.id); const all = tasks.filter((t) => t.project === p.id)
          return (
            <div key={p.id} className="lift group bg-white rounded-xl border border-slate-100 overflow-hidden">
              <div className={`relative h-20 overflow-hidden bg-gradient-to-br ${grad(p.id)}`}><span className="absolute -bottom-3 right-3 text-6xl font-black text-white/20 transition-transform duration-500 group-hover:scale-125">{p.name[0]?.toUpperCase()}</span></div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{p.name}</p>
                  {(p.owner === me.id || me.access === 'admin') && <span className="flex gap-2 text-slate-400">
                    <button onClick={() => setModal(p)} aria-label={`Edit ${p.name}`} title="Edit" className="grid h-7 w-7 place-items-center rounded-md hover:bg-indigo-50 hover:text-indigo-600"><Pencil size={14} /></button>
                    <button onClick={async () => (await ask(`"${p.name}" with all of its tasks, automations and team chat will be permanently deleted.`, { title: 'Delete project?', confirmLabel: 'Delete project' })) && dispatch(removeProject(p.id))} aria-label={`Delete ${p.name}`} title="Delete" className="grid h-7 w-7 place-items-center rounded-md hover:bg-red-50 hover:text-red-500"><Trash2 size={14} /></button>
                  </span>}
                </div>
                <p className="text-sm text-slate-500 mb-2">{p.desc || 'No description'}</p>
                <p className={`text-xs mb-2 ${statusTone[p.status]}`}>● {p.status}</p>
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex -space-x-1.5">
                    {[{ id: p.owner, name: p.ownerName || 'Owner' }, ...p.members].slice(0, 4).map((m) => <span key={m.id} title={m.name} className="rounded-full ring-2 ring-white"><Avatar name={m.name} size={22} /></span>)}
                  </span>
                  <span className="text-[11px] text-slate-400">{p.members.length + 1} in team</span>
                  {p.members.some((m) => m.id === me.id) && <button onClick={async () => (await ask(`You will lose access to "${p.name}" and its chat.`, { title: 'Leave this team?', confirmLabel: 'Leave team' })) && dispatch(leaveProject({ id: p.id, me: me.id }))} className="ml-auto text-[11px] text-slate-400 hover:text-red-500">Leave team</button>}
                </div>
                <div className="flex items-center gap-2"><Bar value={pr} /><span className="text-xs font-medium">{pr}%</span></div>
                <div className="flex justify-between text-xs text-slate-500 mt-2"><span>{all.filter((t) => t.col === 'Done').length}/{all.length} tasks done</span><span className="flex items-center gap-1"><Calendar size={11} />{fmt(p.due)}</span></div>
              </div>
            </div>
          )
        })}
      </div>
      {modal && <ProjectModal project={modal} onClose={() => setModal(null)} />}
    </>
  )
}
