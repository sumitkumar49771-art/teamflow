import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  Check,
  X,
  Download,
  Search,
  ShieldCheck,
  ShieldAlert,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Users,
  KeyRound,
  AlertTriangle,
  Activity,
  CircleCheck,
  CircleX,
  CircleDashed,
} from 'lucide-react'
import { api } from '../api'
import { Avatar, Modal, btn2, card, inputCls } from '../ui'

const H = ({ title, sub }) => (
  <div className="mb-4">
    <h1 className="text-2xl font-bold">{title}</h1>
    <p className="text-sm text-slate-500">{sub}</p>
  </div>
)
const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Never')
const rolePill = (r) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${r === 'admin' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
    {r || 'none'}
  </span>
)
const Empty = ({ children }) => <p className="py-4 text-sm text-slate-500">{children}</p>

// like useApi, but it also says why loading failed, so a page never stays on "Loading…" for ever
function useAdminData(path, poll) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    const load = () =>
      api
        .get(path)
        .then((r) => {
          if (live) {
            setData(r.data)
            setError('')
          }
        })
        .catch((e) => live && setError(e.response?.data?.message || 'Could not reach the server. Trying again…'))
    load()
    const t = setInterval(() => {
      if (!document.hidden) load()
    }, poll)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [path, poll])
  return [data, error]
}
const LoadState = ({ data, error }) =>
  error ? (
    <p role="alert" className="mb-3 text-sm text-red-600">
      {error}
      {data ? ' Showing the last loaded data.' : ''}
    </p>
  ) : (
    !data && <p className="text-sm text-slate-400">Loading…</p>
  )

// ============================ Security & Permissions ============================
const tabs = [
  ['roles', 'Roles & Permissions'],
  ['access', 'Access Control'],
  ['logs', 'Security Logs'],
]

function Cell({ v }) {
  const [level, note] = v
  if (level === 'full')
    return (
      <span title={note || 'Yes'} className="inline-grid h-6 w-6 place-items-center rounded-full bg-emerald-50 text-emerald-600">
        <Check size={14} aria-label="Yes" />
      </span>
    )
  if (level === 'own')
    return (
      <span title={note} className="inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
        Own
      </span>
    )
  return (
    <span title={note || 'No'} className="inline-grid h-6 w-6 place-items-center rounded-full bg-red-50 text-red-500">
      <X size={14} aria-label="No" />
    </span>
  )
}

