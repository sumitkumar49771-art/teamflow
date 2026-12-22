import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {
  Folder,
  CircleCheck,
  Clock,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  CalendarClock,
  Users,
  Zap,
  Plus,
  ListChecks,
  BarChart3,
  LayoutGrid,
  CalendarDays,
} from 'lucide-react'
import MyPlan from './MyPlan'
import { TaskModal } from './Tasks'
import { kind, ago } from './notifUi'
import { useMe } from '../store'
import { Avatar, Num, Bar, EmptyState, fmt, grad, progressOf, today, dayKey, weekly } from '../ui'

const panel = 'rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5'
const prioTone = { High: 'bg-red-50 text-red-500', Medium: 'bg-amber-50 text-amber-600', Low: 'bg-emerald-50 text-emerald-600' }
const dot = { High: 'text-red-500', Medium: 'text-amber-500', Low: 'text-emerald-500' }

const Head = ({ icon: Icon, title, to }) => (
  <div className="mb-3 flex items-center justify-between">
    <h2 className="flex items-center gap-2 font-semibold">
      <Icon size={17} className="text-indigo-600" />
      {title}
    </h2>
    {to && (
      <Link to={to} className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700">
        View all <ArrowRight size={13} />
      </Link>
    )}
  </div>
)

const Stat = ({ to, icon: Icon, label, value, tone, hint, hintTone }) => (
  <Link to={to} className="lift flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-white shadow-lg ${tone}`}>
      <Icon size={22} />
    </span>
    <div className="min-w-0">
      <p className="truncate text-sm text-slate-500">{label}</p>
      <p className="text-3xl font-bold leading-tight">
        <Num value={value} />
      </p>
    </div>
    <span className={`ml-auto shrink-0 text-xs font-semibold ${hintTone}`}>{hint}</span>
  </Link>
)

// risk score per project: overdue tasks, a close deadline with little done, or almost nothing done
function riskOf(p, tasks) {
  const list = tasks.filter((t) => t.project === p.id)
  const overdue = list.filter((t) => t.col !== 'Done' && t.due && t.due < today()).length
  const days = p.due ? Math.round((new Date(`${p.due}T00:00`) - new Date(`${today()}T00:00`)) / 864e5) : 99
  const pr = progressOf(tasks, p.id)
  return overdue * 2 + (days <= 3 && pr < 70 ? 2 : 0) + (list.length && pr < 30 ? 1 : 0)
}

// completed tasks per day / week / month, counted from the real completion dates
function series(tasks, mode) {
  if (mode === 'month') return weekly(tasks).map((w) => ({ l: w.w.replace('Week ', 'W'), v: w.v }))
  const n = mode === 'week' ? 7 : 3
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date()
    if (mode === 'week') {
      d.setDate(d.getDate() - i)
      const k = dayKey(d)
      out.push({ l: d.toLocaleDateString('en-IN', { weekday: 'short' }), v: tasks.filter((t) => t.doneAt === k).length })
    } else {
      d.setMonth(d.getMonth() - i)
      const k = dayKey(d).slice(0, 7)
      out.push({ l: d.toLocaleDateString('en-IN', { month: 'short' }), v: tasks.filter((t) => (t.doneAt || '').startsWith(k)).length })
    }
  }
  return out
}

