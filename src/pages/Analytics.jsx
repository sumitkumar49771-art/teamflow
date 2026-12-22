import { useEffect, useRef, useState } from 'react'
import {
  BarChart3,
  FolderOpen,
  CircleCheck,
  Clock3,
  TriangleAlert,
  ChevronDown,
  Download,
  FileText,
  FileSpreadsheet,
  TrendingUp,
  Users,
  Sparkles,
  Zap,
  Lightbulb,
  ArrowUp,
  ArrowDown,
  ShieldAlert,
  Star,
  Gauge,
  Layers,
  Info,
  Plus,
  UserPlus,
  CalendarRange,
  Loader2,
  ListChecks,
} from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList } from 'recharts'
import { api } from '../api'
import { Skeleton, Num } from '../ui'
import { ago } from './notifUi'

const grid = 'var(--pj-chart-grid)',
  txt = 'var(--pj-chart-text)'
const axis = { tick: { fontSize: 11, fill: txt }, axisLine: false, tickLine: false }
const tip = {
  contentStyle: { background: 'var(--pj-card)', border: '1px solid var(--pj-line)', borderRadius: 12, fontSize: 12, color: 'var(--pj-fg)' },
  labelStyle: { color: 'var(--pj-fg)', fontWeight: 600 },
  itemStyle: { color: 'var(--pj-fg2)' },
  cursor: { fill: 'rgba(129,140,248,.12)' },
}
const STATUS_COLOR = { 'To Do': '#94a3b8', 'In Progress': '#38bdf8', Review: '#60a5fa', Done: '#22c55e' }
const RANGES = [
  [7, 'Last 7 Days'],
  [30, 'Last 30 Days'],
  [90, 'Last 90 Days'],
]
const TABS = [
  ['day', 'Daily'],
  ['week', 'Weekly'],
  ['month', 'Monthly'],
]
const dmy = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const ICON = { trend: TrendingUp, risk: ShieldAlert, overdue: TriangleAlert, star: Star, load: Layers, pace: Gauge, info: Info }
const FEED = {
  done: [CircleCheck, 'text-emerald-500 bg-emerald-500/15'],
  task: [ListChecks, 'text-sky-500 bg-sky-500/15'],
  project: [Plus, 'text-blue-500 bg-blue-500/15'],
  member: [UserPlus, 'text-emerald-500 bg-emerald-500/15'],
}
const TONE = { good: 'bg-emerald-500/15 text-emerald-500', warn: 'bg-amber-500/15 text-amber-500', info: 'bg-violet-500/15 text-violet-400' }

