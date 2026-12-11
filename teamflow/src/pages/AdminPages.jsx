import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Trash2 } from 'lucide-react'
import { ACCESS, COLS, useMe, setRole, removeMember, removeProject, removeTask, moveTask } from '../store'
import { Avatar, inputCls, card, fmt, progressOf, statusTone, today } from '../ui'

const H = ({ title, sub }) => <div className="mb-4"><h1 className="text-2xl font-bold">{title}</h1><p className="text-sm text-slate-500">{sub}</p></div>
const Del = ({ onClick }) => <button className="text-slate-400 hover:text-red-500" onClick={onClick}><Trash2 size={15} /></button>

export function AdminUsers() {
  const dispatch = useDispatch(); const me = useMe(); const team = useSelector((s) => s.team); const tasks = useSelector((s) => s.tasks)
  return (
    <>
      <H title="Users" sub={`${team.length} accounts. Members sign up on the User portal; admins use the Admin portal with the admin code.`} />
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm"><thead><tr className="text-left text-slate-500"><th className="pb-2">User</th><th>Role</th><th>Open tasks</th><th /></tr></thead>
          <tbody>{team.map((m) => (
            <tr key={m.id} className="border-t border-slate-100">
              <td className="py-2"><div className="flex items-center gap-2"><Avatar name={m.name} /><div><p className="font-medium">{m.name}{m.id === me.id && ' (you)'}</p><p className="text-xs text-slate-400">{m.email}</p></div></div></td>
              <td><select disabled={m.id === me.id} className={`${inputCls} !w-auto !py-1 capitalize`} value={m.access} onChange={(e) => dispatch(setRole({ id: m.id, role: e.target.value }))}>{ACCESS.map((r) => <option key={r}>{r}</option>)}</select></td>
              <td>{tasks.filter((t) => t.assignee === m.id && t.col !== 'Done').length}</td>
              <td>{m.id !== me.id && <Del onClick={() => window.confirm(`Remove ${m.name}? Their tasks become unassigned.`) && dispatch(removeMember(m.id))} />}</td>
            </tr>))}</tbody></table>
      </div>
    </>
  )
}

export function AdminProjects() {
  const dispatch = useDispatch(); const projects = useSelector((s) => s.projects); const tasks = useSelector((s) => s.tasks)
  return (
    <>
      <H title="All projects" sub="Every project in the workspace." />
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm"><thead><tr className="text-left text-slate-500"><th className="pb-2">Project</th><th>Owner</th><th>Status</th><th>Progress</th><th>Due</th><th /></tr></thead>
          <tbody>{projects.map((p) => (
            <tr key={p.id} className="border-t border-slate-100"><td className="py-2 font-medium">{p.name}</td><td>{p.ownerName}</td><td className={statusTone[p.status]}>{p.status}</td>
              <td>{progressOf(tasks, p.id)}%</td><td>{fmt(p.due)}</td>
              <td><Del onClick={() => window.confirm(`Delete "${p.name}" and its tasks?`) && dispatch(removeProject(p.id))} /></td></tr>))}
            {projects.length === 0 && <tr><td colSpan={6} className="py-3 text-slate-500">No projects yet.</td></tr>}</tbody></table>
      </div>
    </>
  )
}

export function AdminTasks() {
  const dispatch = useDispatch(); const tasks = useSelector((s) => s.tasks); const projects = useSelector((s) => s.projects); const team = useSelector((s) => s.team)
  const [status, setStatus] = useState('All'); const [q, setQ] = useState('')
  const list = tasks.filter((t) => (status === 'All' || t.col === status) && t.title.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <H title="All tasks" sub={`${list.length} of ${tasks.length} tasks`} />
      <div className="flex gap-2 mb-3">
        <input className={`${inputCls} max-w-xs`} placeholder="Search tasks…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${inputCls} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>{['All', ...COLS].map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm"><thead><tr className="text-left text-slate-500"><th className="pb-2">Task</th><th>Project</th><th>Assignee</th><th>Priority</th><th>Status</th><th>Due</th><th /></tr></thead>
          <tbody>{list.map((t) => (
            <tr key={t.id} className="border-t border-slate-100">
              <td className="py-2 font-medium">{t.title}</td><td>{projects.find((p) => p.id === t.project)?.name || '—'}</td><td>{team.find((m) => m.id === t.assignee)?.name || '—'}</td>
              <td>{t.priority}</td>
              <td><select className={`${inputCls} !w-auto !py-1`} value={t.col} onChange={(e) => dispatch(moveTask({ id: t.id, col: e.target.value }))}>{COLS.map((c) => <option key={c}>{c}</option>)}</select></td>
              <td className={t.col !== 'Done' && t.due && t.due < today() ? 'text-red-500' : ''}>{fmt(t.due)}</td>
              <td><Del onClick={() => window.confirm('Delete this task?') && dispatch(removeTask(t.id))} /></td></tr>))}
            {list.length === 0 && <tr><td colSpan={7} className="py-3 text-slate-500">No tasks found.</td></tr>}</tbody></table>
      </div>
    </>
  )
}
