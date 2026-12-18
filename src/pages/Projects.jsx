import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Plus, Search, FolderKanban, CheckCircle2, Clock, AlertTriangle, Calendar, ArrowRight, MoreVertical, Eye, Pencil, Users, Archive, ArchiveRestore, Trash2, LogOut, FolderPlus, Activity as ActivityIcon, BarChart3, X } from 'lucide-react'
import { removeProject, updateProject, leaveProject, useMe } from '../store'
import { api } from '../api'
import { Avatar, Bar, EmptyState, ask, btn, fmt, inputCls, progressOf, dayKey } from '../ui'
import { ProjectModal, MembersModal, ProjectIcon, StatusPill, AvatarStack, isActive, isOverdue, canManage, everyone, ago } from './projectParts'

const panel = 'rounded-2xl border border-slate-100 bg-white/95 p-4 shadow-sm md:p-5'
const TABS = ['All', 'Active', 'Completed', 'On Hold', 'Archived']
const inTab = (p, t) => t === 'All' || (t === 'Active' ? isActive(p) : t === 'Overdue' ? isOverdue(p) : p.status === t)
const SORTS = { latest: 'Latest', oldest: 'Oldest', due: 'Due soon', name: 'Name A–Z' }
const sorters = {
  latest: (a, b) => String(b.created).localeCompare(String(a.created)),
  oldest: (a, b) => String(a.created).localeCompare(String(b.created)),
  due: (a, b) => (a.due || '9999').localeCompare(b.due || '9999'),
  name: (a, b) => a.name.localeCompare(b.name),
}

// ---- Project Overview: how much of the work was finished by each point in time ----
const endOf = (d) => dayKey(d)
function overviewSeries(tasks, mode) {
  const total = tasks.length; const now = new Date(); const todayKey = dayKey(now)
  const pct = (key) => (total ? Math.round((100 * tasks.filter((t) => t.col === 'Done' && (!t.doneAt || t.doneAt <= key)).length) / total) : 0)
  const point = (label, date) => ({ label, v: endOf(date) > todayKey ? null : pct(endOf(date)) }) // days still to come stay empty
  if (mode === 'week') {
    const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7))
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((l, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return point(l, d) })
  }
  if (mode === 'month') {
    const y = now.getFullYear(), m = now.getMonth(), last = new Date(y, m + 1, 0).getDate()
    return [7, 14, 21, 28, ...(last > 28 ? [last] : [])].map((day, i) => point(`Week ${i + 1}`, new Date(y, m, day)))
  }
  return Array.from({ length: 6 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + i + 1, 0); return point(d.toLocaleDateString('en-IN', { month: 'short' }), d) })
}
const OVERVIEW = { week: 'This Week', month: 'This Month', months: 'Last 6 Months' }

function Overview({ tasks }) {
  const [mode, setMode] = useState('month')
  const data = useMemo(() => overviewSeries(tasks, mode), [tasks, mode])
  return (
    <section className={`${panel} lg:col-span-3`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><BarChart3 size={17} className="text-indigo-600" />Project Overview</h2>
        <select aria-label="Period" className={`${inputCls} !w-auto !py-1 text-xs`} value={mode} onChange={(e) => setMode(e.target.value)}>
          {Object.entries(OVERVIEW).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      <p className="mb-2 text-xs text-slate-400">Share of all tasks completed (%)</p>
      {tasks.length === 0 ? <p className="grid h-44 place-items-center text-xs text-slate-400">Add tasks to your projects to see progress here.</p> : (
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
              <defs><linearGradient id="pj-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} /><stop offset="100%" stopColor="#6366f1" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v) => [`${v}%`, 'Completed']} contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }} />
              <Area type="monotone" dataKey="v" stroke="#6366f1" strokeWidth={2.5} fill="url(#pj-g)" dot={{ r: 3.5, fill: '#fff', stroke: '#6366f1', strokeWidth: 2 }} connectNulls={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>)}
    </section>
  )
}

// ---- Recent Activity: who created / updated a project (from the audit trail) ----
const VERB = { 'Created Project': 'created', 'Updated Project': 'updated', 'Deleted Project': 'deleted', 'Left Project': 'left' }
function Recent({ refresh }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      api.get('/audit', { params: { days: 30, limit: 50 } })
        .then((r) => { if (live) setRows(r.data.rows.filter((x) => x.module === 'Projects' && VERB[x.action]).slice(0, 6)) })
        .catch(() => { if (live) setRows([]) })
    }, 500) // the audit row of a change that has just happened is written a moment later
    return () => { live = false; clearTimeout(t) }
  }, [refresh])
  return (
    <section className={`${panel} lg:col-span-2`}>
      <h2 className="mb-3 flex items-center gap-2 font-semibold"><ActivityIcon size={17} className="text-indigo-600" />Recent Activity</h2>
      {rows === null && <p className="py-6 text-center text-xs text-slate-400">Loading…</p>}
      {rows?.length === 0 && <p className="py-6 text-center text-xs text-slate-400">No project activity yet.</p>}
      <ul className="flex flex-col gap-3">
        {rows?.map((r) => (
          <li key={r.id} className="flex items-center gap-2.5 text-sm">
            <Avatar name={r.user} size={28} />
            <span className="min-w-0 flex-1 truncate"><b className="font-semibold">{r.user}</b> {VERB[r.action]} project <span className="text-slate-600">“{r.project?.name || r.details || 'Untitled'}”</span></span>
            <span className="shrink-0 text-[11px] text-slate-400">{ago(r.at)}</span>
          </li>))}
      </ul>
    </section>
  )
}