function useAnalytics(params) {
  const [state, setState] = useState({ data: null, loading: true, error: '' })
  const key = JSON.stringify(params)
  useEffect(() => {
    let live = true
    const load = (quiet) => {
      if (!quiet) setState((s) => ({ ...s, loading: true, error: '' }))
      api
        .get('/analytics/overview', { params })
        .then((r) => live && setState({ data: r.data, loading: false, error: '' }))
        .catch((e) => live && setState((s) => ({ ...s, loading: false, error: e.response?.data?.message || 'Could not load analytics.' })))
    }
    load(false)
    const t = setInterval(() => {
      if (!document.hidden) load(true)
    }, 60000) // numbers stay fresh without a refresh
    return () => {
      live = false
      clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state
}

const Panel = ({ icon: Icon, title, action, className = '', children }) => (
  <section
    className={`flex min-w-0 flex-col rounded-2xl border border-pj-line bg-pj-panel p-4 shadow-lg shadow-slate-300/20 dark:shadow-black/20 ${className}`}
  >
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2.5 text-base font-bold text-pj-fg">
        <Icon size={21} className="shrink-0 text-violet-500" />
        {title}
      </h2>
      {action}
    </div>
    {children}
  </section>
)
const Empty = ({ children = 'No data yet' }) => <p className="grid flex-1 place-items-center py-10 text-center text-sm text-pj-dim">{children}</p>

function Spark({ values, color }) {
  const max = Math.max(...values, 1),
    min = Math.min(...values, 0),
    w = 120,
    h = 40
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 4 - ((v - min) / (max - min || 1)) * (h - 8)])
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-9 w-24 opacity-90" aria-hidden="true">
      <path d={`${line} L${w} ${h} L0 ${h}Z`} fill={color} opacity=".15" />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Kpi({ icon: Icon, label, card, tone, color, suffix }) {
  const d = card.delta
  return (
    <div className={`relative flex items-center gap-3 overflow-hidden rounded-2xl border bg-gradient-to-br p-4 ${tone}`}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-white shadow-lg" style={{ background: color }}>
        <Icon size={23} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-tight text-pj-fg2">{label}</p>
        <p className="text-4xl font-bold leading-tight text-pj-fg">
          <Num value={card.value} />
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span
          title="Change over the selected period"
          className={`flex items-center gap-0.5 text-xs font-bold ${d === 0 ? 'text-pj-dim' : card.good ? 'text-emerald-500' : 'text-red-500'}`}
        >
          {d > 0 ? <ArrowUp size={13} /> : d < 0 ? <ArrowDown size={13} /> : null}
          {d > 0 ? '+' : ''}
          {d}
          {suffix}
        </span>
        <Spark values={card.spark} color={color} />
      </div>
    </div>
  )
}

const Select = ({ value, onChange, children, label, icon: Icon }) => (
  <label className="relative flex items-center">
    {Icon && <Icon size={16} className="pointer-events-none absolute left-3 text-pj-dim" />}
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className={`h-10 max-w-[190px] cursor-pointer appearance-none rounded-xl border border-pj-line bg-pj-btn pr-8 text-sm font-medium text-pj-fg outline-none hover:bg-pj-btnh focus:border-violet-400 ${Icon ? 'pl-9' : 'pl-3'}`}
    >
      {children}
    </select>
    <ChevronDown size={15} className="pointer-events-none absolute right-2.5 text-pj-dim" />
  </label>
)

function ExportMenu({ params }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const box = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const down = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false)
    }
    const key = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  const go = async (format) => {
    setOpen(false)
    setBusy(format)
    setErr('')
    try {
      const r = await api.get('/analytics/export', { params: { ...params, format }, responseType: 'blob' })
      const url = URL.createObjectURL(r.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `teamflow-analytics-${new Date().toISOString().slice(0, 10)}.${format}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch {
      setErr('Export failed. Please try again.')
    } finally {
      setBusy('')
    }
  }
  const item = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-pj-fg2 hover:bg-pj-soft2'
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={!!busy}
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:brightness-110 disabled:opacity-70"
      >
        {busy ? <Loader2 size={17} className="animate-spin" /> : <Download size={17} />} Export Report <ChevronDown size={15} />
      </button>
      {open && (
        <div
          role="menu"
          className="menu-pop absolute right-0 top-full z-30 mt-1.5 w-52 rounded-xl border border-pj-line bg-pj-card p-1.5 shadow-2xl shadow-slate-400/40 dark:shadow-black/50"
        >
          <button role="menuitem" className={item} onClick={() => go('pdf')}>
            <FileText size={17} className="text-red-500" /> PDF report
          </button>
          <button role="menuitem" className={item} onClick={() => go('xlsx')}>
            <FileSpreadsheet size={17} className="text-emerald-500" /> Excel workbook
          </button>
        </div>
      )}
      {err && (
        <p role="alert" className="absolute right-0 top-full mt-1 whitespace-nowrap text-xs font-medium text-red-500">
          {err}
        </p>
      )}
    </div>
  )
}

const Delta = ({ v }) =>
  v === null ? (
    <span className="text-xs text-pj-dim">new</span>
  ) : (
    <span className={`flex items-center text-xs font-bold ${v === 0 ? 'text-pj-dim' : v > 0 ? 'text-emerald-500' : 'text-red-500'}`}>
      {v > 0 ? <ArrowUp size={12} /> : v < 0 ? <ArrowDown size={12} /> : null}
      {v > 0 ? '+' : ''}
      {v}%
    </span>
  )

export function Analytics() {
  const [days, setDays] = useState(30)
  const [project, setProject] = useState('')
  const [member, setMember] = useState('')
  const [gran, setGran] = useState('')
  const params = { days, ...(project && { project }), ...(member && { member }), ...(gran && { granularity: gran }) }
  const { data: d, loading, error } = useAnalytics(params)
  const [ai, setAi] = useState({ on: false, busy: false, text: '', err: '' })
  useEffect(() => {
    api
      .get('/ai/status')
      .then((r) => setAi((s) => ({ ...s, on: !!r.data.enabled })))
      .catch(() => {})
  }, [])
  const askAi = async () => {
    setAi((s) => ({ ...s, busy: true, err: '', text: '' }))
    try {
      const r = await api.post('/analytics/ai-summary', params)
      setAi((s) => ({ ...s, busy: false, text: r.data.text }))
    } catch (e) {
      setAi((s) => ({ ...s, busy: false, err: e.response?.data?.message || 'The AI summary is unavailable right now.' }))
    }
  }
  useEffect(() => {
    setAi((s) => ({ ...s, text: '', err: '' }))
  }, [days, project, member])

  const head = (
    <div className="mb-5 flex flex-wrap items-center gap-4">
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-xl shadow-violet-500/40 sm:h-[72px] sm:w-[72px]">
        <BarChart3 className="h-7 w-7 sm:h-9 sm:w-9" />
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <h1 className="text-2xl font-bold text-pj-fg sm:text-3xl">Analytics</h1>
        <p className="text-sm text-pj-mute sm:text-base">Track performance, analyze insights and make data-driven decisions</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={project} onChange={setProject} label="Filter by project" icon={FolderOpen}>
          <option value="">All projects</option>
          {d?.filters.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select value={member} onChange={setMember} label="Filter by team member" icon={Users}>
          <option value="">All members</option>
          {d?.filters.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
        <Select
          value={days}
          onChange={(v) => {
            setDays(Number(v))
            setGran('')
          }}
          label="Date range"
          icon={CalendarRange}
        >
          {RANGES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
        <ExportMenu params={params} />
      </div>
    </div>
  )

  if (!d) {
    return (
      <div className="pj-page mx-auto max-w-[1500px]">
        {head}
        {error ? (
          <div role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center text-sm text-red-400">
            {error}
          </div>
        ) : (
          <>
            <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-[1fr_1.5fr]">
              <Skeleton className="h-72" />
              <Skeleton className="h-72" />
            </div>
          </>
        )}
      </div>
    )
  }

  const c = d.cards,
    p = d.progress,
    empty = p.total === 0
  const donut = [
    { name: 'Completed', v: p.completed, color: '#22c55e' },
    { name: 'In Progress', v: p.inProgress, color: '#3b82f6' },
    { name: 'Not Started', v: p.notStarted, color: '#a5b4fc' },
  ]
  const team = d.team.slice(0, 8)
  const cmp = d.compare

  return (
    <div className={`pj-page mx-auto max-w-[1500px] transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
      {head}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={FolderOpen} label="Total Projects" card={c.projects} color="#3b82f6" tone="from-blue-600/35 to-blue-900/10 border-blue-500/40" />
        <Kpi icon={CircleCheck} label="Completed Tasks" card={c.completed} color="#22c55e" tone="from-emerald-500/30 to-emerald-900/10 border-emerald-500/40" />
        <Kpi icon={Clock3} label="Pending Tasks" card={c.pending} color="#f59e0b" tone="from-orange-500/30 to-orange-900/10 border-orange-500/40" />
        <Kpi icon={TriangleAlert} label="Overdue Tasks" card={c.overdue} color="#ef4444" tone="from-red-500/30 to-red-900/10 border-red-500/40" />
      </div>
      <p className="-mt-2 mb-4 px-1 text-xs text-pj-dim">
        Completed Tasks counts the last {d.meta.days} days. Arrows show the change over that period
        {d.meta.projectName ? ` · Project: ${d.meta.projectName}` : ''}
        {d.meta.memberName ? ` · Member: ${d.meta.memberName}` : ''}.
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Panel icon={BarChart3} title="Project Progress Overview">
          {empty ? (
            <Empty>No tasks yet. Progress appears once tasks are created.</Empty>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-center gap-6">
                <div className="relative h-48 w-48 shrink-0">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={donut}
                        dataKey="v"
                        nameKey="name"
                        innerRadius={62}
                        outerRadius={88}
                        paddingAngle={2}
                        stroke="none"
                        startAngle={90}
                        endAngle={-270}
                        cornerRadius={4}
                      >
                        {donut.map((x) => (
                          <Cell key={x.name} fill={x.color} />
                        ))}
                      </Pie>
                      <Tooltip {...tip} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                    <div>
                      <p className="text-4xl font-bold leading-none text-pj-fg">{p.percent}%</p>
                      <p className="mt-1 text-xs text-pj-mute">Overall Progress</p>
                    </div>
                  </div>
                </div>
                <ul className="flex min-w-[170px] flex-1 flex-col gap-3 text-sm">
                  {donut.map((x) => (
                    <li key={x.name} className="flex items-center gap-3">
                      <i className="h-3 w-7 rounded-full" style={{ background: x.color }} />
                      <span className="flex-1 text-pj-fg2">{x.name}</span>
                      <b className="text-pj-fg">{x.v}</b>
                    </li>
                  ))}
                </ul>
              </div>
              {p.byProject.length > 0 && (
                <ul className="mt-4 flex flex-col gap-2.5 border-t border-pj-hair pt-3">
                  {p.byProject.slice(0, 4).map((x) => (
                    <li key={x.id} className="text-xs">
                      <div className="mb-1 flex justify-between gap-2">
                        <span className="truncate font-medium text-pj-fg2">{x.name}</span>
                        <span className="shrink-0 text-pj-dim">
                          {x.done}/{x.total} · {x.percent}%
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-pj-soft2">
                        <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400" style={{ width: `${x.percent}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Panel>

        <Panel
          icon={TrendingUp}
          title="Productivity Trend"
          action={
            <div role="tablist" aria-label="Trend period" className="flex rounded-xl bg-pj-soft p-0.5">
              {TABS.map(([k, l]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={d.meta.granularity === k}
                  onClick={() => setGran(k)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${d.meta.granularity === k ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow' : 'text-pj-mute hover:text-pj-fg'}`}
                >
                  {l}
                </button>
              ))}
            </div>
          }
        >
          <p className="mb-1 text-xs text-pj-dim">
            {dmy(d.trend.from)} – {dmy(d.trend.to)}
          </p>
          <div className="h-60 w-full">
            <ResponsiveContainer>
              <AreaChart data={d.trend.points} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="an-done" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="an-made" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
                <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={18} />
                <YAxis allowDecimals={false} width={34} {...axis} />
                <Tooltip {...tip} cursor={{ stroke: grid }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: txt }} />
                <Area
                  type="monotone"
                  dataKey="completed"
                  name="Tasks Completed"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  fill="url(#an-done)"
                  dot={d.trend.points.length <= 14 ? { r: 3.5, fill: '#3b82f6', strokeWidth: 0 } : false}
                />
                <Area
                  type="monotone"
                  dataKey="created"
                  name="Tasks Created"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  fill="url(#an-made)"
                  dot={d.trend.points.length <= 14 ? { r: 3.5, fill: '#3b82f6', strokeWidth: 0 } : false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
        <Panel icon={Users} title="Team Performance">
          {team.length === 0 ? (
            <Empty>No team members in this view.</Empty>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer>
                <BarChart data={team} margin={{ left: 0, right: 6, top: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
                  <XAxis dataKey="name" {...axis} interval={0} tickFormatter={(n) => n.split(' ')[0]} />
                  <YAxis allowDecimals={false} width={34} {...axis} />
                  <Tooltip
                    {...tip}
                    formatter={(v, _n, i) => [`${v} completed · ${i.payload.rate}% of ${i.payload.assigned} assigned overall`, i.payload.name]}
                    labelFormatter={() => `Last ${d.meta.days} days`}
                  />
                  <Bar dataKey="completedInPeriod" name="Completed" radius={[8, 8, 0, 0]} maxBarSize={44}>
                    {team.map((m, i) => (
                      <Cell key={m.id} fill={i % 2 ? '#3b82f6' : '#2563eb'} />
                    ))}
                    <LabelList dataKey="completedInPeriod" position="top" style={{ fontSize: 11, fill: txt, fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="mt-1 text-center text-xs text-pj-dim">Tasks completed per member in the last {d.meta.days} days</p>
        </Panel>

        <Panel icon={Layers} title="Task Distribution">
          {empty ? (
            <Empty>No tasks yet.</Empty>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer>
                <BarChart data={d.distribution.byPriority} margin={{ left: 0, right: 6, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
                  <XAxis dataKey="priority" {...axis} />
                  <YAxis allowDecimals={false} width={34} {...axis} />
                  <Tooltip {...tip} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 11, color: txt }} />
                  {Object.entries(STATUS_COLOR).map(([s, col], i, a) => (
                    <Bar key={s} dataKey={s} stackId="x" fill={col} radius={i === a.length - 1 ? [6, 6, 0, 0] : 0} maxBarSize={52} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="mt-1 text-center text-xs text-pj-dim">By priority and status · all tasks in this view</p>
        </Panel>

        <Panel
          icon={Sparkles}
          title="AI Insights"
          action={
            ai.on && (
              <button
                type="button"
                onClick={askAi}
                disabled={ai.busy}
                className="flex items-center gap-1.5 rounded-lg bg-pj-btn px-2.5 py-1 text-xs font-semibold text-pj-link hover:bg-pj-btnh disabled:opacity-60"
              >
                {ai.busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}AI summary
              </button>
            )
          }
        >
          <ul className="flex flex-col gap-3">
            {d.insights.map((i, k) => {
              const I = ICON[i.icon] || Lightbulb
              return (
                <li key={k} className="flex items-start gap-3">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${TONE[i.tone]}`}>
                    <I size={19} />
                  </span>
                  <p className="pt-0.5 text-sm leading-snug text-pj-fg2">{i.text}</p>
                </li>
              )
            })}
          </ul>
          {ai.err && (
            <p role="alert" className="mt-3 text-xs text-red-500">
              {ai.err}
            </p>
          )}
          {ai.text && (
            <div className="mt-3 whitespace-pre-line rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 text-sm text-pj-fg2">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-violet-400">
                <Sparkles size={12} /> AI summary
              </p>
              {ai.text}
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel icon={CalendarRange} title="Monthly Comparison">
          <div className="grid grid-cols-[1.3fr_1fr_1fr_.8fr] gap-x-2 gap-y-2 text-sm">
            <span />
            <b className="text-right text-xs text-pj-dim">{cmp.previous.label}</b>
            <b className="text-right text-xs text-pj-dim">{cmp.current.label}</b>
            <b className="text-right text-xs text-pj-dim">Change</b>
            {[
              ['Tasks created', 'created', ''],
              ['Tasks completed', 'completed', ''],
              ['On-time rate', 'onTimeRate', '%'],
              ['Projects created', 'projectsCreated', ''],
            ].map(([l, k, u]) => (
              <div key={k} className="contents">
                <span className="text-pj-fg2">{l}</span>
                <span className="text-right font-semibold text-pj-fg2">
                  {cmp.previous[k] ?? '–'}
                  {cmp.previous[k] !== null ? u : ''}
                </span>
                <span className="text-right font-bold text-pj-fg">
                  {cmp.current[k] ?? '–'}
                  {cmp.current[k] !== null ? u : ''}
                </span>
                <span className="flex justify-end">
                  <Delta v={cmp.change[k]} />
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 h-40 w-full">
            <ResponsiveContainer>
              <BarChart data={cmp.months} margin={{ left: 0, right: 6, top: 6 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={grid} />
                <XAxis dataKey="label" {...axis} />
                <YAxis allowDecimals={false} width={34} {...axis} />
                <Tooltip {...tip} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11, color: txt }} />
                <Bar dataKey="created" name="Created" fill="#3b82f6" radius={[5, 5, 0, 0]} maxBarSize={22} />
                <Bar dataKey="completed" name="Completed" fill="#3b82f6" radius={[5, 5, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel icon={Zap} title="Recent Activity">
          {d.recent.length === 0 ? (
            <Empty>No activity yet.</Empty>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {d.recent.map((e, i) => {
                const [I, tone] = FEED[e.kind] || FEED.task
                return (
                  <li key={i} className="flex items-center gap-3 rounded-xl bg-pj-soft px-3 py-2.5">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${tone}`}>
                      <I size={16} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm text-pj-fg2" title={e.by ? `${e.text} (${e.by})` : e.text}>
                      {e.text}
                    </span>
                    <span className="shrink-0 text-xs text-pj-dim">{ago(e.at)}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}

export default Analytics
