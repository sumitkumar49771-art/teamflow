import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Cpu,
  FlaskConical,
  Flag,
  History,
  Info,
  Lightbulb,
  Maximize2,
  Minimize2,
  Sparkles,
  Users,
  Wand2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
  FolderKanban,
} from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { useDispatch } from 'react-redux'
import { api } from '../api'
import { fetchTasks } from '../store'
import { ask } from '../ui'
import { useDark } from '../theme'
import NoProjects from './NoProjects'

// Every number on this page comes from the analysis rules on the server (backend/utils/impact.js), never from the AI.
const panel = 'rounded-2xl border border-pj-line bg-pj-panel p-4 shadow-sm shadow-slate-400/10 dark:shadow-none md:p-5'
const field =
  'min-w-0 rounded-xl border border-pj-line bg-pj-field px-3 py-2 text-sm text-pj-fg2 outline-none hover:border-indigo-400/60 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/20'
const short = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const long = (d) => new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const longYear = (d) =>
  new Date(d).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const fixed = [
  ['priority:High', 'Change priority to High'],
  ['priority:Low', 'Change priority to Low'],
  ['delay:2', 'Delay by 2 days'],
  ['delay:7', 'Delay by 7 days'],
]
const RANGES = [7, 30, 90]
const LEVEL = {
  Low: ['text-emerald-600 dark:text-emerald-400', 'Looking good'],
  Medium: ['text-amber-600 dark:text-amber-400', 'Monitor closely'],
  High: ['text-rose-600 dark:text-rose-400', 'Act now'],
}
const PARTS = [
  ['delay', 'Schedule Delay', '#f43f5e'],
  ['team', 'Team Impact', '#f59e0b'],
  ['work', 'Task Workload', '#38bdf8'],
  ['risk', 'Risk Level', '#60a5fa'],
]