// ---- the ⋮ menu on a card ----
function CardMenu({ items }) {
  const [open, setOpen] = useState(false); const box = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div ref={box} className="relative" onClick={(e) => e.stopPropagation()}>
      <button type="button" aria-label="Project actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><MoreVertical size={16} /></button>
      {open && (
        <div role="menu" className="menu-pop absolute right-0 top-9 z-30 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-sm shadow-xl">
          {items.map(([label, Icon, fn, danger]) => (
            <button key={label} role="menuitem" onClick={() => { setOpen(false); fn() }} className={`flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50 ${danger ? 'text-red-500 hover:!bg-red-50' : 'text-slate-700'}`}><Icon size={15} />{label}</button>))}
        </div>)}
    </div>
  )
}

const Stat = ({ icon: Icon, label, value, hint, tone, onClick, active }) => (
  <button type="button" onClick={onClick} aria-pressed={active} className={`lift flex items-center gap-3.5 rounded-2xl border p-4 text-left shadow-sm ${tone[0]} ${active ? 'ring-2 ring-indigo-400' : ''}`}>
    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-white ${tone[1]}`}><Icon size={22} /></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-slate-600">{label}</span><b className="block text-3xl leading-tight">{value}</b>
      {hint && <span className="block truncate text-[11px] text-slate-500">{hint}</span>}</span>
  </button>
)

export default function Projects() {
  const dispatch = useDispatch(); const nav = useNavigate(); const [sp, setSp] = useSearchParams()
  const projects = useSelector((s) => s.projects); const tasks = useSelector((s) => s.tasks); const me = useMe()
  const [tab, setTab] = useState('All'); const [q, setQ] = useState(''); const [sort, setSort] = useState('latest')
  const [modal, setModal] = useState(null); const [members, setMembers] = useState(null)
  useEffect(() => { if (sp.get('new')) { setModal({}); setSp({}, { replace: true }) } }, [sp, setSp]) // the header's "New Project" button lands here

  const count = (t) => projects.filter((p) => inTab(p, t)).length
  const monthStart = dayKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const newThisMonth = projects.filter((p) => p.created && dayKey(new Date(p.created)) >= monthStart).length
  const list = projects.filter((p) => inTab(p, tab) && `${p.name} ${p.desc}`.toLowerCase().includes(q.trim().toLowerCase())).sort(sorters[sort])
  const filtered = tab !== 'All' || q.trim()

  const remove = async (p) => (await ask(`"${p.name}" with all of its tasks, automations and team chat will be permanently deleted.`, { title: 'Delete project?', confirmLabel: 'Delete project' })) && dispatch(removeProject(p.id))
  const leave = async (p) => (await ask(`You will lose access to "${p.name}" and its chat.`, { title: 'Leave this project?', confirmLabel: 'Leave project' })) && dispatch(leaveProject({ id: p.id, me: me.id }))
  const menuFor = (p) => [
    ['View Project', Eye, () => nav(`/projects/${p.id}`)],
    ...(canManage(p, me) ? [
      ['Edit Project', Pencil, () => setModal(p)],
      ['Manage Members', Users, () => setMembers(p)],
      p.status === 'Archived' ? ['Restore', ArchiveRestore, () => dispatch(updateProject({ ...p, status: 'In Progress' }))] : ['Archive', Archive, () => dispatch(updateProject({ ...p, status: 'Archived' }))],
      ['Delete Project', Trash2, () => remove(p), true],
    ] : []),
    ...(p.members.some((m) => m.id === me.id) ? [['Leave Project', LogOut, () => leave(p), true]] : []),
  ]

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-100 text-indigo-600"><FolderKanban size={24} /></span>
          <div><h1 className="text-2xl font-bold">My Projects</h1><p className="text-sm text-slate-500">Manage and track all your projects in one place</p></div>
        </div>
        <button className={btn} onClick={() => setModal({})}><Plus size={16} /> New Project</button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={FolderKanban} label="Total Projects" value={projects.length} hint={`+${newThisMonth} this month`} tone={['border-indigo-100 bg-indigo-50/70', 'bg-indigo-500']} onClick={() => setTab('All')} active={tab === 'All' && !q} />
        <Stat icon={CheckCircle2} label="Active Projects" value={count('Active')} hint={projects.length ? `${Math.round((100 * count('Active')) / projects.length)}% of all projects` : 'None yet'} tone={['border-emerald-100 bg-emerald-50/70', 'bg-emerald-500']} onClick={() => setTab('Active')} active={tab === 'Active'} />
        <Stat icon={Clock} label="Completed Projects" value={count('Completed')} hint={projects.length ? `${Math.round((100 * count('Completed')) / projects.length)}% finished` : 'None yet'} tone={['border-amber-100 bg-amber-50/70', 'bg-amber-500']} onClick={() => setTab('Completed')} active={tab === 'Completed'} />
        <Stat icon={AlertTriangle} label="Overdue Projects" value={count('Overdue')} hint={count('Overdue') ? 'Past their deadline' : 'Everything is on time'} tone={['border-rose-100 bg-rose-50/70', 'bg-rose-500']} onClick={() => setTab(tab === 'Overdue' ? 'All' : 'Overdue')} active={tab === 'Overdue'} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${tab === t ? 'border-indigo-600 bg-indigo-600 text-white shadow-md shadow-indigo-500/25' : 'border-slate-200 bg-white/80 text-slate-600 hover:border-slate-300'}`}>{t} ({count(t)})</button>))}
          {tab === 'Overdue' && <button onClick={() => setTab('All')} className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-600">Overdue only ({count('Overdue')}) <X size={13} /></button>}
        </div>
        <div className="ml-auto flex w-full gap-2 sm:w-auto">
          <label className="relative flex-1 sm:w-60"><span className="sr-only">Search projects</span><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${inputCls} !pl-9`} placeholder="Search projects…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <select aria-label="Sort projects" className={`${inputCls} !w-auto`} value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.entries(SORTS).map(([k, l]) => <option key={k} value={k}>Sort: {l}</option>)}</select>
        </div>
      </div>

      {list.length === 0 && (
        <EmptyState icon={FolderPlus} title={filtered ? 'No projects match' : 'No projects yet'} text={filtered ? 'Try another filter or search, or create a new project.' : 'Create a project to start planning and assigning tasks.'}>
          <button className={btn} onClick={() => setModal({})}><Plus size={15} /> New Project</button>
        </EmptyState>)}

      <div key={`${tab}-${sort}`} className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => {
          const pr = progressOf(tasks, p.id); const over = isOverdue(p); const team = everyone(p)
          return (
            <article key={p.id} tabIndex={0} role="link" aria-label={`Open ${p.name}`} onClick={() => nav(`/projects/${p.id}`)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && nav(`/projects/${p.id}`)}
              className="lift group flex cursor-pointer flex-col rounded-2xl border border-slate-100 bg-white/95 p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <ProjectIcon p={p} />
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><p className="line-clamp-2 text-sm text-slate-500">{p.desc || 'No description'}</p></div>
                <div className="flex shrink-0 items-center gap-1"><StatusPill status={p.status} /><CardMenu items={menuFor(p)} /></div>
              </div>
              <div className="mt-4 flex items-center gap-2"><Bar value={pr} className={pr === 100 ? 'from-emerald-400 to-emerald-500' : 'from-indigo-500 to-violet-500'} /><span className="w-9 text-right text-xs font-semibold">{pr}%</span></div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
                <span className={`flex items-center gap-1.5 ${over ? 'font-medium text-red-500' : ''}`}><Calendar size={13} />{p.due ? `${fmt(p.due)}, ${p.due.slice(0, 4)}` : 'No deadline'}{over && ' · overdue'}</span>
                <span className="flex items-center gap-1.5"><AvatarStack list={team} max={3} size={22} />{team.length} {team.length === 1 ? 'member' : 'members'}</span>
                <button type="button" onClick={(e) => { e.stopPropagation(); nav(`/projects/${p.id}`) }} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-100">View <ArrowRight size={14} /></button>
              </div>
            </article>)
        })}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Overview tasks={tasks} />
        <Recent refresh={projects.length} />
      </div>

      {modal && <ProjectModal project={modal} onClose={() => setModal(null)} />}
      {members && <MembersModal project={members} onClose={() => setMembers(null)} />}
    </>
  )
}
