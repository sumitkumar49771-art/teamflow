import { useSelector } from 'react-redux'
import { ListChecks, CircleCheck, Percent, Hourglass, FolderOpen } from 'lucide-react'
import { BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { COLS, useMe } from '../store'
import { weekly, progressOf, today } from '../ui'
import { TeamPerformancePanel } from './Performance'

const pc = { High: '#ef4444', Medium: '#f59e0b', Low: '#10b981' }
const colTone = { 'To Do': '#94a3b8', 'In Progress': '#38bdf8', Review: '#60a5fa', Done: '#34d399' }
const tip = { contentStyle: { borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 } }
const axis = { tick: { fontSize: 11, fill: '#94a3b8' }, axisLine: false, tickLine: false }
const box = 'rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5'

const Kpi = ({ icon: Icon, label, value, tone }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
    <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-lg ${tone}`}>
      <Icon size={19} />
    </div>
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-bold leading-tight">{value}</p>
    </div>
  </div>
)
const Title = ({ children, sub }) => (
  <div className="mb-3">
    <h2 className="text-sm font-semibold">{children}</h2>
    {sub && <p className="text-xs text-slate-400">{sub}</p>}
  </div>
)

export function Analytics() {
  const me = useMe()
  const admin = me?.access === 'admin'
  const accent = admin ? '#f59e0b' : '#6366f1'
  const tasks = useSelector((s) => s.tasks)
  const projects = useSelector((s) => s.projects)
  const byCol = COLS.map((c) => ({ name: c, v: tasks.filter((t) => t.col === c).length }))
  const byPrio = Object.keys(pc).map((p) => ({ name: p, v: tasks.filter((t) => t.priority === p).length }))
  const done = tasks.filter((t) => t.col === 'Done').length
  const overdue = tasks.filter((t) => t.col !== 'Done' && t.due && t.due < today()).length
  const pct = tasks.length ? Math.round((100 * done) / tasks.length) : 0
  const wk = weekly(tasks)
  const gid = admin ? 'an-g-admin' : 'an-g-user'
  return (
    <>
      <div className="mb-5">
        <h1 className="text-2xl font-bold">Analytics</h1>
        <p className="text-sm text-slate-500">{admin ? 'Workspace-wide progress and workload.' : 'How your tasks and projects are moving along.'}</p>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={ListChecks} label="Total tasks" value={tasks.length} tone="from-blue-500 to-blue-600 shadow-blue-500/30" />
        <Kpi icon={CircleCheck} label="Completed" value={done} tone="from-emerald-500 to-teal-500 shadow-emerald-500/30" />
        <Kpi
          icon={Percent}
          label="Completion rate"
          value={`${pct}%`}
          tone={admin ? 'from-amber-400 to-orange-500 shadow-amber-500/30' : 'from-indigo-500 to-violet-600 shadow-indigo-500/30'}
        />
        <Kpi icon={Hourglass} label="Overdue" value={overdue} tone="from-rose-500 to-red-500 shadow-red-500/30" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={box}>
          <Title sub="Where every task currently sits">Tasks by status</Title>
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={byCol} margin={{ left: -18, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f6" />
                <XAxis dataKey="name" {...axis} />
                <YAxis allowDecimals={false} width={30} {...axis} />
                <Tooltip {...tip} cursor={{ fill: 'rgba(148,163,184,.12)' }} />
                <Bar dataKey="v" name="Tasks" radius={[8, 8, 0, 0]} maxBarSize={56}>
                  {byCol.map((d) => (
                    <Cell key={d.name} fill={colTone[d.name]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={box}>
          <Title sub="Last 4 weeks">Tasks completed per week</Title>
          <div className="h-60">
            <ResponsiveContainer>
              <AreaChart data={wk} margin={{ left: -18, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accent} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={accent} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f6" />
                <XAxis dataKey="w" {...axis} />
                <YAxis allowDecimals={false} width={30} {...axis} />
                <Tooltip {...tip} />
                <Area
                  type="monotone"
                  dataKey="v"
                  name="Completed"
                  stroke={accent}
                  strokeWidth={2.5}
                  fill={`url(#${gid})`}
                  dot={{ r: 3.5, fill: '#fff', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={box}>
          <Title sub="How urgent your work is">Priority split</Title>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
            <div className="relative h-48 w-48 shrink-0">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={tasks.length ? byPrio : [{ name: 'None', v: 1 }]}
                    dataKey="v"
                    nameKey="name"
                    innerRadius={58}
                    outerRadius={84}
                    paddingAngle={tasks.length ? 3 : 0}
                    stroke="none"
                    cornerRadius={5}
                  >
                    {(tasks.length ? byPrio : [{ name: 'None' }]).map((d) => (
                      <Cell key={d.name} fill={pc[d.name] || '#e2e8f0'} />
                    ))}
                  </Pie>
                  {tasks.length > 0 && <Tooltip {...tip} />}
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                <div>
                  <p className="text-2xl font-bold leading-none">{tasks.length}</p>
                  <p className="mt-1 text-[11px] text-slate-400">tasks</p>
                </div>
              </div>
            </div>
            <ul className="flex w-full min-w-0 flex-1 flex-col gap-3 text-sm">
              {byPrio.map((d) => (
                <li key={d.name} className="flex items-center gap-2">
                  <i className="h-2.5 w-2.5 rounded-full" style={{ background: pc[d.name] }} />
                  <span className="flex-1 text-slate-600">{d.name}</span>
                  <b>{d.v}</b>
                  <span className="w-10 text-right text-xs text-slate-400">{tasks.length ? Math.round((100 * d.v) / tasks.length) : 0}%</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={box}>
          <Title sub="Share of tasks done in each project">Project progress</Title>
          {projects.length === 0 && (
            <div className="py-8 text-center">
              <div className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-400">
                <FolderOpen size={22} />
              </div>
              <p className="text-sm text-slate-500">No projects yet.</p>
            </div>
          )}
          <div className="flex max-h-60 flex-col gap-4 overflow-y-auto pr-1">
            {projects.map((p) => {
              const v = progressOf(tasks, p.id)
              const n = tasks.filter((t) => t.project === p.id)
              return (
                <div key={p.id}>
                  <div className="mb-1.5 flex items-baseline justify-between text-sm">
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="shrink-0 text-xs text-slate-400">
                      {n.filter((t) => t.col === 'Done').length}/{n.length} tasks · <b className="text-slate-700">{v}%</b>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div
                      className="bar h-full rounded-full"
                      style={{ width: `${v}%`, background: `linear-gradient(90deg, ${accent}, ${admin ? '#ea580c' : '#3b82f6'})` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      {admin && <TeamPerformancePanel />}
    </>
  )
}