function Spark({ values, color }) {
  // a small area line behind the number of a stat card
  const v = values?.length > 1 ? values : [40, 40]
  const lo = Math.min(...v),
    hi = Math.max(...v),
    span = hi - lo || 1
  const pts = v.map((y, i) => [(i / (v.length - 1)) * 100, 34 - ((y - lo) / span) * 26])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-10 w-full opacity-70"
      style={{ color }}
    >
      <path d={`${line} L100 40 L0 40 Z`} fill="currentColor" opacity=".15" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Donut({ value, empty }) {
  const R = 52,
    C = 2 * Math.PI * R
  return (
    <svg viewBox="0 0 132 132" className="h-36 w-36 shrink-0 -rotate-90" role="img" aria-label={empty ? 'No analysis yet' : `Total impact ${value}%`}>
      <defs>
        <linearGradient id="dn" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <circle cx="66" cy="66" r={R} fill="none" strokeWidth="13" style={{ stroke: 'var(--pj-donut-track)' }} />
      {!empty && (
        <circle cx="66" cy="66" r={R} fill="none" stroke="url(#dn)" strokeWidth="13" strokeLinecap="round" strokeDasharray={`${(C * value) / 100} ${C}`} />
      )}
    </svg>
  )
}

// The change itself on top, what it waits for above, what waits for it below. Colours: violet = changed task, rose = critical, sky = dependent, green = completed.
function Graph({ r, task, tasks, zoom, setZoom, full, setFull }) {
  const W = 480,
    NW = 140,
    NH = 40,
    GAP = 84
  const holder = useRef(null)
  const [cw, setCw] = useState(0)
  useEffect(() => {
    const el = holder.current
    if (!el || !window.ResizeObserver) return
    const ro = new ResizeObserver(() => setCw(el.clientWidth))
    ro.observe(el)
    setCw(el.clientWidth)
    return () => ro.disconnect()
  }, [full, r])
  const eff = zoom * Math.min(1, (cw || W) / W) // 100% = the graph fits the card
  const lay = useMemo(() => {
    const up = (task?.dependsOn || [])
      .map((id) => tasks.find((t) => t.id === id))
      .filter(Boolean)
      .map((t) => ({ title: t.title, kind: t.done ? 'done' : 'dep' }))
    const lvl = new Map([[r.target.title, 0]])
    const waits = (n) => n.waitsFor || []
    for (let i = 0; i < r.graph.length; i++) for (const n of r.graph) lvl.set(n.title, 1 + Math.max(0, ...waits(n).map((w) => lvl.get(w) ?? 0)))
    const rows = new Map()
    if (up.length) rows.set(-1, up)
    rows.set(0, [{ title: r.target.title, kind: 'target' }])
    for (const n of r.graph) {
      const l = lvl.get(n.title) || 1
      rows.set(l, [...(rows.get(l) || []), { title: n.title, kind: n.atRisk ? 'critical' : 'dep', waits: waits(n) }])
    }
    const keys = [...rows.keys()].sort((a, b) => a - b)
    const nodes = []
    keys.forEach((k, ri) => {
      let list = rows.get(k)
      const extra = list.length - 3
      if (extra > 0) list = [...list.slice(0, 3), { title: `+${extra} more`, kind: 'more' }]
      list.forEach((n, i) => nodes.push({ ...n, level: k, x: ((i + 1) * W) / (list.length + 1), y: 14 + ri * GAP }))
    })
    const at = (t, below) => nodes.find((n) => n.title === t && n.level < below)
    const edges = []
    for (const n of nodes) {
      if (n.kind === 'more') continue
      if (n.level === 0) {
        for (const u of nodes.filter((x) => x.level === -1 && x.kind !== 'more')) edges.push([u, n])
      } else if (n.level > 0) {
        const from = (n.waits || []).map((w) => at(w, n.level)).filter(Boolean)
        ;(from.length ? from : [nodes.find((x) => x.level === 0)]).forEach((f) => edges.push([f, n]))
      }
    }
    return { nodes, edges, H: Math.max(...nodes.map((n) => n.y)) + NH + 16 }
  }, [r, task, tasks])
  const tone = {
    target: 'border-violet-500 bg-violet-600 text-white',
    critical: 'border-rose-500/70 bg-rose-500/10 text-pj-fg',
    dep: 'border-sky-500/70 bg-sky-500/10 text-pj-fg',
    done: 'border-emerald-500/70 bg-emerald-500/10 text-pj-fg',
    more: 'border-pj-line bg-pj-soft text-pj-dim',
  }
  const icon = (k) =>
    k === 'target' ? (
      <Flag size={15} className="shrink-0" />
    ) : k === 'critical' ? (
      <AlertTriangle size={15} className="shrink-0 text-rose-500" />
    ) : k === 'done' ? (
      <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />
    ) : k === 'dep' ? (
      <Clock size={15} className="shrink-0 text-sky-500" />
    ) : null
  const box = (
    <div ref={holder} className={`overflow-auto rounded-xl border border-pj-hair bg-pj-soft ${full ? 'h-full' : 'max-h-[320px]'}`}>
      <div style={{ width: W * eff, height: lay.H * eff, margin: '0 auto' }}>
        <div className="relative" style={{ width: W, height: lay.H, transform: `scale(${eff})`, transformOrigin: 'top left' }}>
          <svg aria-hidden className="absolute inset-0" width={W} height={lay.H}>
            {lay.edges.map(([a, b], i) => (
              <path
                key={i}
                d={`M${a.x} ${a.y + NH} C${a.x} ${a.y + NH + 24} ${b.x} ${b.y - 24} ${b.x} ${b.y}`}
                fill="none"
                stroke="#818cf8"
                strokeWidth="1.6"
              />
            ))}
          </svg>
          {lay.nodes.map((n) => (
            <div
              key={`${n.level}-${n.title}`}
              title={n.title}
              className={`absolute flex items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium ${tone[n.kind]}`}
              style={{ left: n.x - NW / 2, top: n.y, width: NW, height: NH }}
            >
              {icon(n.kind)}
              <span className="truncate">{n.title}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
  const ctl = (
    <div className="mt-2 flex items-center justify-center gap-2 text-pj-fg2">
      <button
        type="button"
        aria-label="Zoom out"
        onClick={() => setZoom(Math.max(0.6, +(zoom - 0.2).toFixed(1)))}
        className="grid h-8 w-8 place-items-center rounded-lg hover:bg-pj-soft2"
      >
        <ZoomOut size={16} />
      </button>
      <span className="w-12 text-center text-xs font-medium">{Math.round(zoom * 100)}%</span>
      <button
        type="button"
        aria-label="Zoom in"
        onClick={() => setZoom(Math.min(1.6, +(zoom + 0.2).toFixed(1)))}
        className="grid h-8 w-8 place-items-center rounded-lg hover:bg-pj-soft2"
      >
        <ZoomIn size={16} />
      </button>
      <button
        type="button"
        aria-label={full ? 'Close full screen' : 'Full screen'}
        onClick={() => setFull(!full)}
        className="grid h-8 w-8 place-items-center rounded-lg hover:bg-pj-soft2"
      >
        {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
    </div>
  )
  const legend = [
    ['bg-violet-500', 'Changed task'],
    ['bg-rose-500', 'Critical'],
    ['bg-sky-500', 'Dependent'],
    ['bg-emerald-500', 'Completed'],
  ]
  return (
    <div className={full ? 'fixed inset-3 z-50 flex flex-col rounded-2xl border border-pj-line bg-pj-modal p-4 shadow-2xl' : ''}>
      {full && (
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold text-pj-fg">Dependency Graph</h3>
          <button
            type="button"
            aria-label="Close full screen"
            onClick={() => setFull(false)}
            className="grid h-8 w-8 place-items-center rounded-lg text-pj-fg2 hover:bg-pj-soft2"
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-pj-mute">
        {legend.map(([c, l]) => (
          <span key={l} className="flex items-center gap-1.5">
            <i className={`h-2.5 w-2.5 rounded-full ${c}`} />
            {l}
          </span>
        ))}
      </div>
      <div className={full ? 'min-h-0 flex-1' : ''}>{box}</div>
      {ctl}
    </div>
  )
}

export default function Impact() {
  const dark = useDark()
  const dispatch = useDispatch()
  const [projects, setProjects] = useState(null)
  const [pid, setPid] = useState('')
  const [data, setData] = useState({ tasks: [], members: [] })
  const [taskId, setTaskId] = useState('')
  const [change, setChange] = useState('priority:High')
  const [r, setR] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [days, setDays] = useState(30)
  const [runs, setRuns] = useState([])
  const [allRuns, setAllRuns] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)
  const [more, setMore] = useState(false)
  const [applying, setApplying] = useState(false)
  const fail = (e) => setErr(e.response?.data?.message || 'Something went wrong')
  const load = (p) =>
    api
      .get(`/projects/${p}/impact`)
      .then((x) => {
        setData(x.data)
        return x.data
      })
      .catch(fail)
  const loadRuns = (p = pid, d = days) =>
    p &&
    api
      .get(`/projects/${p}/impact/history`, { params: { days: d } })
      .then((x) => setRuns(x.data.runs))
      .catch(() => setRuns([]))

  useEffect(() => {
    api
      .get('/brain')
      .then(({ data: d }) => {
        setProjects(d.projects)
        setPid(d.projects[0]?._id || '')
      })
      .catch((e) => {
        setProjects([])
        fail(e)
      })
  }, [])
  useEffect(() => {
    setData({ tasks: [], members: [] })
    setTaskId('')
    setR(null)
    setErr('')
    setNote('')
    setRuns([])
    if (pid) load(pid)
  }, [pid]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    loadRuns()
  }, [pid, days]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!taskId) setTaskId(data.tasks.find((t) => !t.done)?.id || '')
  }, [data, taskId])
  useEffect(() => {
    setR(null)
    setErr('')
    setNote('')
  }, [taskId, change])
  useEffect(() => {
    if (!full) return
    const k = (e) => e.key === 'Escape' && setFull(false)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [full])

  if (!projects?.length) return <NoProjects title="AI Impact Analyzer" loading={!projects} error={err} />
  const open = data.tasks.filter((t) => !t.done)
  const task = data.tasks.find((t) => t.id === taskId)
  const [type, val] = change.split(':')
  const run = async () => {
    setBusy(true)
    setErr('')
    setNote('')
    try {
      setR((await api.post(`/projects/${pid}/impact`, { taskId, type, value: type === 'delay' ? +val : val })).data)
      loadRuns()
    } catch (e) {
      fail(e)
    }
    setBusy(false)
  }
  const toggle = async (dep) => {
    const dependsOn = task.dependsOn.includes(dep) ? task.dependsOn.filter((d) => d !== dep) : [...task.dependsOn, dep]
    setErr('')
    setR(null)
    try {
      await api.put(`/projects/${pid}/impact/depends`, { taskId, dependsOn })
      await load(pid)
    } catch (e) {
      fail(e)
    }
  }
  // the one real action on this page: make the analysed change on the task (same rules, audit and notifications as editing the task)
  const apply = async () => {
    const what =
      type === 'delay'
        ? `Move the deadline of “${r.target.title}” to ${short(r.target.to)}?`
        : type === 'priority'
          ? `Set the priority of “${r.target.title}” to ${val}?`
          : `Reassign “${r.target.title}” to ${data.members.find((m) => m._id === val)?.name || 'this teammate'}?`
    if (!(await ask(`${what} The task will be changed for real.`, { title: 'Apply this change?', confirmLabel: 'Apply' }))) return
    const body = type === 'delay' ? { dueDate: new Date(r.target.to).toISOString().slice(0, 10) } : type === 'priority' ? { priority: val } : { assignee: val }
    setApplying(true)
    setErr('')
    try {
      await api.patch(`/tasks/${taskId}`, body)
      if (r.runId) await api.patch(`/projects/${pid}/impact/history/${r.runId}`).catch(() => {})
      setNote('Change applied to the task.')
      setR(null)
      dispatch(fetchTasks())
      await load(pid)
      loadRuns() // refresh the shared task list so Projects and My Tasks show the change without a reload
    } catch (e) {
      fail(e)
    }
    setApplying(false)
  }

  const moved = r ? r.affected.filter((t) => t.moved).length : 0
  const total = r?.score.total ?? 0
  const delta = r && r.prev !== null ? total - r.prev : null
  const last = r?.forecast.at(-1)
  const lvl = r ? LEVEL[r.riskAfter.level] || ['text-pj-fg', 'Not enough data yet'] : null
  const tick = { fontSize: 11, fill: dark ? '#9aa3d0' : '#64748b' }
  const grid = dark ? 'rgba(255,255,255,.09)' : 'rgba(30,34,53,.10)'
  const scoreTrend = [...runs].reverse().map((x) => x.score)
  const memberCount = new Set(data.members.map((m) => m._id)).size
  const stats = [
    [
      'Impact Score',
      Zap,
      'border-violet-500/50 from-violet-600/25',
      'bg-violet-600',
      '#60a5fa',
      r ? (
        <>
          {total} <span className="text-lg font-semibold text-pj-dim">/ 100</span>
        </>
      ) : (
        '—'
      ),
      delta === null ? (r ? 'first run' : 'run an analysis') : delta === 0 ? 'same as last run' : `${delta > 0 ? '↑' : '↓'} ${Math.abs(delta)} pts vs last run`,
      delta !== null && delta > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400',
      r ? [...scoreTrend, total] : null,
    ],
    [
      'Risk Level',
      AlertTriangle,
      'border-amber-500/50 from-amber-600/25',
      'bg-amber-500',
      '#fbbf24',
      r ? <span className={lvl[0]}>{r.riskAfter.level}</span> : '—',
      r ? (r.riskBefore.level !== r.riskAfter.level ? `was ${r.riskBefore.level}` : lvl[1]) : 'run an analysis',
      'text-pj-mute',
      r?.forecast.map((x) => x.current),
    ],
    [
      'Affected Tasks',
      FolderKanban,
      'border-sky-500/50 from-sky-600/25',
      'bg-sky-500',
      '#38bdf8',
      r ? (
        <>
          {r.affected.length + 1} <span className="text-lg font-semibold text-pj-dim">/ {open.length}</span>
        </>
      ) : (
        '—'
      ),
      r ? (moved ? `${moved} move later` : 'no date moves') : 'open tasks',
      'text-sky-600 dark:text-sky-400',
      r?.forecast.map((x) => x.after),
    ],
    [
      'Affected Members',
      Users,
      'border-emerald-500/50 from-emerald-600/25',
      'bg-emerald-500',
      '#34d399',
      r ? (
        <>
          {r.people.length} <span className="text-lg font-semibold text-pj-dim">/ {memberCount}</span>
        </>
      ) : (
        '—'
      ),
      r
        ? r.people
            .slice(0, 2)
            .map((x) => x.name.split(' ')[0])
            .join(', ')
        : 'team members',
      'text-emerald-600 dark:text-emerald-400',
      r?.forecast.map((x) => x.after - x.current + 50),
    ],
  ]
  const shownRuns = allRuns ? runs : runs.slice(0, 3)

  return (
    <div className="pj-page mx-auto flex max-w-[1500px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/40 sm:h-[72px] sm:w-[72px]">
            <Cpu size={34} />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-pj-fg sm:text-3xl">
              <span className="text-pj-acc">AI</span> Impact Analyzer
            </h1>
            <p className="text-sm text-pj-mute">Understand the impact before you make changes</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Project" className={`${field} max-w-[220px] font-medium`} value={pid} onChange={(e) => setPid(e.target.value)}>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>
          <div role="group" aria-label="History range" className="flex gap-1">
            {RANGES.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={days === d}
                onClick={() => setDays(d)}
                className={`rounded-xl border px-3 py-2 text-sm font-medium ${days === d ? 'border-indigo-500 bg-indigo-600 text-white' : 'border-pj-line bg-pj-btn text-pj-fg2 hover:bg-pj-btnh'}`}
              >
                {d} Days
              </button>
            ))}
          </div>
        </div>
      </div>

      {err && (
        <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-600 dark:text-red-300">
          {err}
        </p>
      )}
      {note && (
        <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {note}
        </p>
      )}

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, Icon, tone, dot, color, value, hint, hintTone, trend]) => (
          <div key={label} className={`lift relative flex items-center gap-3 overflow-hidden rounded-2xl border bg-gradient-to-br to-pj-tile p-4 pb-8 ${tone}`}>
            <span className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-full text-white shadow-lg ${dot}`}>
              <Icon size={22} />
            </span>
            <span className="relative min-w-0 flex-1">
              <span className="block text-sm font-medium text-pj-fg2">{label}</span>
              <span className="block text-xl font-bold leading-tight text-pj-fg sm:text-3xl">{value}</span>
              <span className={`block text-xs font-medium ${hintTone}`}>{hint}</span>
            </span>
            <Spark values={trend} color={color} />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,.9fr)]">
        <section className={panel} aria-label="Impact analysis results">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-pj-fg">
              <BarChart3 size={20} className="text-pj-acc" />
              Impact Analysis Results
            </h2>
            <button
              type="button"
              onClick={() => setMore(!more)}
              aria-expanded={more}
              className="flex items-center gap-1 text-xs font-medium text-pj-link hover:underline"
            >
              {more ? 'Hide Details' : 'View Details'}
              <ArrowRight size={13} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-4 sm:flex-nowrap">
            <div className="relative mx-auto">
              <Donut value={total} empty={!r} />
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <p className="text-3xl font-bold text-pj-fg">{r ? `${total}%` : '—'}</p>
                  <p className="text-xs text-pj-mute">Total Impact</p>
                </div>
              </div>
            </div>
            <ul className="min-w-0 flex-1 space-y-2.5">
              {PARTS.map(([k, label, c]) => (
                <li key={k} className="flex items-center gap-2 text-sm text-pj-fg2">
                  <i className="h-3 w-3 shrink-0 rounded-full" style={{ background: c }} />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  <b className="text-pj-fg">{r ? `${r.score.parts[k]}%` : '—'}</b>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-4 flex items-start gap-3 rounded-xl border border-pj-line bg-pj-soft p-3 text-sm text-pj-fg2">
            <Lightbulb size={22} className="mt-0.5 shrink-0 text-amber-500" />
            {r
              ? `This change may impact ${r.affected.length + 1} task${r.affected.length ? 's' : ''} and ${r.delay ? `delay the project by about ${r.delay} day${r.delay === 1 ? '' : 's'}` : 'does not move the project end'}.`
              : 'Pick a task and a change below, then press Run Analysis to see its impact.'}
          </p>
          {more && (
            <div className="mt-3 space-y-3 text-sm text-pj-fg2">
              {r && (
                <ul className="space-y-2">
                  {[r.target, ...r.affected].map((t) => (
                    <li key={t.id}>
                      <b className="text-pj-fg">{t.title}</b>
                      <span className="block text-xs text-pj-dim">
                        {t.assignee} · {short(t.from)}
                        {t.moved ? ` → ${short(t.to)}` : ' (no change)'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-pj-dim">
                <b>How the score is made:</b> Schedule Delay = days the project end moves (counted double) plus the days tasks move later (28 = 100%) · Team
                Impact = affected people out of all members · Task Workload = affected tasks out of open tasks · Risk Level = the level after the change: Low
                25, Medium 60, High 90. Total = 35% delay + 20% team + 25% workload + 20% risk. Rules for the dates: priority High delays the same person’s
                other work by 1 day; priority Low delays the task by 2 days; reassigning to a busier person adds up to 5 days. Tasks without a date use the
                project deadline, or one week.
              </p>
            </div>
          )}
        </section>

        <section className={panel} aria-label="Dependency graph">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-pj-fg">
            <Sparkles size={19} className="text-pj-acc" />
            Dependency Graph
          </h2>
          {r ? (
            <Graph r={r} task={task} tasks={data.tasks} zoom={zoom} setZoom={setZoom} full={full} setFull={setFull} />
          ) : (
            <p className="grid min-h-40 place-items-center rounded-xl border border-dashed border-pj-line px-4 text-center text-sm text-pj-dim">
              The graph of tasks that wait for the changed task appears after you run an analysis.
            </p>
          )}
          {r && !r.graph.length && (
            <p className="mt-2 text-center text-xs text-pj-dim">No task waits for this one yet. Mark them under “This task waits for” in the scenario box.</p>
          )}
        </section>

        <section className={`${panel} xl:row-span-2`} aria-label="AI insights">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-pj-fg">
              <Sparkles size={19} className="text-pj-acc" />
              {r?.ai ? 'AI Insights' : 'Insights'}
            </h2>
            <span className="rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white">{r?.ai ? 'Powered by AI' : 'Rule-based'}</span>
          </div>
          {r ? (
            <>
              <p className="flex items-start gap-3 rounded-xl border border-pj-line bg-pj-soft p-3 text-sm text-pj-fg2">
                <Info size={20} className="mt-0.5 shrink-0 text-violet-500" />
                {r.insights[0]}
              </p>
              {r.insights.length - (r.aiTips?.length || 0) > 1 && (
                <>
                  <h3 className="mb-1.5 mt-4 text-sm font-semibold text-pj-fg">Key Findings:</h3>
                  <ul className="space-y-1.5">
                    {r.insights.slice(1, r.insights.length - (r.aiTips?.length || 0)).map((x, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-pj-fg2">
                        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose-500" />
                        {x}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {r.aiTips?.length > 0 && (
                <>
                  <h3 className="mb-1.5 mt-4 text-sm font-semibold text-pj-fg">AI Suggestions:</h3>
                  <ul className="space-y-1.5">
                    {r.aiTips.map((x, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-pj-fg2">
                        <Sparkles size={15} className="mt-0.5 shrink-0 text-violet-500" />
                        {x}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <h3 className="mb-1.5 mt-4 text-sm font-semibold text-pj-fg">Recommended Actions:</h3>
              <ul className="space-y-1.5">
                {r.actions.map((a) => (
                  <li key={a} className="flex items-start gap-2 text-sm text-pj-fg2">
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-500" />
                    {a}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={apply}
                disabled={applying || !task?.canEdit}
                title={task?.canEdit ? '' : 'Only the creator, assignee, project owner or an admin can change this task'}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 hover:brightness-110 disabled:opacity-50"
              >
                <Wand2 size={16} />
                {applying ? 'Applying…' : 'Apply this change'}
                <ArrowRight size={15} />
              </button>
              {!task?.canEdit && <p className="mt-1.5 text-center text-xs text-pj-dim">You can analyse this task but not change it.</p>}
            </>
          ) : (
            <p className="grid min-h-48 place-items-center px-4 text-center text-sm text-pj-dim">
              Insights, key findings and recommended actions for the change appear here.
            </p>
          )}
        </section>

        <section className={panel} aria-label="What-if scenario analysis">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-pj-fg">
            <FlaskConical size={19} className="text-pj-acc" />
            What-if Scenario Analysis
          </h2>
          <p className="mb-3 text-xs text-pj-dim">Compare different scenarios and see the impact</p>
          <div className="flex flex-col gap-2">
            <select aria-label="Task" className={`${field} w-full`} value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              {!open.length && <option value="">No open task</option>}
              {open.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <select aria-label="Change" className={`${field} min-w-0 flex-1`} value={change} onChange={(e) => setChange(e.target.value)}>
                {fixed.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
                {data.members.map((m) => (
                  <option key={m._id} value={`reassign:${m._id}`}>
                    Reassign to {m.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={run}
                disabled={!taskId || busy}
                className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                <Wand2 size={15} />
                {busy ? 'Analyzing…' : 'Run Analysis'}
              </button>
            </div>
          </div>
          {task && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-medium text-pj-link">This task waits for ({task.dependsOn.length})</summary>
              <div className="mt-2 max-h-36 space-y-1 overflow-y-auto text-pj-fg2">
                {data.tasks
                  .filter((t) => t.id !== taskId)
                  .map((t) => (
                    <label key={t.id} className="flex gap-2">
                      <input
                        type="checkbox"
                        className="accent-violet-600"
                        disabled={!task.canEdit}
                        checked={task.dependsOn.includes(t.id)}
                        onChange={() => toggle(t.id)}
                      />
                      {t.title}
                    </label>
                  ))}
              </div>
            </details>
          )}
          {r ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="flex items-start gap-2">
                  <i className="mt-1.5 h-3 w-3 rounded-full bg-sky-400" />
                  <div>
                    <p className="font-medium text-pj-fg">Current Plan</p>
                    <p className="text-xs text-pj-mute">{short(r.target.from)}</p>
                    <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">{last.current}% done in 7 days</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <i className="mt-1.5 h-3 w-3 rounded-full bg-violet-400" />
                  <div>
                    <p className="font-medium text-pj-fg">After Change</p>
                    <p className="text-xs text-pj-mute">{short(r.target.to)}</p>
                    <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">{last.after}% done in 7 days</p>
                  </div>
                </div>
              </div>
              <div className="mt-2 h-28">
                <ResponsiveContainer>
                  <AreaChart data={r.forecast} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke={grid} vertical={false} />
                    <XAxis dataKey="date" tick={tick} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} width={40} />
                    <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                    <Area type="monotone" dataKey="current" name="Current Plan" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.12} strokeWidth={2} />
                    <Area type="monotone" dataKey="after" name="After Change" stroke="#60a5fa" fill="#60a5fa" fillOpacity={0.14} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p
                className={`mt-1 flex items-center justify-end gap-1 text-xs font-semibold ${last.after >= last.current ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}
              >
                <ArrowUpRight size={13} className={last.after < last.current ? 'rotate-90' : ''} />
                {last.after === last.current
                  ? 'No change in completion'
                  : `${Math.abs(last.after - last.current)}% ${last.after > last.current ? 'Better' : 'Worse'} completion`}
              </p>
            </>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-pj-line px-3 py-6 text-center text-xs text-pj-dim">
              Current plan and the plan after the change are compared here.
            </p>
          )}
        </section>

        <section className={panel} aria-label="Analysis history">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-pj-fg">
              <History size={19} className="text-pj-acc" />
              Analysis History
            </h2>
            {runs.length > 3 && (
              <button type="button" onClick={() => setAllRuns(!allRuns)} className="flex items-center gap-1 text-xs font-medium text-pj-link hover:underline">
                {allRuns ? 'Show less' : 'View All'}
                <ArrowRight size={13} />
              </button>
            )}
          </div>
          {runs.length ? (
            <table className="w-full table-fixed text-left text-xs">
              <thead>
                <tr className="text-pj-dim">
                  <th className="w-[28%] pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium">Action</th>
                  <th className="w-[17%] pb-2 text-right font-medium">Score</th>
                  <th className="w-[21%] pb-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {shownRuns.map((x) => (
                  <tr key={x.id} className="border-t border-pj-hair align-top text-pj-fg2">
                    <td className="py-2 pr-2 text-pj-mute" title={longYear(x.at)}>
                      {long(x.at)}
                    </td>
                    <td className="break-words py-2 pr-2" title={x.action}>
                      {x.action}
                    </td>
                    <td className="py-2 text-right font-semibold text-pj-fg">{x.score}</td>
                    <td className="py-2 text-right">
                      <span
                        className={`inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${x.status === 'Applied' ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}`}
                      >
                        {x.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="rounded-xl border border-dashed border-pj-line px-3 py-8 text-center text-xs text-pj-dim">
              No analysis in the last {days} days. Your runs for this project are listed here.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
