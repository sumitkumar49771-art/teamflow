import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Users,
  Zap,
  ListFilter,
  X,
} from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { api } from '../api'
import { onAuditPing } from '../socket'
import { Avatar, Modal } from '../ui'

// Audit Trail. What a person sees is decided by the server (admin: everything, project owner: their projects, others: themselves).
const box = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm'
const selectCls = 'w-full appearance-none bg-transparent py-2.5 pr-7 text-sm font-semibold text-slate-800 outline-none'
const periods = [
  [1, 'Last 24 hours'],
  [7, 'Last 7 days'],
  [30, 'Last 30 days'],
  [90, 'Last 90 days'],
  [365, 'Last 12 months'],
]
const time = (d) => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const day = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const tick = (d, hourly) => (hourly ? time(`${d}:00`) : new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))

// the coloured word in the Action column, from the first word of the action
const kinds = [
  [/^(Created|Added|Signed up)/, 'bg-emerald-50 text-emerald-700 ring-emerald-200', Plus],
  [/^(Updated|Saved|Approved|Moved)/, 'bg-blue-50 text-blue-700 ring-blue-200', Pencil],
  [/^(Deleted|Removed|Cleared|Left)/, 'bg-orange-50 text-orange-700 ring-orange-200', Trash2],
  [/^Uploaded/, 'bg-violet-50 text-violet-700 ring-violet-200', Upload],
  [/^Changed/, 'bg-teal-50 text-teal-700 ring-teal-200', KeyRound],
  [/^(Failed|Login blocked)/, 'bg-red-50 text-red-700 ring-red-200', AlertTriangle],
  [/^Signed (in|out)/, 'bg-sky-50 text-sky-700 ring-sky-200', LogIn],
]
const kindOf = (a) => kinds.find(([rx]) => rx.test(a)) || [null, 'bg-slate-100 text-slate-700 ring-slate-200', Settings2]
const verb = (a) => (/^Login blocked/.test(a) ? 'Blocked' : /^Signed (in|out)/.test(a) ? a : a.split(' ')[0])
const resIcon = {
  Task: CheckSquare,
  Project: FolderKanban,
  Document: FileText,
  User: Users,
  Security: ShieldCheck,
  Automation: Zap,
  Chat: MessageSquare,
  Settings: Settings2,
}
const chartRanges = [
  [1, 'Today'],
  [7, 'This Week'],
  [30, 'This Month'],
  [90, 'Last 3 Months'],
  [365, 'This Year'],
]
const secs = (ms) => (ms === null || ms === undefined ? '—' : `${(ms / 1000).toFixed(1)}s`)
const barColors = ['#3b82f6', '#10b981', '#4f46e5', '#f59e0b', '#94a3b8']

// banner artwork: the shield-with-clock tile icon and the document + shield picture on the right
function ShieldClock({ size = 46 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 2.6 4.6 5.4v5.9c0 4.5 3.1 8.2 7.4 9.9 4.3-1.7 7.4-5.4 7.4-9.9V5.4z" />
      <circle cx="12" cy="11.6" r="3.9" />
      <path d="M12 9.4v2.4l1.7 1.1" />
    </svg>
  )
}
function BannerArt() {
  return (
    <svg aria-hidden viewBox="0 0 220 130" className="absolute bottom-0 right-6 top-0 my-auto hidden h-[112px] w-auto lg:block">
      <defs>
        <linearGradient id="bnShield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#60a5fa" />
          <stop offset="1" stopColor="#2563eb" />
        </linearGradient>
        <linearGradient id="bnDoc" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#93c5fd" stopOpacity=".42" />
          <stop offset="1" stopColor="#6366f1" stopOpacity=".28" />
        </linearGradient>
      </defs>
      <rect x="14" y="14" width="112" height="104" rx="11" fill="url(#bnDoc)" stroke="#bfdbfe" strokeOpacity=".55" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x="27" y={30 + i * 22} width="11" height="11" rx="3" fill="none" stroke="#dbeafe" strokeOpacity=".85" strokeWidth="1.6" />
          <rect x="46" y={33 + i * 22} width={i % 2 ? 50 : 62} height="5" rx="2.5" fill="#dbeafe" fillOpacity=".75" />
        </g>
      ))}
      <path d="M158 22 196 35v31c0 22-16 38-38 46-22-8-38-24-38-46V35z" fill="url(#bnShield)" stroke="#fff" strokeOpacity=".75" strokeWidth="2.5" />
      <path d="m139 67 13 13 24-27" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M200 10v10M195 15h10" stroke="#bfdbfe" strokeWidth="2" strokeLinecap="round" />
      <circle cx="108" cy="8" r="2" fill="#bfdbfe" />
      <circle cx="210" cy="92" r="2.5" fill="#93c5fd" />
    </svg>
  )
}

