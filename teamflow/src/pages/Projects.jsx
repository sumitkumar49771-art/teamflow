import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Plus, Pencil, Trash2, Calendar } from 'lucide-react'
import { addProject, updateProject, removeProject } from '../store'
import { Modal, Field, inputCls, btn, fmt, statuses, statusTone, grad, progressOf, today } from '../ui'

function ProjectModal({ project, onClose }) {
  const dispatch = useDispatch()
  const [f, setF] = useState({ name: '', desc: '', status: 'Planning', due: today(), ...project })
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
        <button className={`${btn} w-full justify-center`}>{f.id ? 'Save changes' : 'Create project'}</button>
      </form>
    </Modal>
  )
}

export default function Projects() {
  const dispatch = useDispatch(); const [sp, setSp] = useSearchParams()
  const projects = useSelector((s) => s.projects); const tasks = useSelector((s) => s.tasks)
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
      {list.length === 0 && <p className="text-slate-500 text-sm">No projects here yet. Click "New Project" to add one.</p>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((p) => {
          const pr = progressOf(tasks, p.id); const all = tasks.filter((t) => t.project === p.id)
          return (
            <div key={p.id} className="bg-white rounded-xl border border-slate-100 overflow-hidden">
              <div className={`h-20 bg-gradient-to-br ${grad(p.id)}`} />
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{p.name}</p>
                  <span className="flex gap-2 text-slate-400">
                    <button onClick={() => setModal(p)} className="hover:text-indigo-600"><Pencil size={14} /></button>
                    <button onClick={() => window.confirm(`Delete "${p.name}" and its tasks?`) && dispatch(removeProject(p.id))} className="hover:text-red-500"><Trash2 size={14} /></button>
                  </span>
                </div>
                <p className="text-sm text-slate-500 mb-2">{p.desc || 'No description'}</p>
                <p className={`text-xs mb-3 ${statusTone[p.status]}`}>● {p.status}</p>
                <div className="flex items-center gap-2"><div className="flex-1 h-1.5 rounded bg-slate-100"><div className="h-full rounded bg-indigo-500" style={{ width: `${pr}%` }} /></div><span className="text-xs">{pr}%</span></div>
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