export default function Dashboard() {
  const me = useMe()
  const nav = useNavigate()
  const tasks = useSelector((s) => s.tasks)
  const projects = useSelector((s) => s.projects)
  const notifs = useSelector((s) => s.notifications.items)
  const [mode, setMode] = useState('week')
  const [modal, setModal] = useState(false)
  const done = tasks.filter((t) => t.col === 'Done').length
  const pending = tasks.length - done
  const overdue = tasks.filter((t) => t.col !== 'Done' && t.due && t.due < today()).length
  const pct = tasks.length ? Math.round((100 * done) / tasks.length) : 0
  const h = new Date().getHours()
  const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
  const date = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

  const live = projects.filter((p) => p.status !== 'Completed')
  const scored = live.map((p) => ({ p, r: riskOf(p, tasks) }))
  const high = scored.filter((x) => x.r >= 3)
  const mid = scored.filter((x) => x.r >= 1 && x.r < 3)
  const n = scored.length || 1
  const hp = Math.round((100 * high.length) / n)
  const mp = Math.round((100 * mid.length) / n)
  const lp = scored.length ? 100 - hp - mp : 0
  const upcoming = tasks
    .filter((t) => t.col !== 'Done' && t.due)
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 4)
  const bars = series(tasks, mode)
  const max = Math.max(1, ...bars.map((b) => b.v))
  const cols = [
    ['Pending', tasks.filter((t) => t.col === 'To Do' || t.col === 'Review'), 'text-blue-500'],
    ['In Progress', tasks.filter((t) => t.col === 'In Progress'), 'text-indigo-500'],
    ['Completed', tasks.filter((t) => t.col === 'Done'), 'text-emerald-500'],
  ]
  const tom = (() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return dayKey(d)
  })()
  const pill = (t) =>
    t.due < today()
      ? ['Overdue', 'bg-red-50 text-red-500']
      : t.due === today()
        ? ['Today', 'bg-red-50 text-red-500']
        : t.due === tom
          ? ['Tomorrow', 'bg-indigo-50 text-indigo-600']
          : [fmt(t.due), 'bg-slate-100 text-slate-500']

  return (
    <div className="stagger flex flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="relative overflow-hidden rounded-2xl border border-slate-100 bg-gradient-to-r from-white via-white to-indigo-100/70 p-5 shadow-sm md:p-6">
          <h1 className="text-2xl font-bold md:text-3xl">
            {hello}, <span className="text-indigo-600">{me.name.split(' ')[0]}</span> 👋
          </h1>
          <p className="mt-1 text-sm text-slate-500">Here’s what’s happening with your projects today.</p>
          <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-600">
            <CalendarDays size={15} />
            {date}
          </p>
        </section>
        <section className={`${panel} flex items-center gap-4`}>
          <svg width="92" height="92" viewBox="0 0 64 64" className="-rotate-90 shrink-0">
            <circle cx="32" cy="32" r="26" fill="none" stroke="#e2e8f0" strokeWidth="7" />
            <circle
              cx="32"
              cy="32"
              r="26"
              fill="none"
              stroke="#10b981"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray="163.4"
              strokeDashoffset={163.4 * (1 - pct / 100)}
              style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.22,.8,.24,1)' }}
            />
          </svg>
          <div>
            <p className="font-semibold">Task Completion</p>
            <p className="text-sm text-slate-500">
              {done} of {tasks.length} tasks done
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              <Num value={pct} />%
            </p>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          to="/projects"
          icon={Folder}
          label="Total Projects"
          value={projects.length}
          tone="bg-indigo-500 shadow-indigo-500/30"
          hint={`${live.length} active`}
          hintTone="text-indigo-600"
        />
        <Stat
          to="/tasks?all=1"
          icon={CircleCheck}
          label="Completed Tasks"
          value={done}
          tone="bg-emerald-500 shadow-emerald-500/30"
          hint={`${pct}%`}
          hintTone="text-emerald-600"
        />
        <Stat
          to="/tasks?all=1"
          icon={Clock}
          label="Pending Tasks"
          value={pending}
          tone="bg-amber-500 shadow-amber-500/30"
          hint="In the pipeline"
          hintTone="text-slate-400"
        />
        <Stat
          to="/tasks?all=1"
          icon={AlertCircle}
          label="Overdue Tasks"
          value={overdue}
          tone="bg-red-500 shadow-red-500/30"
          hint={overdue ? 'Needs attention' : 'All on time'}
          hintTone={overdue ? 'text-red-500' : 'text-emerald-600'}
        />
      </div>

      <MyPlan meId={me.id} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className={panel}>
            <Head icon={LayoutGrid} title="My Projects" to="/projects" />
            {projects.length === 0 && (
              <EmptyState icon={Folder} title="No projects yet" text="Create your first project to start planning tasks.">
                <Link to="/projects?new=1" className="rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white">
                  Create project
                </Link>
              </EmptyState>
            )}
            <div className="divide-y divide-slate-100">
              {projects.slice(0, 4).map((p) => {
                const v = progressOf(tasks, p.id)
                const r = riskOf(p, tasks)
                const st =
                  p.status === 'Completed'
                    ? ['Completed', 'bg-slate-100 text-slate-500']
                    : r >= 3
                      ? ['At Risk', 'bg-red-50 text-red-500']
                      : ['On Track', 'bg-emerald-50 text-emerald-600']
                return (
                  <Link key={p.id} to="/projects" className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-xl font-black text-white/90 ${grad(p.id)}`}>
                      {p.name[0]?.toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="truncate text-xs text-slate-500">{p.desc || 'No description'}</p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <Bar value={v} />
                        <span className="text-xs font-semibold">{v}%</span>
                      </div>
                    </div>
                    <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${st[1]}`}>{st[0]}</span>
                      <span className="flex -space-x-1.5">
                        {[{ id: p.owner, name: p.ownerName || 'Owner' }, ...p.members].slice(0, 3).map((m) => (
                          <span key={m.id} className="rounded-full ring-2 ring-white">
                            <Avatar name={m.name} size={22} />
                          </span>
                        ))}
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          </section>

          <section className={panel}>
            <Head icon={ListChecks} title="Task Overview (Kanban)" to="/tasks" />
            <div className="grid gap-3 sm:grid-cols-3">
              {cols.map(([name, list, c]) => (
                <div key={name} className="rounded-xl bg-slate-50 p-3">
                  <p className="mb-2 text-sm font-semibold">
                    <span className={c}>●</span> {name} <span className="font-normal text-slate-400">{list.length}</span>
                  </p>
                  {list.length === 0 && <p className="py-2 text-xs text-slate-400">Nothing here</p>}
                  {list.slice(0, 3).map((t) => (
                    <Link key={t.id} to={`/tasks?q=${encodeURIComponent(t.title)}&all=1`} className="flex items-center gap-2 py-1.5 text-xs">
                      {t.col === 'Done' ? (
                        <CircleCheck size={14} className="shrink-0 text-emerald-500" />
                      ) : (
                        <span className="h-3 w-3 shrink-0 rounded-full border border-slate-300" />
                      )}
                      <span className="flex-1 truncate">{t.title}</span>
                      {t.col !== 'Done' && <span className={`rounded px-1.5 py-px text-[10px] font-medium ${prioTone[t.priority]}`}>{t.priority}</span>}
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          </section>

          <section className={panel}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold">
                <BarChart3 size={17} className="text-indigo-600" />
                Productivity Overview
              </h2>
              <div className="flex gap-1 rounded-full bg-slate-100 p-0.5 text-xs">
                {[
                  ['week', 'This Week'],
                  ['month', 'This Month'],
                  ['quarter', 'This Quarter'],
                ].map(([k, l]) => (
                  <button
                    key={k}
                    onClick={() => setMode(k)}
                    className={`rounded-full px-3 py-1 font-medium ${mode === k ? 'bg-indigo-600 text-white' : 'text-slate-500'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <p className="mb-1 text-xs text-slate-400">Tasks completed</p>
            <div className="flex h-44 items-end gap-3">
              {bars.map((b) => (
                <div key={b.l} className="flex h-full flex-1 flex-col items-center justify-end text-[11px]">
                  <span className="font-semibold">{b.v}</span>
                  <div
                    className="bar w-full max-w-[44px] rounded-t-lg bg-gradient-to-b from-indigo-500 to-indigo-700"
                    style={{ height: `${Math.max(4, (b.v / max) * 100)}%`, transformOrigin: 'bottom' }}
                  />
                  <span className="mt-1.5 text-slate-500">{b.l}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section className={panel}>
            <Head icon={ShieldAlert} title="AI Risk Overview" to="/predictor" />
            <div className="flex items-center gap-4">
              <div
                className="grid h-32 w-32 shrink-0 place-items-center rounded-full"
                style={{ background: scored.length ? `conic-gradient(#ef4444 0 ${hp}%, #f59e0b ${hp}% ${hp + mp}%, #10b981 ${hp + mp}% 100%)` : '#e2e8f0' }}
              >
                <div className="grid h-[88px] w-[88px] place-items-center rounded-full bg-white text-center">
                  <span>
                    <b className="block text-2xl leading-none">{hp}%</b>
                    <span className="text-[11px] text-slate-500">High Risk</span>
                  </span>
                </div>
              </div>
              <ul className="flex-1 space-y-2 text-sm">
                {[
                  ['High Risk', hp, 'bg-red-500'],
                  ['Medium Risk', mp, 'bg-amber-500'],
                  ['Low Risk', lp, 'bg-emerald-500'],
                ].map(([l, v, c]) => (
                  <li key={l} className="flex items-center gap-2">
                    <i className={`h-2.5 w-2.5 rounded-full ${c}`} />
                    <span className="flex-1">{l}</span>
                    <b>{v}%</b>
                  </li>
                ))}
              </ul>
            </div>
            {high.length > 0 ? (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
                ⚠ {high.map((x) => x.p.name).join(', ')} {high.length > 1 ? 'need' : 'needs'} attention: overdue tasks or a tight deadline.
              </p>
            ) : (
              <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">No high-risk projects. Great work!</p>
            )}
          </section>

          <section className={panel}>
            <Head icon={CalendarClock} title="Upcoming Deadlines" to="/tasks" />
            {upcoming.length === 0 && <p className="py-3 text-center text-xs text-slate-400">Nothing due. Enjoy the calm 🎉</p>}
            <ul className="flex flex-col gap-1">
              {upcoming.map((t) => {
                const [l, c] = pill(t)
                return (
                  <li key={t.id}>
                    <Link
                      to={`/tasks?q=${encodeURIComponent(t.title)}&all=1`}
                      className="flex items-center gap-2.5 rounded-lg px-1.5 py-2 text-sm hover:bg-slate-50"
                    >
                      <span className={dot[t.priority]}>●</span>
                      <span className="flex-1 truncate">{t.title}</span>
                      <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ${c}`}>{l}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className={panel}>
            <Head icon={Users} title="Team Activity" to="/notifications" />
            {notifs.length === 0 && <p className="py-3 text-center text-xs text-slate-400">Team updates will show up here.</p>}
            <ul className="flex flex-col gap-1">
              {notifs.slice(0, 4).map((nt) => {
                const k = kind(nt)
                const Icon = k.icon
                return (
                  <li key={nt.id} className="flex items-center gap-2.5 py-1.5 text-sm">
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${k.tone}`}>
                      <Icon size={14} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-slate-700">{nt.text}</span>
                    <span className="shrink-0 text-[11px] text-slate-400">{ago(nt.time)}</span>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className={panel}>
            <Head icon={Zap} title="Quick Actions" />
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs font-semibold text-white">
              <button
                onClick={() => nav('/projects?new=1')}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-indigo-600 px-1 py-4 shadow-md shadow-indigo-500/30 hover:bg-indigo-700"
              >
                <Folder size={20} />
                Create Project
              </button>
              <button
                onClick={() => setModal(true)}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-blue-500 px-1 py-4 shadow-md shadow-blue-500/30 hover:bg-blue-600"
              >
                <Plus size={20} />
                Add Task
              </button>
              <button
                onClick={() => nav('/workflows')}
                className="flex flex-col items-center gap-1.5 rounded-xl bg-emerald-500 px-1 py-4 shadow-md shadow-emerald-500/30 hover:bg-emerald-600"
              >
                <Zap size={20} />
                Build Automation
              </button>
            </div>
          </section>
        </div>
      </div>
      {modal && <TaskModal task={{}} onClose={() => setModal(false)} />}
    </div>
  )
}