function Pill({ r }) {
  const [, tone, Icon] = kindOf(r.action)
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${tone}`}>
      <Icon size={13} />
      {verb(r.action)}
    </span>
  )
}
function Change({ v, badUp }) {
  if (v === null || v === undefined) return <span className="text-xs text-slate-400">new</span>
  if (v === 0) return <span className="text-xs text-slate-500">no change</span>
  const bad = badUp ? v > 0 : v < 0
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${bad ? 'text-red-600' : 'text-emerald-600'}`}>
      {v > 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
      {v > 0 ? '+' : '−'}
      {Math.abs(v)}%
    </span>
  )
}
function Pick({ icon: Icon, label, value, onChange, children }) {
  return (
    <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-sm">
      <Icon size={17} className="shrink-0 text-slate-500" />
      <span className="relative min-w-0 flex-1">
        <select aria-label={label} className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}>
          {children}
        </select>
        <ChevronDown size={15} className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-slate-500" />
      </span>
    </label>
  )
}
const pagesOf = (page, pages) => {
  const set = [...new Set([1, 2, 3, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  return set.flatMap((n, i) => (i && n - set[i - 1] > 1 ? ['…' + n, n] : [n]))
}

const showIp = (ip) => (!ip ? '' : ip === '::1' ? '127.0.0.1' : String(ip).replace(/^::ffff:/i, ''))

function Detail({ r, onClose }) {
  const when = new Date(r.at)
  const rows = [
    [
      'User',
      <span key="u" className="flex items-center gap-2">
        <Avatar name={r.user} size={24} />
        <b>{r.user}</b>
        {r.role && <span className="text-slate-500">({r.role === 'admin' ? 'Admin' : 'Member'})</span>}
      </span>,
    ],
    ['Action', <Pill key="a" r={r} />],
    ['What', r.action],
    ['Resource', r.resource],
    ['Project', r.project?.name || '—'],
    ['Time', `${day(when)}, ${time(when)}`],
    ['IP address', showIp(r.ip) || 'Hidden (not your activity)'],
  ]
  return (
    <Modal title="Activity details" onClose={onClose}>
      <dl className="grid grid-cols-[96px_1fr] items-center gap-x-3 gap-y-2.5 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-slate-500">{k}</dt>
            <dd className="min-w-0 break-words text-slate-800">{v}</dd>
          </div>
        ))}
      </dl>
      {r.details && (
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          <span className="mb-0.5 block text-xs font-medium text-slate-500">Details</span>
          {r.details}
        </p>
      )}
      {r.changes.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 text-sm">
          <div className="grid grid-cols-3 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500">
            <span>Field</span>
            <span>Old Value</span>
            <span>New Value</span>
          </div>
          {r.changes.map((c) => (
            <div key={c.field} className="grid grid-cols-3 gap-2 border-t border-slate-100 px-3 py-2">
              <span className="font-medium capitalize text-slate-700">{c.field}</span>
              <span className="break-words text-slate-500 line-through decoration-slate-300">{c.from}</span>
              <span className="break-words font-medium text-emerald-700">{c.to}</span>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-400">
        <Lock size={12} />
        Read-only record · ID {r.id.slice(-8)}
      </p>
    </Modal>
  )
}

export default function AuditTrail() {
  const [f, setF] = useState({ days: 30, action: '', user: '', project: '' })
  const [q, setQ] = useState('')
  const [text, setText] = useState('')
  const [page, setPage] = useState(1)
  const [d, setD] = useState(null)
  const [ov, setOv] = useState(null)
  const [sec, setSec] = useState(null)
  const [err, setErr] = useState('')
  const [sel, setSel] = useState(null)
  const [showSec, setShowSec] = useState(true) // the Security Activity section is open by default; the card toggles it
  const [live, setLive] = useState(true)
  const [beat, setBeat] = useState(0)
  const [updated, setUpdated] = useState(null)
  const [menu, setMenu] = useState(false)
  const [exporting, setExporting] = useState('')
  const set = (k) => (v) => {
    setF((x) => ({ ...x, [k]: v }))
    setPage(1)
  }
  const params = { ...f, q: text }

  useEffect(() => {
    const t = setTimeout(() => {
      setText(q.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [q])
  // "Real-Time Logs": the server pings the page the moment a row is saved (a burst of actions is one refresh), and the page still asks again
  // every 30 seconds as a backup, in case the connection was down
  useEffect(() => {
    if (!live) return
    let t
    const off = onAuditPing(() => {
      if (document.hidden) return
      clearTimeout(t)
      t = setTimeout(() => setBeat((b) => b + 1), 800)
    })
    return () => {
      off()
      clearTimeout(t)
    }
  }, [live])
  // "Real-Time Logs": the page asks again every 30 seconds while it is open and visible
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => {
      if (!document.hidden) setBeat((b) => b + 1)
    }, 30000)
    return () => clearInterval(t)
  }, [live])
  const fail = (e) => setErr(e.response?.data?.message || 'Could not load the audit trail')
  useEffect(() => {
    let on = true
    api
      .get('/audit', { params: { ...params, page } })
      .then((r) => {
        if (on) {
          setD(r.data)
          setErr('')
          setUpdated(new Date())
        }
      })
      .catch((e) => on && fail(e))
    api
      .get('/audit/overview', { params })
      .then((r) => on && setOv(r.data))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [f, text, page, beat]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!showSec) return
    let on = true
    api
      .get('/audit/security', { params: { days: f.days } })
      .then((r) => on && setSec(r.data))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [showSec, f.days, beat])

  const download = useCallback(
    async (format) => {
      setMenu(false)
      setExporting(format)
      try {
        const { data } = await api.get('/audit/export', { params: { ...params, format }, responseType: 'blob' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(data)
        a.download = `teamflow-audit-${new Date().toISOString().slice(0, 10)}.${format}`
        a.click()
        URL.revokeObjectURL(a.href)
      } catch {
        setErr('The export failed. Please try again.')
      }
      setExporting('')
    },
    [f, text] // eslint-disable-line react-hooks/exhaustive-deps
  )

  const s = d?.stats,
    hourly = ov?.days === 1
  const cards = s && [
    ['Total Actions', s.total, 'bg-sky-50 border-sky-200', 'bg-sky-100 text-sky-600', Activity],
    ['Active Users', s.activeUsers, 'bg-emerald-50 border-emerald-200', 'bg-emerald-100 text-emerald-600', Users],
    ['Projects Tracked', s.projects, 'bg-violet-50 border-violet-200', 'bg-violet-100 text-violet-600', FolderKanban],
    ['Security Events', s.security, 'bg-orange-50 border-orange-200', 'bg-orange-100 text-orange-600', ShieldAlert, true],
    ['Avg. Action Time', { value: s.avgMs ?? null }, 'bg-teal-50 border-teal-200', 'bg-teal-100 text-teal-600', Clock],
  ]
  return (
    <div className="space-y-4">
      {/* banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0a1248] via-[#13298f] to-[#1d4ed8] px-5 py-5 text-white shadow-lg ring-1 ring-white/10 md:px-8 md:py-6">
        <span aria-hidden className="pointer-events-none absolute -left-10 -top-16 h-56 w-72 rounded-full bg-indigo-500/25 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -right-8 -bottom-20 h-64 w-96 rounded-full bg-sky-400/25 blur-3xl" />
        <div className="relative z-10 flex flex-wrap items-center gap-4 md:gap-6">
          <span className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-[20px] border border-white/25 bg-gradient-to-br from-blue-500 to-violet-600 shadow-xl shadow-indigo-950/50 ring-4 ring-white/5">
            <ShieldClock />
          </span>
          <div className="mr-auto min-w-0">
            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Audit Trail</h1>
            <p className="mt-1 text-sm text-blue-100 md:text-lg">Track every action, maintain transparency and ensure accountability</p>
          </div>
          <button
            type="button"
            onClick={() => setLive(!live)}
            aria-pressed={live}
            title={live ? 'New activity appears within seconds. Click to pause.' : 'Paused. Click to update automatically.'}
            className="flex items-center gap-2.5 rounded-full border border-white/20 bg-[#0b1650]/60 px-5 py-2.5 text-sm font-medium backdrop-blur hover:bg-[#0b1650]/80 lg:mr-60"
          >
            <span className={`h-3 w-3 rounded-full ${live ? 'animate-pulse bg-emerald-400 shadow-[0_0_10px_2px_rgba(52,211,153,.7)]' : 'bg-slate-400'}`} />
            {live ? 'Real-Time Logs' : 'Paused'}
          </button>
        </div>
        <BannerArt />
      </div>

      {/* filters */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto]">
        <Pick icon={Calendar} label="Date range" value={f.days} onChange={(v) => set('days')(Number(v))}>
          {periods.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Pick>
        <Pick icon={LayoutGrid} label="Activity" value={f.action} onChange={set('action')}>
          <option value="">All Activities</option>
          <option value="@security">Security events</option>
          {d?.options.actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Pick>
        <Pick icon={Users} label="User" value={f.user} onChange={set('user')}>
          <option value="">All Users</option>
          {d?.options.users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Pick>
        <Pick icon={FolderKanban} label="Project" value={f.project} onChange={set('project')}>
          <option value="">All Projects</option>
          {d?.options.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Pick>
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu(!menu)}
            aria-haspopup="menu"
            aria-expanded={menu}
            disabled={!!exporting}
            className="flex h-full w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-60"
          >
            {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}Export Logs
          </button>
          {menu && (
            <div role="menu" className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-sm shadow-lg">
              <button role="menuitem" onClick={() => download('csv')} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-slate-50">
                <FileSpreadsheet size={16} className="text-emerald-600" />
                Download CSV
              </button>
              <button role="menuitem" onClick={() => download('pdf')} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-slate-50">
                <FileText size={16} className="text-red-500" />
                Download PDF
              </button>
            </div>
          )}
        </div>
      </div>
      {err && (
        <p role="alert" className="text-sm text-red-600">
          {err}
        </p>
      )}
      {d && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <Lock size={12} />
            {d.scope.label}
          </span>
          {updated && <span>Updated {time(updated)}</span>}
        </p>
      )}

      {/* cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {!cards && [0, 1, 2, 3, 4].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100" />)}
        {cards?.map(([label, v, tone, icon, Icon, badUp]) => {
          const inner = (
            <>
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${icon}`}>
                <Icon size={24} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-700">{label}</p>
                <p className="flex items-baseline gap-2 text-3xl font-bold leading-tight text-slate-800">
                  {label === 'Avg. Action Time' ? (
                    secs(v.value)
                  ) : (
                    <>
                      {v.value.toLocaleString()}
                      <Change v={v.change} badUp={badUp} />
                    </>
                  )}
                </p>
              </div>
            </>
          )
          return badUp ? (
            <button
              key={label}
              type="button"
              onClick={() => setShowSec(!showSec)}
              aria-expanded={showSec}
              className={`flex items-center gap-3.5 rounded-2xl border p-4 shadow-sm text-left ${tone} ring-offset-2 hover:shadow-md focus-visible:ring-2 focus-visible:ring-orange-400`}
            >
              {inner}
            </button>
          ) : (
            <div key={label} className={`flex items-center gap-3.5 rounded-2xl border p-4 shadow-sm ${tone}`}>
              {inner}
            </div>
          )
        })}
      </div>

      {/* security events */}
      {showSec && sec && (
        <div className={`${box} border-orange-200`}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto flex items-center gap-2 font-semibold text-slate-800">
              <ShieldAlert size={18} className="text-orange-500" />
              Security Activity
            </h2>
            <button
              onClick={() => {
                set('action')('@security')
                setShowSec(false)
              }}
              className="text-sm font-medium text-blue-600 hover:underline"
            >
              Show only security events in the log
            </button>
            <button
              onClick={() => setShowSec(false)}
              aria-label="Close security events"
              className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ['Login failures', sec.failedLogins],
              ['Logins blocked', sec.blocked],
              ['Permission changes', sec.permissionChanges],
              ['Password changes', sec.passwordChanges],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">{k}</p>
                <p className="text-xl font-bold text-slate-800">{v}</p>
              </div>
            ))}
          </div>
          {sec.level === 'admin' && (
            <div className="mt-3">
              <p className="mb-1 text-sm font-semibold text-slate-700">Suspicious activity</p>
              {sec.suspicious.length ? (
                <ul className="space-y-1.5">
                  {sec.suspicious.map((x) => (
                    <li key={x.type + x.at} className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      <span>
                        <b>{x.type}</b> · {x.text}{' '}
                        <span className="text-red-600/70">
                          ({day(x.at)}, {time(x.at)})
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  Nothing suspicious in this period: no repeated failed logins from one address and no mass deletions.
                </p>
              )}
            </div>
          )}
          {sec.recent.length > 0 && <p className="mt-3 text-sm font-semibold text-slate-700">Recent Security Events</p>}
          {sec.recent.length > 0 && (
            <ul className="mt-1 divide-y divide-slate-100 text-sm">
              {sec.recent.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setSel(r)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-slate-50">
                    <Pill r={r} />
                    <span className="min-w-0 flex-1 truncate text-slate-700">
                      {r.user}: {r.action}
                      {r.details ? ` · ${r.details}` : ''}
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">
                      {day(r.at)}, {time(r.at)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        {/* audit log */}
        <div className={`${box} p-0`}>
          <div className="flex flex-wrap items-center gap-3 p-4">
            <h2 className="mr-auto flex items-center gap-2 text-lg font-semibold text-slate-800">
              <ListFilter size={20} className="text-indigo-600" />
              Audit Log
            </h2>
            <label className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 sm:w-72">
              <Search size={16} className="text-slate-500" />
              <input
                aria-label="Search in logs"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search in logs…"
                className="w-full bg-transparent py-2 text-sm outline-none"
              />
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  {['Time', 'User', 'Action', 'Resource', 'Details', 'IP Address', ''].map((h, i) => (
                    <th key={i} scope="col" className="px-4 py-2.5">
                      {h}
                      {h === 'Time' && <ArrowDown size={12} className="ml-1 inline" />}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!d && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      <Loader2 className="mx-auto animate-spin" />
                    </td>
                  </tr>
                )}
                {d?.rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No activity matches these filters.
                    </td>
                  </tr>
                )}
                {d?.rows.map((r) => {
                  const RI = resIcon[r.resource] || Settings2
                  return (
                    <tr
                      key={r.id}
                      tabIndex={0}
                      onClick={() => setSel(r)}
                      onKeyDown={(e) => e.key === 'Enter' && setSel(r)}
                      className="cursor-pointer outline-none hover:bg-slate-50 focus-visible:bg-indigo-50"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-slate-800">
                        <b className="block font-semibold">{day(r.at)}</b>
                        <span className="text-slate-500">{time(r.at)}</span>
                      </td>
                      <td className="min-w-[170px] px-4 py-3">
                        <span className="flex items-center gap-2.5">
                          <Avatar name={r.userId ? r.user : '?'} size={34} />
                          <span>
                            <b className="block font-semibold text-slate-800">{r.user}</b>
                            <span className="text-xs text-slate-500">{r.role ? `(${r.role === 'admin' ? 'Admin' : 'Member'})` : ''}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Pill r={r} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        <span className="flex items-center gap-2">
                          <RI size={17} className="text-indigo-500" />
                          {r.resource}
                        </span>
                      </td>
                      <td className="max-w-[240px] px-4 py-3 text-slate-700">
                        <span className="line-clamp-2">{r.details || r.action}</span>
                        {r.project && <span className="text-xs text-slate-400">{r.project.name}</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{showIp(r.ip) || '—'}</td>
                      <td className="px-2 py-3">
                        <button
                          aria-label={`View details: ${r.action} by ${r.user}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            setSel(r)
                          }}
                          className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                          <MoreVertical size={17} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {d && (
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-4 text-sm text-slate-600">
              <span className="mr-auto">
                {d.total
                  ? `Showing ${(d.page - 1) * d.limit + 1}–${Math.min(d.page * d.limit, d.total)} of ${d.total.toLocaleString()} logs`
                  : 'Showing 0 logs'}
              </span>
              <nav aria-label="Pages" className="flex items-center gap-1">
                <button
                  aria-label="Previous page"
                  disabled={d.page <= 1}
                  onClick={() => setPage(d.page - 1)}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                {pagesOf(d.page, d.pages).map((n) =>
                  typeof n === 'string' ? (
                    <span key={n} className="px-1 text-slate-400">
                      …
                    </span>
                  ) : (
                    <button
                      key={n}
                      aria-current={n === d.page ? 'page' : undefined}
                      onClick={() => setPage(n)}
                      className={`h-8 min-w-8 rounded-lg border px-2 ${n === d.page ? 'border-blue-600 bg-blue-600 font-semibold text-white' : 'border-slate-200 hover:bg-slate-50'}`}
                    >
                      {n}
                    </button>
                  )
                )}
                <button
                  aria-label="Next page"
                  disabled={d.page >= d.pages}
                  onClick={() => setPage(d.page + 1)}
                  className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </nav>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {/* activity overview */}
          <div className={box}>
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-slate-800">
              <BarChart3 size={18} className="text-indigo-600" />
              Activity Overview
              <span className="relative ml-auto">
                <select
                  aria-label="Activity range"
                  value={f.days}
                  onChange={(e) => set('days')(Number(e.target.value))}
                  className="appearance-none rounded-lg border border-slate-200 bg-white py-1 pl-3 pr-7 text-xs font-semibold text-slate-700 shadow-sm outline-none"
                >
                  {chartRanges.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-500" />
              </span>
            </h2>
            {!ov ? (
              <div className="h-44 animate-pulse rounded-xl bg-slate-100" />
            ) : ov.total === 0 ? (
              <p className="grid h-44 place-items-center text-sm text-slate-500">No activity in this period.</p>
            ) : (
              <div className="h-44">
                <ResponsiveContainer>
                  <AreaChart data={ov.series} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="auditFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(v) => tick(v, hourly)}
                      minTickGap={36}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis allowDecimals={false} width={40} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} labelFormatter={(v) => tick(v, hourly)} formatter={(v) => [v, 'Actions']} />
                    <Area
                      dataKey="actions"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      fill="url(#auditFill)"
                      dot={ov.series.length <= 31 ? { r: 2.5, fill: '#2563eb', strokeWidth: 0 } : false}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
          {/* top actions */}
          <div className={box}>
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-800">
              <Star size={18} className="text-amber-500" />
              Top Actions
              <button
                type="button"
                onClick={() => set('action')('')}
                className="ml-auto flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline"
              >
                View All
                <ChevronRight size={14} />
              </button>
            </h2>
            {ov?.top.length ? (
              <ul className="space-y-2.5">
                {ov.top.map((t, i) => (
                  <li key={t.action}>
                    <button
                      type="button"
                      onClick={() => set('action')(f.action === t.action ? '' : t.action)}
                      aria-pressed={f.action === t.action}
                      className="flex w-full items-center gap-3 rounded-lg px-1 py-0.5 text-left hover:bg-slate-50"
                    >
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: barColors[i] }}>
                        {i + 1}
                      </span>
                      <span className="w-36 shrink-0 truncate text-sm font-medium text-slate-700">{t.action}</span>
                      <span className="h-2 flex-1 rounded-full bg-slate-100">
                        <span className="block h-2 rounded-full" style={{ width: `${t.percent}%`, background: barColors[i] }} />
                      </span>
                      <b className="w-10 text-right text-sm tabular-nums text-slate-800">{t.percent}%</b>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Nothing to rank yet.</p>
            )}
          </div>
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-slate-400">
        <Lock size={12} />
        Records are read-only: they cannot be edited or deleted, and are kept for 12 months. Passwords, login tokens and secret codes are never written to the
        log.
      </p>
      {sel && <Detail r={sel} onClose={() => setSel(null)} />}
    </div>
  )
}
