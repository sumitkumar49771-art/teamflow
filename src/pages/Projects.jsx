import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Plus,
  Search,
  FolderOpen,
  FolderKanban,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Calendar,
  Users as UsersIcon,
  ArrowRight,
  MoreVertical,
  Eye,
  Pencil,
  Users,
  Archive,
  ArchiveRestore,
  Trash2,
  LogOut,
  FolderPlus,
  Zap,
  BarChart3,
  X,
  ChevronDown,
} from 'lucide-react'
import { removeProject, updateProject, leaveProject, useMe } from '../store'
import { api } from '../api'
import { useDark } from '../theme'
import { Avatar, ask, btn, progressOf, dayKey } from '../ui'
import {
  ProjectModal,
  MembersModal,
  ProjectIcon,
  StatusPill,
  Meter,
  Empty,
  panelCls,
  dkInput,
  colorOf,
  fmtLong,
  isActive,
  isOverdue,
  canManage,
  everyone,
  ago,
} from './projectParts'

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
function overviewSeries(tasks, mode) {
  const total = tasks.length
  const now = new Date()
  const todayKey = dayKey(now)
  const pct = (key) => (total ? Math.round((100 * tasks.filter((t) => t.col === 'Done' && (!t.doneAt || t.doneAt <= key)).length) / total) : 0)
  const point = (label, date) => ({ label, v: dayKey(date) > todayKey ? null : pct(dayKey(date)) }) // days still to come stay empty
  if (mode === 'week') {
    const mon = new Date(now)
    mon.setDate(now.getDate() - ((now.getDay() + 6) % 7))
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((l, i) => {
      const d = new Date(mon)
      d.setDate(mon.getDate() + i)
      return point(l, d)
    })
  }
  if (mode === 'month') {
    const y = now.getFullYear(),
      m = now.getMonth(),
      last = new Date(y, m + 1, 0).getDate()
    return [7, 14, 21, 28, ...(last > 28 ? [last] : [])].map((day, i) => point(`Week ${i + 1}`, new Date(y, m, day)))
  }
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i + 1, 0)
    return point(d.toLocaleDateString('en-IN', { month: 'short' }), d)
  })
}
const OVERVIEW = { week: 'This Week', month: 'This Month', months: 'Last 6 Months' }
const chartInk = (dark) => ({
  tick: { fontSize: 12, fill: dark ? '#9aa3d0' : '#64748b' },
  grid: dark ? 'rgba(255,255,255,.09)' : 'rgba(30,34,53,.10)',
  axis: dark ? 'rgba(255,255,255,.12)' : 'rgba(30,34,53,.18)',
  cursor: dark ? 'rgba(255,255,255,.2)' : 'rgba(79,70,229,.3)',
  ring: dark ? '#1a2160' : '#ffffff',
})

