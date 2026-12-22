import { useSelector } from 'react-redux'
import { BarChart, Bar, AreaChart, Area, Cell, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { Users, FolderKanban, ListChecks, CircleCheck, Hourglass, ShieldCheck } from 'lucide-react'
import { useMe } from '../store'
import { Skeleton, Num } from '../ui'
import AiAssistant from './AiPanel'
import DevPlan from './DevPlan.jsx'
import { useApi, Ring, TeamPerformance, AutoAnalysis, RecentDone } from './Performance'

const box = 'rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5'
const tip = { contentStyle: { borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 } }
const axis = { tick: { fontSize: 11, fill: '#94a3b8' }, axisLine: false, tickLine: false }
const colTone = { 'To Do': '#94a3b8', 'In Progress': '#38bdf8', Review: '#60a5fa', Done: '#34d399' }

const Kpi = ({ icon: Icon, label, value, tone, alert }) => (
  <div className="lift flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
    <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-lg ${tone}`}>
      <Icon size={19} />
    </div>
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-2xl font-bold leading-tight ${alert ? 'text-red-500' : ''}`}>
        <Num value={value} />
      </p>
    </div>
  </div>
)

export default function AdminDashboard() {
  const me = useMe()
  const tasks = useSelector((s) => s.tasks)
  const team = useSelector((s) => s.team)
  const s = useApi('/analytics/summary', [tasks, team.length], 30000)
  if (!s)
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading dashboard">
        <Skeleton className="h-40 !rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[76px] !rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <Skeleton className="h-96 !rounded-2xl" />
          <Skeleton className="h-96 !rounded-2xl" />
        </div>
      </div>
    )
  const status = Object.entries(s.byStatus).map(([name, v]) => ({ name, v }))
  const top = s.performance.find((m) => m.done > 0)
  const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  return (
    <div className="stagger flex flex-col gap-4">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-5 text-white shadow-lg md:p-6">
        <div className="pointer-events-none absolute -right-10 -top-24 h-64 w-64 rounded-full bg-amber-500/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-medium text-amber-300">
              <ShieldCheck size={14} /> {date}
            </p>
            <h1 className="mt-1 text-2xl font-bold md:text-3xl">Welcome back, {me.name.split(' ')[0]}</h1>
            <p className="mt-1.5 max-w-md text-sm text-slate-300">
              {s.totalTasks ? (
                <>
                  Your team has completed <b className="text-white">{s.completed}</b> of <b className="text-white">{s.totalTasks}</b> tasks
                  {s.overdue ? (
                    <>
                      , and{' '}
                      <b className="text-red-300">
                        {s.overdue} {s.overdue === 1 ? 'is' : 'are'} overdue
                      </b>
                    </>
                  ) : (
                    ', and nothing is overdue'
                  )}
                  .
                  {top && (
                    <>
                      {' '}
                      {top.name} is leading with {top.done} done.
                    </>
                  )}
                </>
              ) : (
                'No tasks yet. Create a project and assign tasks to start tracking progress.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-4 rounded-2xl bg-white/10 px-5 py-4 ring-1 ring-white/15">
            <Ring value={s.completionRate} size={78} stroke={8} track="rgba(255,255,255,.18)" color="#fbbf24">
              <span className="text-lg font-bold">
                <Num value={s.completionRate} />%
              </span>
            </Ring>
            <div>
              <p className="text-sm font-semibold">Overall completion</p>
              <p className="text-xs text-slate-300">
                {s.completed} done · {s.pending} pending
              </p>
            </div>
          </div>
        </div>
      </section>
      <DevPlan />

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Users} label="Users" value={team.length} tone="from-blue-500 to-blue-600 shadow-blue-500/30" />
        <Kpi icon={FolderKanban} label="Projects" value={s.projects} tone="from-violet-500 to-purple-600 shadow-violet-500/30" />
        <Kpi icon={ListChecks} label="Tasks" value={s.totalTasks} tone="from-amber-400 to-orange-500 shadow-amber-500/30" />
        <Kpi icon={CircleCheck} label="Completed" value={s.completed} tone="from-emerald-500 to-teal-500 shadow-emerald-500/30" />
        <Kpi icon={Hourglass} label="Overdue" value={s.overdue} alert={s.overdue > 0} tone="from-rose-500 to-red-500 shadow-red-500/30" />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <TeamPerformance rows={s.performance} />
        <AiAssistant />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <AutoAnalysis items={s.insights} />
        <RecentDone items={s.recent} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={box}>
          <h2 className="text-sm font-semibold">Tasks by status</h2>
          <p className="mb-3 text-xs text-slate-400">Where every task sits right now</p>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={status} margin={{ left: 0, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f6" />
                <XAxis dataKey="name" {...axis} />
                <YAxis allowDecimals={false} width={28} {...axis} />
                <Tooltip {...tip} cursor={{ fill: 'rgba(148,163,184,.12)' }} />
                <Bar dataKey="v" name="Tasks" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  {status.map((d) => (
                    <Cell key={d.name} fill={colTone[d.name]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className={box}>
          <h2 className="text-sm font-semibold">Completed per week</h2>
          <p className="mb-3 text-xs text-slate-400">Last 4 weeks</p>
          <div className="h-56">
            <ResponsiveContainer>
              <AreaChart data={s.weekly} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="adm-g" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f6" />
                <XAxis dataKey="week" {...axis} />
                <YAxis allowDecimals={false} width={28} {...axis} />
                <Tooltip {...tip} />
                <Area
                  type="monotone"
                  dataKey="completed"
                  name="Completed"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  fill="url(#adm-g)"
                  dot={{ r: 3.5, fill: '#fff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  )
}
