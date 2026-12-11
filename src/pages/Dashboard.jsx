import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { Folder, CircleCheck, Clock, Hourglass, Trophy, Plus, ArrowRight, CalendarClock, Rocket, FolderPlus } from 'lucide-react'
import { useMe } from '../store'
import { Board } from './Tasks'
import { MyProgress } from './Performance'
import { ChatBox } from './Chat'
import { fmt, grad, progressOf, statusTone, today, weekly } from '../ui'

const panel = 'bg-white rounded-2xl p-4 md:p-5 border border-slate-100 shadow-sm'
const prioDot = { High: 'bg-red-500', Medium: 'bg-amber-400', Low: 'bg-emerald-500' }

const Stat = ({ to, icon: Icon, label, value, hint, tone, hintTone = 'text-slate-400' }) => (
  <Link to={to} className="group flex flex-col items-start gap-2.5 rounded-2xl border border-slate-100 bg-white/95 p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center sm:gap-3.5 sm:p-4">
    <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-lg sm:h-12 sm:w-12 ${tone}`}><Icon size={21} /></div>
    <div className="min-w-0 max-w-full"><p className="truncate text-xs text-slate-500">{label}</p><p className="text-2xl font-bold leading-tight">{value}</p><p className={`truncate text-[11px] ${hintTone}`}>{hint}</p></div>
  </Link>
)

const Head = ({ title, to, sub }) => (
  <div className="mb-3 flex items-center justify-between">
    <div><h2 className="font-semibold">{title}</h2>{sub && <p className="text-xs text-slate-400">{sub}</p>}</div>
    {to && <Link to={to} className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700">View all <ArrowRight size={13} /></Link>}
  </div>
)

export default function Dashboard() {
  const me = useMe(); const tasks = useSelector((s) => s.tasks); const projects = useSelector((s) => s.projects)
  const done = tasks.filter((t) => t.col === 'Done').length
  const overdue = tasks.filter((t) => t.col !== 'Done' && t.due && t.due < today()).length
  const pct = tasks.length ? Math.round((100 * done) / tasks.length) : 0
  const wk = weekly(tasks); const thisMonth = wk.reduce((a, b) => a + b.v, 0)
  const mine = tasks.filter((t) => t.assignee === me.id && t.col !== 'Done')
  const dueToday = mine.filter((t) => t.due === today()).length
  const soon = mine.filter((t) => t.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4)
  const h = new Date().getHours(); const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  const first = me.name.split(' ')[0]

  return (
    <div className="flex flex-col gap-4">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-5 text-white shadow-lg shadow-indigo-500/20 md:p-6">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full border-2 border-white/25" />
        <div className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full border border-white/15" />
        <div className="pointer-events-none absolute -bottom-10 -left-8 h-28 w-28 rounded-full border-2 border-white/20" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-fuchsia-300/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white/70">{date}</p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl md:text-3xl">{hello}, {first}! 👋</h1>
            <p className="mt-1.5 text-sm text-white/85">
              {mine.length ? `You have ${mine.length} open task${mine.length > 1 ? 's' : ''}${dueToday ? `, ${dueToday} due today` : ''}.` : "You're all caught up. Let's make great things happen together."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/tasks" className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3.5 py-2 text-sm font-medium ring-1 ring-white/30 backdrop-blur transition hover:bg-white/30">Open my board <ArrowRight size={14} /></Link>
              <Link to="/projects?new=1" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold text-indigo-600 shadow transition hover:bg-indigo-50"><Plus size={15} /> New project</Link>
            </div>
          </div>
          <div className="flex w-full items-center gap-4 rounded-2xl bg-white/15 px-5 py-4 ring-1 ring-white/25 backdrop-blur sm:w-auto">
            <svg width="68" height="68" viewBox="0 0 64 64" className="-rotate-90"><circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="7" /><circle cx="32" cy="32" r="26" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeDasharray="163.4" strokeDashoffset={163.4 * (1 - pct / 100)} style={{ transition: 'stroke-dashoffset .8s ease' }} /></svg>
            <div><p className="text-2xl font-bold leading-none">{pct}%</p><p className="mt-1 text-xs text-white/75">tasks completed</p></div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat to="/projects" icon={Folder} label="Total Projects" value={projects.length} hint="Your workspaces" tone="from-blue-500 to-blue-600 shadow-blue-500/30" />
            <Stat to="/tasks?all=1" icon={CircleCheck} label="Completed Tasks" value={done} hint={`${pct}% of all tasks`} tone="from-emerald-500 to-teal-500 shadow-emerald-500/30" />
            <Stat to="/tasks?all=1" icon={Clock} label="Pending Tasks" value={tasks.length - done} hint="Still in the pipeline" tone="from-orange-400 to-orange-500 shadow-orange-500/30" />
            <Stat to="/tasks?all=1" icon={Hourglass} label="Overdue Tasks" value={overdue} hint={overdue ? 'Needs attention' : 'All on time'} hintTone={overdue ? 'text-red-500 font-medium' : 'text-emerald-500'} tone="from-purple-500 to-fuchsia-500 shadow-purple-500/30" />
          </div>

          <section className={panel}>
            <Head title="My Projects" to="/projects" />
            {projects.length === 0 && (
              <div className="rounded-xl border-2 border-dashed border-slate-200 px-4 py-8 text-center">
                <div className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-xl bg-indigo-50 text-indigo-500"><FolderPlus size={22} /></div>
                <p className="text-sm font-medium text-slate-700">No projects yet</p>
                <p className="mb-3 text-xs text-slate-400">Create your first project to start planning tasks.</p>
                <Link to="/projects?new=1" className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-700"><Plus size={15} /> Create project</Link>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {projects.slice(0, 4).map((p) => { const v = progressOf(tasks, p.id); return (
                <Link to="/projects" key={p.id} className="group overflow-hidden rounded-xl border border-slate-100 bg-white transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className={`relative h-16 bg-gradient-to-br ${grad(p.id)}`}><span className="absolute bottom-1 right-3 text-4xl font-black text-white/25">{p.name[0]?.toUpperCase()}</span></div>
                  <div className="p-3"><p className="truncate text-sm font-semibold">{p.name}</p><p className={`mb-2 text-xs ${statusTone[p.status]}`}>● {p.status}</p>
                    <div className="flex items-center gap-2"><div className="h-1.5 flex-1 rounded bg-slate-100"><div className="h-full rounded bg-gradient-to-r from-indigo-500 to-violet-500 transition-all" style={{ width: `${v}%` }} /></div><span className="text-xs font-medium">{v}%</span></div></div>
                </Link>) })}
            </div>
          </section>

          <section className={panel}>
            <Head title="Task Board (Kanban)" sub="Drag cards between columns to update status" to="/tasks" />
            <Board />
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <MyProgress me={me} />

          <section className={panel}>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">Team Chat <i className="h-2 w-2 rounded-full bg-emerald-500" /></h2>
            <ChatBox channel="general" height="h-52" />
          </section>

          <section className={panel}>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><CalendarClock size={16} className="text-indigo-500" /> Due soon</h2>
            {soon.length === 0 && <p className="py-3 text-center text-xs text-slate-400">Nothing due. Enjoy the calm 🎉</p>}
            <ul className="flex flex-col gap-1">
              {soon.map((t) => { const late = t.due < today(); return (
                <li key={t.id}><Link to={`/tasks?q=${encodeURIComponent(t.title)}`} className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm transition hover:bg-slate-50">
                  <i className={`h-2 w-2 shrink-0 rounded-full ${prioDot[t.priority]}`} /><span className="flex-1 truncate">{t.title}</span>
                  <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${late ? 'bg-red-50 text-red-500' : t.due === today() ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'}`}>{late ? 'Overdue' : t.due === today() ? 'Today' : fmt(t.due)}</span>
                </Link></li>) })}
            </ul>
          </section>

          <section className={panel}>
            <h2 className="mb-2 text-sm font-semibold">Project Analytics</h2>
            <div className="h-36">
              <ResponsiveContainer>
                <AreaChart data={wk} margin={{ left: -18, right: 8, top: 8 }}>
                  <defs><linearGradient id="dash-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} /><stop offset="100%" stopColor="#6366f1" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f6" />
                  <XAxis dataKey="w" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} width={30} tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  <Area type="monotone" dataKey="v" name="Completed" stroke="#6366f1" strokeWidth={2.5} fill="url(#dash-g)" dot={{ r: 3, fill: '#fff', strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 p-3 text-xs text-white">
              {thisMonth ? <Trophy size={24} className="shrink-0 text-amber-300" /> : <Rocket size={24} className="shrink-0 text-amber-300" />}
              <div><p className="text-sm font-semibold">{thisMonth ? 'Great Work!' : "Let's get started"}</p><p className="text-white/85">{thisMonth ? `You completed ${thisMonth} task${thisMonth > 1 ? 's' : ''} this month!` : 'Finish your first task to see your progress here.'}</p></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