function Overview({ tasks }) {
  const [mode, setMode] = useState('month')
  const ink = chartInk(useDark())
  const tick = ink.tick
  const data = useMemo(() => overviewSeries(tasks, mode), [tasks, mode])
  return (
    <section className={`${panelCls} lg:col-span-3`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2.5 text-lg font-semibold text-pj-fg">
          <BarChart3 size={20} className="text-pj-acc" />
          Project Overview
        </h2>
        <label className="relative">
          <span className="sr-only">Period</span>
          <select
            className="appearance-none rounded-lg border border-pj-hair bg-pj-card py-1.5 pl-3 pr-8 text-sm text-pj-fg2 outline-none"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            {Object.entries(OVERVIEW).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-pj-mute" />
        </label>
      </div>
      {tasks.length === 0 ? (
        <p className="grid h-48 place-items-center text-sm text-pj-dim">Add tasks to your projects to see progress here.</p>
      ) : (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 14, left: -14, bottom: 0 }}>
              <defs>
                <linearGradient id="pj-g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7c5cff" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#7c5cff" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={ink.grid} />
              <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: ink.axis }} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={tick} tickLine={false} axisLine={false} />
              <Tooltip
                cursor={{ stroke: ink.cursor }}
                formatter={(v) => [`${v}%`, 'Completed']}
                contentStyle={{ background: '#2a2f8f', border: 'none', borderRadius: 10, color: '#fff', fontSize: 12 }}
                itemStyle={{ color: '#fff' }}
                labelStyle={{ color: '#c7d2fe' }}
              />
              <Area
                type="monotone"
                dataKey="v"
                stroke="#8b6cff"
                strokeWidth={2.5}
                fill="url(#pj-g)"
                dot={{ r: 4, fill: '#60a5fa', stroke: ink.ring, strokeWidth: 2 }}
                activeDot={{ r: 6 }}
                connectNulls={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

// ---- Recent Activity: who created / updated a project (from the audit trail) ----
const VERB = {
  'Created Project': ['created', '#10b981'],
  'Updated Project': ['updated', '#38bdf8'],
  'Deleted Project': ['deleted', '#f43f5e'],
  'Left Project': ['left', '#60a5fa'],
}
function Recent({ refresh }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      api
        .get('/audit', { params: { days: 30, limit: 50 } })
        .then((r) => {
          if (live) setRows(r.data.rows.filter((x) => x.module === 'Projects' && VERB[x.action]).slice(0, 5))
        })
        .catch(() => {
          if (live) setRows([])
        })
    }, 500) // the audit row of a change that has just happened is written a moment later
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [refresh])
  return (
    <section className={`${panelCls} lg:col-span-2`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2.5 text-lg font-semibold text-pj-fg">
          <Zap size={20} className="text-pj-acc" />
          Recent Activity
        </h2>
        <Link to="/audit" className="flex items-center gap-1 text-sm font-medium text-pj-link hover:text-pj-fg">
          View All <ArrowRight size={14} />
        </Link>
      </div>
      {rows === null && <p className="py-6 text-center text-sm text-pj-dim">Loading…</p>}
      {rows?.length === 0 && <p className="py-6 text-center text-sm text-pj-dim">No project activity yet.</p>}
      <ul className="relative flex flex-col gap-4 pl-6 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-indigo-400/30 before:content-['']">
        {rows?.map((r) => {
          const [verb, dot] = VERB[r.action]
          return (
            <li key={r.id} className="relative flex items-center gap-2.5 text-sm">
              <span className="absolute -left-6 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full ring-2 ring-pj-card" style={{ background: dot }} />
              <Avatar name={r.user} size={30} />
              <span className="min-w-0 flex-1 text-pj-fg2">
                <b className="font-semibold text-pj-fg">{r.user}</b> {verb} project “{r.project?.name || r.details || 'Untitled'}”
              </span>
              <span className="shrink-0 text-xs text-pj-dim">{ago(r.at)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// ---- the ⋮ menu on a card ----
function CardMenu({ items }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => {
      if (!box.current?.contains(e.target)) setOpen(false)
    }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div ref={box} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label="Project actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid h-7 w-7 place-items-center rounded-lg text-pj-dim hover:bg-pj-soft2 hover:text-pj-fg"
      >
        <MoreVertical size={16} />
      </button>
      {open && (
        <div
          role="menu"
          className="menu-pop absolute right-0 top-8 z-30 w-48 overflow-hidden rounded-xl border border-pj-hair bg-pj-card py-1 text-sm shadow-2xl shadow-slate-400/40 dark:shadow-black/50"
        >
          {items.map(([label, Icon, fn, danger]) => (
            <button
              key={label}
              role="menuitem"
              onClick={() => {
                setOpen(false)
                fn()
              }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-pj-soft2 ${danger ? 'text-red-600 dark:text-red-400' : 'text-pj-fg2'}`}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const Stat = ({ icon: Icon, label, value, hint, look, onClick, active }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    style={{ background: look.bg, borderColor: look.border }}
    className={`lift flex items-center gap-4 rounded-2xl border p-4 text-left ${active ? 'ring-2 ring-indigo-400/70' : ''}`}
  >
    <span
      className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-pj-fg"
      style={{ background: look.icon, boxShadow: `0 6px 20px -6px ${look.icon}` }}
    >
      <Icon size={22} />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-medium text-pj-fg2">{label}</span>
      <span className="flex items-end justify-between gap-2">
        <b className="text-3xl font-bold leading-tight text-pj-fg">{value}</b>
        <span className="truncate pb-1.5 text-[11px] font-medium" style={{ color: look.hint }}>
          {hint}
        </span>
      </span>
    </span>
  </button>
)
const LOOK = {
  total: { bg: 'var(--st-total-bg)', border: 'var(--st-total-bd)', icon: '#2f6bff', hint: 'var(--st-total-hint)' },
  active: { bg: 'var(--st-active-bg)', border: 'var(--st-active-bd)', icon: '#10b981', hint: 'var(--st-active-hint)' },
  done: { bg: 'var(--st-done-bg)', border: 'var(--st-done-bd)', icon: '#f59e0b', hint: 'var(--st-done-hint)' },
  late: { bg: 'var(--st-late-bg)', border: 'var(--st-late-bd)', icon: '#f43f5e', hint: 'var(--st-late-hint)' },
}

export default function Projects() {
  const dispatch = useDispatch()
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const projects = useSelector((s) => s.projects)
  const tasks = useSelector((s) => s.tasks)
  const me = useMe()
  const [tab, setTab] = useState('All')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('latest')
  const [modal, setModal] = useState(null)
  const [members, setMembers] = useState(null)
  useEffect(() => {
    if (sp.get('new')) {
      setModal({})
      setSp({}, { replace: true })
    }
  }, [sp, setSp]) // links to /projects?new=1 land here

  const count = (t) => projects.filter((p) => inTab(p, t)).length
  const monthStart = dayKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const newThisMonth = projects.filter((p) => p.created && dayKey(new Date(p.created)) >= monthStart).length
  const share = (n) => (projects.length ? `${Math.round((100 * n) / projects.length)}% of all` : '—')
  const list = projects.filter((p) => inTab(p, tab) && `${p.name} ${p.desc}`.toLowerCase().includes(q.trim().toLowerCase())).sort(sorters[sort])
  const filtered = tab !== 'All' || q.trim()

  const remove = async (p) =>
    (await ask(`"${p.name}" with all of its tasks, automations and team chat will be permanently deleted.`, {
      title: 'Delete project?',
      confirmLabel: 'Delete project',
    })) && dispatch(removeProject(p.id))
  const leave = async (p) =>
    (await ask(`You will lose access to "${p.name}" and its chat.`, { title: 'Leave this project?', confirmLabel: 'Leave project' })) &&
    dispatch(leaveProject({ id: p.id, me: me.id }))
  const menuFor = (p) => [
    ['View Project', Eye, () => nav(`/projects/${p.id}`)],
    ...(canManage(p, me)
      ? [
          ['Edit Project', Pencil, () => setModal(p)],
          ['Manage Members', Users, () => setMembers(p)],
          p.status === 'Archived'
            ? ['Restore', ArchiveRestore, () => dispatch(updateProject({ ...p, status: 'In Progress' }))]
            : ['Archive', Archive, () => dispatch(updateProject({ ...p, status: 'Archived' }))],
          ['Delete Project', Trash2, () => remove(p), true],
        ]
      : []),
    ...(p.members.some((m) => m.id === me.id) ? [['Leave Project', LogOut, () => leave(p), true]] : []),
  ]

  return (
    <div className="pj-page">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <FolderOpen size={54} strokeWidth={1.6} className="text-violet-500 drop-shadow-[0_6px_14px_rgba(124,92,255,.55)]" fill="rgba(124,92,255,.35)" />
          <div>
            <h1 className="text-3xl font-bold text-pj-fg">My Projects</h1>
            <p className="text-sm text-pj-mute">Manage and track all your projects in one place</p>
          </div>
        </div>
        <button className={`${btn} !bg-[#4338ff] !px-5 !py-3 !text-base hover:!bg-[#5348ff]`} onClick={() => setModal({})}>
          <Plus size={18} /> New Project
        </button>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={FolderKanban}
          label="Total Projects"
          value={projects.length}
          hint={`↑ +${newThisMonth} this month`}
          look={LOOK.total}
          onClick={() => setTab('All')}
          active={tab === 'All' && !q}
        />
        <Stat
          icon={CheckCircle2}
          label="Active Projects"
          value={count('Active')}
          hint={share(count('Active'))}
          look={LOOK.active}
          onClick={() => setTab('Active')}
          active={tab === 'Active'}
        />
        <Stat
          icon={Clock}
          label="Completed Projects"
          value={count('Completed')}
          hint={share(count('Completed'))}
          look={LOOK.done}
          onClick={() => setTab('Completed')}
          active={tab === 'Completed'}
        />
        <Stat
          icon={AlertTriangle}
          label="Overdue Projects"
          value={count('Overdue')}
          hint={count('Overdue') ? 'Needs attention' : 'All on time'}
          look={LOOK.late}
          onClick={() => setTab(tab === 'Overdue' ? 'All' : 'Overdue')}
          active={tab === 'Overdue'}
        />
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-full border px-4 py-2 text-sm font-medium ${tab === t ? 'border-indigo-500 bg-indigo-600 text-white shadow-lg shadow-indigo-600/40' : 'border-pj-line bg-pj-btn text-pj-fg2 hover:bg-pj-btnh'}`}
            >
              {t === 'All' ? 'All Projects' : t} ({count(t)})
            </button>
          ))}
          {tab === 'Overdue' && (
            <button
              onClick={() => setTab('All')}
              className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-4 py-2 text-sm font-medium text-rose-600 dark:text-rose-300"
            >
              Overdue only ({count('Overdue')}) <X size={13} />
            </button>
          )}
        </div>
        <div className="ml-auto flex w-full gap-2 sm:w-auto">
          <label className="relative flex-1 sm:w-72">
            <span className="sr-only">Search projects</span>
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-pj-dim" />
            <input className={`${dkInput} !rounded-xl !py-2.5 !pl-10`} placeholder="Search projects..." value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className="relative">
            <span className="sr-only">Sort projects</span>
            <select className={`${dkInput} !w-auto appearance-none !py-2.5 !pr-9`} value={sort} onChange={(e) => setSort(e.target.value)}>
              {Object.entries(SORTS).map(([k, l]) => (
                <option key={k} value={k}>
                  Sort: {l}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-pj-mute" />
          </label>
        </div>
      </div>

      {list.length === 0 && (
        <Empty
          icon={FolderPlus}
          title={filtered ? 'No projects match' : 'No projects yet'}
          text={filtered ? 'Try another filter or search, or create a new project.' : 'Create a project to start planning and assigning tasks.'}
        >
          <button className={btn} onClick={() => setModal({})}>
            <Plus size={15} /> New Project
          </button>
        </Empty>
      )}

      <div key={`${tab}-${sort}`} className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((p) => {
          const pr = progressOf(tasks, p.id)
          const over = isOverdue(p)
          const [c1, c2] = colorOf(p.id)
          const n = everyone(p).length
          return (
            <article
              key={p.id}
              tabIndex={0}
              role="link"
              aria-label={`Open ${p.name}`}
              onClick={() => nav(`/projects/${p.id}`)}
              onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && nav(`/projects/${p.id}`)}
              className="pj-card-bg lift group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-pj-line p-4 pb-5 shadow-lg shadow-slate-400/25 dark:shadow-black/30"
            >
              <div className="flex items-start gap-3">
                <ProjectIcon p={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-semibold text-pj-fg">{p.name}</p>
                  <p className="line-clamp-2 text-sm text-pj-mute">{p.desc || 'No description'}</p>
                </div>
                <div className="flex shrink-0 items-start gap-0.5">
                  <StatusPill status={p.status} grouped />
                  <CardMenu items={menuFor(p)} />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <Meter value={pr} color={pr === 100 ? 'linear-gradient(90deg,#10b981,#34d399)' : `linear-gradient(90deg,${c1},${c2})`} />
                <span className="w-10 text-right text-sm font-semibold text-pj-fg">{pr}%</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-pj-mute">
                <span className={`flex items-center gap-2 ${over ? 'font-medium text-rose-600 dark:text-rose-400' : ''}`}>
                  <Calendar size={15} />
                  {p.due ? fmtLong(p.due) : 'No deadline'}
                </span>
                <span className="flex items-center gap-2">
                  <UsersIcon size={15} />
                  {n} {n === 1 ? 'member' : 'members'}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    nav(`/projects/${p.id}`)
                  }}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-pj-hair bg-pj-btn px-4 py-1.5 text-sm font-medium text-pj-fg hover:bg-pj-btnh"
                >
                  View <ArrowRight size={14} />
                </button>
              </div>
              <span
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
                style={{ background: `linear-gradient(90deg, ${c1} 0 ${Math.max(pr, 45)}%, ${c1}55 ${Math.max(pr, 45)}%)` }}
              />
            </article>
          )
        })}
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-5">
        <Overview tasks={tasks} />
        <Recent refresh={projects.length} />
      </div>

      {modal && <ProjectModal project={modal} onClose={() => setModal(null)} />}
      {members && <MembersModal project={members} onClose={() => setMembers(null)} />}
    </div>
  )
}