export function AdminSecurity() {
  const [tab, setTab] = useState('roles')
  const [d, error] = useAdminData('/admin/security', 30000)
  const st = d?.status
  return (
    <>
      <H title="Security & Permissions" sub="Manage access and keep your team secure." />
      <div role="tablist" className="mb-4 flex gap-6 border-b border-slate-200">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-1 pb-2 text-sm font-medium ${tab === id ? 'border-amber-500 text-amber-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <LoadState data={d} error={error} />
      {d && tab === 'roles' && (
        <div className="grid gap-4 xl:grid-cols-[1fr_2fr_1fr]">
          <div className={card}>
            <h2 className="mb-3 font-semibold">User roles</h2>
            <div className="space-y-2">
              {d.roles.map((r) => (
                <div key={r.id} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3">
                  <span
                    className={`grid h-10 w-10 place-items-center rounded-full ${r.id === 'admin' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}
                  >
                    <Users size={18} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium">
                      {r.name}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        · {r.users} {r.users === 1 ? 'user' : 'users'}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">{r.summary}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-400">Admins sign in at the Admin portal, everyone else at the User portal.</p>
          </div>
          <div className={`${card} overflow-x-auto`}>
            <h2 className="mb-3 font-semibold">Permissions matrix</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="pb-2">Feature</th>
                  <th className="pb-2 text-center">Admin</th>
                  <th className="pb-2 text-center">Member</th>
                </tr>
              </thead>
              <tbody>
                {d.matrix.map((m) => (
                  <tr key={m.feature} className="border-t border-slate-100">
                    <td className="py-2 pr-2">{m.feature}</td>
                    <td className="text-center">
                      <Cell v={m.admin} />
                    </td>
                    <td className="text-center">
                      <Cell v={m.member} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-slate-400">
              <b>Own</b> = only their own work (hover for the exact rule).
            </p>
          </div>
          <div className={card}>
            <h2 className="mb-3 font-semibold">Security status</h2>
            <div className="flex flex-col items-center py-2 text-center">
              <span className={`grid h-16 w-16 place-items-center rounded-2xl ${st.secure ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
                {st.secure ? <ShieldCheck size={34} /> : <ShieldAlert size={34} />}
              </span>
              <p className="mt-2 text-lg font-bold">{st.secure ? 'All secure' : `${st.issues} ${st.issues === 1 ? 'issue needs' : 'issues need'} attention`}</p>
              <p className="text-xs text-slate-500">Checked {when(st.checkedAt)}</p>
            </div>
            <ul className="mt-2 space-y-2 text-sm">
              {st.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-2">
                  {c.ok ? (
                    <CircleCheck size={16} className="mt-0.5 shrink-0 text-emerald-500" />
                  ) : (
                    <CircleX size={16} className="mt-0.5 shrink-0 text-red-500" />
                  )}
                  <span>
                    <span className={c.ok ? '' : 'font-medium'}>{c.label}</span>
                    {!c.ok && <span className="block text-xs text-slate-500">{c.hint}</span>}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">People signed in (24 h)</dt>
                <dd className="font-semibold">{st.signedIn24h}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Failed logins (24 h)</dt>
                <dd className={`font-semibold ${st.failedLogins24h ? 'text-red-600' : ''}`}>{st.failedLogins24h}</dd>
              </div>
            </dl>
            <button className={`${btn2} mt-3 w-full justify-center`} onClick={() => setTab('logs')}>
              View details
            </button>
          </div>
        </div>
      )}
      {d && tab === 'access' && (
        <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
          <div className={`${card} overflow-x-auto`}>
            <div className="mb-3 flex items-center">
              <h2 className="font-semibold">Who has access</h2>
              <Link to="/admin/users" className={`${btn2} ml-auto`}>
                <KeyRound size={14} />
                Change roles
              </Link>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="pb-2">User</th>
                  <th>Role</th>
                  <th>Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {d.users.map((u) => (
                  <tr key={u.id} className="border-t border-slate-100">
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <Avatar name={u.name} />
                        <div>
                          <p className="font-medium">{u.name}</p>
                          <p className="text-xs text-slate-400">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td>{rolePill(u.role)}</td>
                    <td className="whitespace-nowrap text-slate-600">{when(u.lastSignIn)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={card}>
            <h2 className="mb-3 font-semibold">Recent role changes</h2>
            {!d.roleChanges.length && <Empty>No role has been changed yet.</Empty>}
            {d.roleChanges.map((r) => (
              <div key={r.id} className="border-t border-slate-100 py-2 text-sm first:border-0">
                <p className="font-medium">{r.details}</p>
                <p className="text-xs text-slate-500">
                  by {r.user} · {when(r.at)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
      {d && tab === 'logs' && (
        <div className={`${card} overflow-x-auto`}>
          <div className="mb-3 flex items-center">
            <h2 className="font-semibold">Security events</h2>
            <Link to="/admin/audit" className={`${btn2} ml-auto`}>
              Open full audit trail
            </Link>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="pb-2">Time</th>
                <th>User</th>
                <th>Event</th>
                <th>Details</th>
                <th>IP address</th>
              </tr>
            </thead>
            <tbody>
              {d.events.map((e) => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="whitespace-nowrap py-2">{when(e.at)}</td>
                  <td>{e.user}</td>
                  <td>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${/Failed|blocked/.test(e.action) ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-600'}`}
                    >
                      {e.action}
                    </span>
                  </td>
                  <td className="text-slate-600">{e.details}</td>
                  <td className="text-xs text-slate-500">{String(e.ip || '').replace(/^::1$/, '127.0.0.1')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!d.events.length && <Empty>No security events yet.</Empty>}
        </div>
      )}
    </>
  )
}

// ============================ Audit trail ============================
const RANGES = [
  [1, 'Last 24 hours'],
  [7, 'Last 7 days'],
  [30, 'Last 30 days'],
  [90, 'Last 90 days'],
  [365, 'Last year'],
]
const Stat = ({ icon: Icon, tone, label, s }) => (
  <div className={`${card} flex items-center gap-3`}>
    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${tone}`}>
      <Icon size={20} />
    </span>
    <div>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="text-3xl font-bold leading-tight">
        {s ? s.value.toLocaleString() : '–'}
        {s?.change != null && (
          <span
            className={`ml-2 text-xs font-medium ${s.change > 0 ? (label === 'Failed logins' ? 'text-red-500' : 'text-emerald-600') : s.change < 0 ? (label === 'Failed logins' ? 'text-emerald-600' : 'text-red-500') : 'text-slate-400'}`}
          >
            {s.change > 0 ? '↑' : s.change < 0 ? '↓' : ''} {Math.abs(s.change)}%
          </span>
        )}
      </p>
    </div>
  </div>
)

export function AdminAudit() {
  const [q, setQ] = useState('')
  const [text, setText] = useState('')
  const [module, setModule] = useState('')
  const [days, setDays] = useState(30)
  const [page, setPage] = useState(1)
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [view, setView] = useState(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => {
      setText(q.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [q])
  useEffect(() => {
    let live = true
    api
      .get('/admin/audit', { params: { q: text, module, days, page } })
      .then((r) => {
        if (live) {
          setD(r.data)
          setErr('')
        }
      })
      .catch((e) => live && setErr(e.response?.data?.message || 'Could not load the audit trail'))
    return () => {
      live = false
    }
  }, [text, module, days, page, tick])
  const exportCsv = async () => {
    try {
      const r = await api.get('/admin/audit/export', { params: { q: text, module, days }, responseType: 'blob' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(r.data)
      a.download = `teamflow-audit-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch {
      setErr('The export failed. Please try again.')
    }
  }
  const s = d?.stats
  return (
    <>
      <H title="Complete audit trail" sub="Track all important activities and changes." />
      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={Activity} tone="bg-indigo-50 text-indigo-600" label="Total activities" s={s?.total} />
        <Stat icon={ShieldCheck} tone="bg-emerald-50 text-emerald-600" label="Security events" s={s?.security} />
        <Stat icon={Users} tone="bg-violet-50 text-violet-600" label="Active users" s={s?.activeUsers} />
        <Stat icon={AlertTriangle} tone="bg-amber-50 text-amber-600" label="Failed logins" s={s?.failedLogins} />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className={`${inputCls} !pl-9`}
            placeholder="Search by user or action…"
            aria-label="Search the audit trail"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={80}
          />
        </div>
        <select
          className={`${inputCls} !w-auto`}
          aria-label="Module"
          value={module}
          onChange={(e) => {
            setModule(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All modules</option>
          {d?.modules.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select
          className={`${inputCls} !w-auto`}
          aria-label="Period"
          value={days}
          onChange={(e) => {
            setDays(+e.target.value)
            setPage(1)
          }}
        >
          {RANGES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button className={btn2} onClick={() => setTick((t) => t + 1)} aria-label="Refresh">
          <RefreshCw size={14} />
        </button>
        <button className={btn2} onClick={exportCsv}>
          <Download size={14} />
          Export CSV
        </button>
      </div>
      {err && (
        <p role="alert" className="mb-2 text-sm text-red-600">
          {err}
        </p>
      )}
      {d?.total > 5000 && (
        <p className="mb-2 text-sm text-amber-700">
          Export CSV includes only the newest 5,000 of {d.total.toLocaleString()} entries. Choose a shorter period to export everything.
        </p>
      )}
      <div className={`${card} overflow-x-auto`}>
        <table className="stack-table w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500">
              <th className="pb-2">Time</th>
              <th>User</th>
              <th>Action</th>
              <th>Module</th>
              <th>Details</th>
              <th>IP address</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {d?.rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td data-label="Time" className="whitespace-nowrap py-2">
                  {when(r.at)}
                </td>
                <td data-label="User">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{r.user}</span>
                    {r.role && rolePill(r.role)}
                  </div>
                </td>
                <td data-label="Action" className={/Failed|blocked|Deleted|Removed/.test(r.action) ? 'font-medium text-red-600' : ''}>
                  {r.action}
                </td>
                <td data-label="Module">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{r.module}</span>
                </td>
                <td data-label="Details" className="max-w-xs truncate text-slate-600" title={r.details}>
                  {r.details}
                </td>
                <td data-label="IP address" className="text-xs text-slate-500">
                  {r.ip}
                </td>
                <td>
                  <button className="rounded-md border border-slate-200 px-2 py-1 text-xs text-indigo-600 hover:bg-slate-50" onClick={() => setView(r)}>
                    View
                  </button>
                </td>
              </tr>
            ))}
            {!d && !err && (
              <tr>
                <td colSpan={7} className="py-3 text-slate-400">
                  Loading…
                </td>
              </tr>
            )}
            {d?.rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-3 text-slate-500">
                  Nothing matches. Activity is recorded from now on, so older work will not appear here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {d && d.pages > 1 && (
          <div className="mt-3 flex items-center justify-end gap-3 text-sm text-slate-600">
            <span>{d.total.toLocaleString()} entries</span>
            <button className={btn2} disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
              <ChevronLeft size={14} />
            </button>
            <span>
              Page {d.page} of {d.pages}
            </span>
            <button className={btn2} disabled={page >= d.pages} onClick={() => setPage(page + 1)} aria-label="Next page">
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
      {view && (
        <Modal title="Audit entry" onClose={() => setView(null)}>
          <dl className="space-y-2 text-sm">
            {[
              ['Time', when(view.at)],
              ['User', view.user],
              ['Role', view.role || '–'],
              ['Action', view.action],
              ['Module', view.module],
              ['Details', view.details || '–'],
              ['IP address', view.ip || '–'],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[6rem_1fr] gap-2">
                <dt className="text-slate-500">{k}</dt>
                <dd className="break-words font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </>
  )
}

// ============================ Testing & Deployment ============================
const dur = (s) => {
  const d = Math.floor(s / 86400),
    h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60)
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`
}
const badge = { healthy: 'bg-emerald-50 text-emerald-700', down: 'bg-red-50 text-red-600', off: 'bg-slate-100 text-slate-500' }
const badgeText = { healthy: 'Healthy', down: 'Down', off: 'Not set up' }
const runTone = (r) =>
  r.status !== 'completed'
    ? ['Running', 'bg-blue-50 text-blue-600']
    : r.conclusion === 'success'
      ? ['Success', 'bg-emerald-50 text-emerald-700']
      : ['Failed', 'bg-red-50 text-red-600']

export function AdminSystem() {
  const [d, error] = useAdminData('/admin/system', 10000)
  const ci = d?.ci,
    last = ci?.runs?.[0]
  const up = d?.services.filter((s) => s.state === 'healthy').length,
    counted = d?.services.filter((s) => s.state !== 'off').length
  const pct = d ? Math.round((up / (counted || 1)) * 100) : 0
  const m = d?.metrics
  return (
    <>
      <H title="Testing & deployment" sub="Test results, builds and live health of this server." />
      <LoadState data={d} error={error} />
      {d && (
        <div className="grid gap-4 xl:grid-cols-4">
          <div className={card}>
            <h2 className="mb-3 font-semibold">Test results</h2>
            {!ci.configured && <p className="text-sm text-slate-500">{ci.reason}</p>}
            {ci.configured && ci.error && <p className="text-sm text-amber-700">Could not reach GitHub: {ci.error}</p>}
            {last &&
              (() => {
                const [label, tone] = runTone(last)
                const ok = last.conclusion === 'success'
                return (
                  <>
                    <div className="flex items-center gap-3">
                      <span className={`grid h-12 w-12 place-items-center rounded-full ${tone}`}>
                        {last.status !== 'completed' ? <CircleDashed size={26} /> : ok ? <CircleCheck size={26} /> : <CircleX size={26} />}
                      </span>
                      <div>
                        <p className="text-lg font-bold">{last.status !== 'completed' ? 'Tests running' : ok ? 'All tests passed' : 'Tests failed'}</p>
                        <p className="text-xs text-slate-500">
                          Last run {when(last.at)} · {label}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 truncate text-sm text-slate-600" title={last.message}>
                      {last.message}
                    </p>
                    <a href={last.url} target="_blank" rel="noopener noreferrer" className={`${btn2} mt-3`}>
                      Open in GitHub <ExternalLink size={13} />
                    </a>
                  </>
                )
              })()}
            {ci.configured && !ci.error && !last && <p className="text-sm text-slate-500">No runs found yet.</p>}
            {ci.stale && <p className="mt-2 text-xs text-slate-400">Showing the last answer GitHub gave.</p>}
          </div>
          <div className={card}>
            <h2 className="mb-3 font-semibold">System health</h2>
            <div className="flex items-center gap-4">
              <div
                className="relative h-28 w-28 shrink-0 rounded-full"
                style={{ background: `conic-gradient(${pct === 100 ? '#10b981' : '#f59e0b'} ${pct * 3.6}deg, #e2e8f0 0)` }}
                role="img"
                aria-label={`${pct} percent of services are up`}
              >
                <div className="absolute inset-2.5 grid place-items-center rounded-full bg-white text-center">
                  <div>
                    <p className="text-xl font-bold">{pct}%</p>
                    <p className="text-[10px] text-slate-500">services up</p>
                  </div>
                </div>
              </div>
              <div className="text-sm">
                <p className="font-semibold">Uptime</p>
                <p className="text-slate-600">{dur(d.uptimeSeconds)}</p>
                <p className="mt-1 text-xs text-slate-400">since the server last started</p>
                <p className="mt-2 text-xs text-slate-500">
                  {d.onlineUsers} online now · {d.memoryMb} MB
                </p>
              </div>
            </div>
          </div>
          <div className={card}>
            <h2 className="mb-3 font-semibold">Services status</h2>
            <ul className="space-y-2 text-sm">
              {d.services.map((s) => (
                <li key={s.name} className="flex items-center gap-2">
                  <span className="min-w-0">
                    <span className="block font-medium">{s.name}</span>
                    <span className="block text-xs text-slate-500">{s.note}</span>
                  </span>
                  <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${badge[s.state]}`}>{badgeText[s.state]}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className={card}>
            <h2 className="mb-3 font-semibold">This deployment</h2>
            <dl className="space-y-1.5 text-sm">
              {[
                ['Version', d.version ? `v${d.version}` : '–'],
                ['Commit', d.commit || '–'],
                ['Branch', d.branch || '–'],
                ['Mode', d.env],
                ['Node', d.nodeVersion],
                ['Started', when(d.startedAt)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="truncate font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className={`${card} xl:col-span-2`}>
            <h2 className="mb-3 font-semibold">Recent builds {ci.repo && <span className="text-xs font-normal text-slate-400">· {ci.repo}</span>}</h2>
            {!ci.runs?.length && <Empty>{ci.configured ? 'No builds to show.' : 'Connect a repository to see its builds here.'}</Empty>}
            {ci.runs?.map((r) => {
              const [label, tone] = runTone(r)
              return (
                <div key={r.id} className="flex items-center gap-3 border-t border-slate-100 py-2 text-sm first:border-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium" title={r.message}>
                      {r.message || r.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {r.name} · {r.sha} · {when(r.at)}
                    </p>
                  </div>
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
                    {label}
                  </a>
                </div>
              )
            })}
          </div>
          <div className="rounded-xl bg-slate-900 p-4 text-slate-100 shadow-sm xl:col-span-2">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
              Live monitoring
            </h2>
            <div className="h-24">
              <ResponsiveContainer>
                <AreaChart data={m.series}>
                  <XAxis dataKey="minute" hide />
                  <YAxis hide domain={[0, 'dataMax + 1']} />
                  <Tooltip
                    contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }}
                    labelFormatter={(v) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    formatter={(v) => [v, 'requests']}
                  />
                  <Area dataKey="requests" stroke="#34d399" fill="#34d39933" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              {[
                ['API response', m.avgMs == null ? '–' : `${m.avgMs} ms`],
                ['Error rate', m.errorRate == null ? '–' : `${m.errorRate}%`],
                ['Requests / min', m.perMinute],
              ].map(([k, v]) => (
                <div key={k}>
                  <p className="text-xs text-slate-400">{k}</p>
                  <p className="text-xl font-bold">{v}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Last 15 minutes, counted by this server since it started. Refreshes every 10 seconds.</p>
          </div>
        </div>
      )}
    </>
  )
}
