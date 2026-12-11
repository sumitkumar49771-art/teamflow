import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { DndContext, useDraggable, useDroppable, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { Plus, GripVertical, Pencil, Trash2, CircleCheck, Calendar } from 'lucide-react'
import { COLS, useMe, addTask, updateTask, moveTask, removeTask } from '../store'
import { Modal, Field, inputCls, btn, fmt, today, Avatar } from '../ui'

const prio = { High: 'bg-red-50 text-red-500', Medium: 'bg-amber-50 text-amber-600', Low: 'bg-emerald-50 text-emerald-600' }
const tone = { 'To Do': 'bg-slate-100', 'In Progress': 'bg-sky-50', Review: 'bg-purple-50', Done: 'bg-emerald-50' }

function TaskModal({ task, onClose }) {
  const dispatch = useDispatch(); const me = useMe()
  const projects = useSelector((s) => s.projects); const team = useSelector((s) => s.team)
  const [f, setF] = useState({ title: '', project: projects[0]?.id || '', assignee: me.id, priority: 'Medium', due: today(), col: 'To Do', ...task })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = (e) => {
    e.preventDefault(); if (!f.title.trim()) return
    dispatch(f.id ? updateTask({ ...f, title: f.title.trim() }) : addTask({ ...f, title: f.title.trim() })); onClose()
  }
  return (
    <Modal title={f.id ? 'Edit task' : 'New task'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Title"><input autoFocus className={inputCls} value={f.title} onChange={set('title')} /></Field>
        <Field label="Project"><select className={inputCls} value={f.project} onChange={set('project')}>
          <option value="">No project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Assigned to"><select className={inputCls} value={f.assignee} onChange={set('assignee')}>
          <option value="">Unassigned</option>{team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority"><select className={inputCls} value={f.priority} onChange={set('priority')}>{Object.keys(prio).map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Status"><select className={inputCls} value={f.col} onChange={set('col')}>{COLS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <Field label="Due date"><input type="date" className={inputCls} value={f.due} onChange={set('due')} /></Field>
        <button className={`${btn} w-full justify-center`}>{f.id ? 'Save changes' : 'Add task'}</button>
      </form>
    </Modal>
  )
}

function Card({ t, onEdit }) {
  const dispatch = useDispatch()
  const project = useSelector((s) => s.projects.find((p) => p.id === t.project))
  const who = useSelector((s) => s.team.find((m) => m.id === t.assignee))
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: t.id })
  const done = t.col === 'Done'; const late = !done && t.due && t.due < today()
  return (
    <div ref={setNodeRef} style={transform ? { transform: `translate(${transform.x}px,${transform.y}px)` } : undefined}
      className={`bg-white rounded-lg p-2.5 text-sm shadow-sm ${isDragging ? 'opacity-80 relative z-50 shadow-lg' : ''}`}>
      <div className="flex items-start gap-1.5">
        <button {...listeners} {...attributes} className="mt-0.5 cursor-grab touch-none text-slate-300"><GripVertical size={14} /></button>
        <div className="flex-1 min-w-0">
          <p className={`font-medium flex items-center gap-1.5 ${done ? 'text-slate-500 line-through' : ''}`}>{done && <CircleCheck size={14} className="text-emerald-500 shrink-0" />}{t.title}</p>
          {project && <p className="text-xs text-slate-400 truncate">{project.name}</p>}
        </div>
        <button onClick={() => onEdit(t)} className="text-slate-400 hover:text-indigo-600"><Pencil size={13} /></button>
        <button onClick={() => window.confirm('Delete this task?') && dispatch(removeTask(t.id))} className="text-slate-400 hover:text-red-500"><Trash2 size={13} /></button>
      </div>
      <div className="flex items-center justify-between mt-2 text-xs">
        <span className={`flex items-center gap-1 ${late ? 'text-red-500' : 'text-slate-500'}`}><Calendar size={11} />{fmt(t.due)}</span>
        <span className="flex items-center gap-1.5">{who && <Avatar name={who.name} size={18} />}<span className={`rounded px-1.5 ${prio[t.priority]}`}>{t.priority}</span></span>
      </div>
    </div>
  )
}

function Column({ name, list, onAdd, onEdit }) {
  const { setNodeRef, isOver } = useDroppable({ id: name })
  return (
    <div ref={setNodeRef} className={`min-h-44 w-[84%] shrink-0 snap-center rounded-xl p-2.5 sm:w-auto sm:shrink sm:min-h-40 sm:rounded-lg sm:p-2 ${tone[name]} ${isOver ? 'ring-2 ring-indigo-300' : ''}`}>
      <p className="text-xs font-semibold mb-2">{name} <span className="text-slate-400 ml-1">{list.length}</span></p>
      <div className="flex flex-col gap-2">{list.map((t) => <Card key={t.id} t={t} onEdit={onEdit} />)}</div>
      <button onClick={() => onAdd(name)} className="mt-2 text-xs text-indigo-600 flex items-center gap-1"><Plus size={12} /> Add Task</button>
    </div>
  )
}

export function Board({ filter = () => true }) {
  const dispatch = useDispatch(); const tasks = useSelector((s) => s.tasks); const [modal, setModal] = useState(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const list = tasks.filter(filter)
  return (
    <>
      <DndContext sensors={sensors} onDragEnd={({ active, over }) => over && dispatch(moveTask({ id: active.id, col: over.id }))}>
        <div className="snap-board -mx-1 flex gap-3 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-4">
          {COLS.map((c) => <Column key={c} name={c} list={list.filter((t) => t.col === c)} onAdd={(col) => setModal({ col })} onEdit={setModal} />)}
        </div>
      </DndContext>
      {modal && <TaskModal task={modal} onClose={() => setModal(null)} />}
    </>
  )
}

export default function Tasks() {
  const me = useMe(); const [sp] = useSearchParams(); const q = (sp.get('q') || '').toLowerCase()
  const [mine, setMine] = useState(!sp.get('all'))
  return (
    <>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div><h1 className="text-xl font-bold sm:text-2xl">My Tasks</h1><p className="text-sm text-slate-500">Drag cards between columns to update status.{q && ` Search: "${q}"`}</p></div>
        <div className="grid w-full grid-cols-2 gap-1 bg-white border border-slate-200 rounded-lg p-1 text-sm sm:flex sm:w-auto">
          {[[true, 'Assigned to me'], [false, 'All tasks']].map(([v, l]) => (
            <button key={l} onClick={() => setMine(v)} className={`px-3 py-1.5 rounded-md ${mine === v ? 'bg-indigo-600 text-white' : ''}`}>{l}</button>))}
        </div>
      </div>
      <div className="rounded-2xl border border-slate-100 bg-white/90 p-3 shadow-sm backdrop-blur sm:p-4">
        <Board filter={(t) => (!mine || t.assignee === me.id) && t.title.toLowerCase().includes(q)} />
      </div>
    </>
  )
}
