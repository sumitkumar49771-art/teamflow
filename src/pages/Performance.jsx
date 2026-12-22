import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { CheckCircle2, AlertTriangle, Info, Sparkles, Target, Clock3, Flame, FolderCheck, Loader2, RefreshCw } from 'lucide-react'
import { api } from '../api'
import { moveTask } from '../store'
import { Avatar, Modal, Skeleton, Num, fmt, today } from '../ui'

// ---- data hook: loads once, reloads when `deps` change and every `poll` ms --------------
export function useApi(path, deps = [], poll = 0) {
  const [data, setData] = useState(null)
  useEffect(() => {
    let live = true
    const load = () =>
      api
        .get(path)
        .then((r) => live && setData(r.data))
        .catch(() => {})
    load()
    const t = poll
      ? setInterval(() => {
          if (!document.hidden) load()
        }, poll)
      : null // no refreshing while the tab is in the background
    return () => {
      live = false
      if (t) clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, poll, ...deps])
  return data
}

export const ago = (d) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 6e4))
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  if (m < 1440) return `${Math.round(m / 60)}h ago`
  return `${Math.round(m / 1440)}d ago`
}

const tones = {
  great: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  good: 'bg-sky-50 text-sky-700 ring-sky-200',
  fair: 'bg-amber-50 text-amber-700 ring-amber-200',
  low: 'bg-red-50 text-red-600 ring-red-200',
  idle: 'bg-slate-100 text-slate-500 ring-slate-200',
}
const barTone = { great: '#10b981', good: '#0ea5e9', fair: '#f59e0b', low: '#ef4444', idle: '#cbd5e1' }
export const Pill = ({ v }) => <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${tones[v.key]}`}>{v.label}</span>

export function Ring({ value, size = 72, stroke = 7, track = 'rgba(148,163,184,.25)', color = '#f59e0b', children }) {
  const r = (size - stroke) / 2,
    c = 2 * Math.PI * r
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const f = requestAnimationFrame(() => setShown(value))
    return () => cancelAnimationFrame(f)
  }, [value])
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${value}% complete`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - shown / 100)}
          style={{ transition: 'stroke-dashoffset .9s cubic-bezier(.22,1,.36,1)' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

const Bar = ({ value, color }) => {
  const [w, setW] = useState(0)
  useEffect(() => {
    const f = requestAnimationFrame(() => setW(value))
    return () => cancelAnimationFrame(f)
  }, [value])
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${w}%`, background: color }} />
    </div>
  )
}

// ---- automatic analysis list --------------------------------------------------------
const insightIcon = { good: [CheckCircle2, 'text-emerald-500'], warn: [AlertTriangle, 'text-amber-500'], info: [Info, 'text-sky-500'] }
export function InsightList({ items, empty = 'Not enough data yet.' }) {
  if (!items?.length) return <p className="py-4 text-center text-sm text-slate-400">{empty}</p>
  return (
    <ul className="flex flex-col gap-3">
      {items.map((i, k) => {
        const [Icon, cls] = insightIcon[i.tone] || insightIcon.info
        return (
          <li key={k} className="flex gap-2.5 text-sm leading-snug text-slate-700">
            <Icon size={17} className={`mt-0.5 shrink-0 ${cls}`} />
            <span>{i.text}</span>
          </li>
        )
      })}
    </ul>
  )
}
export const AutoAnalysis = ({ items }) => (
  <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5">
    <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
      <Sparkles size={16} className="text-amber-500" /> Auto analysis
    </h2>
    <p className="mb-4 text-xs text-slate-400">Generated from live task data. Updates by itself.</p>
    <InsightList items={items} empty="Create and assign tasks to see the analysis." />
  </section>
)

// ---- per-member detail --------------------------------------------------------------
const Stat = ({ icon: Icon, label, value }) => (
  <div className="rounded-xl bg-slate-50 p-3">
    <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
      <Icon size={13} />
      {label}
    </p>
    <p className="mt-0.5 text-lg font-bold">{value}</p>
  </div>
)
export function ProjectBreakdown({ rows }) {
  if (!rows?.length) return <p className="text-sm text-slate-400">No tasks assigned yet.</p>
  return (
    <div className="flex flex-col gap-3">
      {rows.map((g) => (
        <div key={g.id}>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="truncate font-medium">{g.name}</span>
            <span className="shrink-0 text-xs text-slate-400">
              {g.done}/{g.total} done · <b className="text-slate-700">{g.rate}%</b>
            </span>
          </div>
          <Bar value={g.rate} color="linear-gradient(90deg,#f59e0b,#ea580c)" />
        </div>
      ))}
    </div>
  )
}
function MemberModal({ m, onClose }) {
  return (
    <Modal title={m.name} onClose={onClose}>
      <div className="mb-4 flex items-center gap-4">
        <Ring value={m.completionRate} size={84} stroke={8}>
          <span className="text-xl font-bold">
            <Num value={m.completionRate} />%
          </span>
        </Ring>
        <div className="min-w-0">
          <Pill v={m.verdict} />
          <p className="mt-1.5 truncate text-xs text-slate-500">{m.email}</p>
          <p className="text-xs text-slate-500">
            {m.done} of {m.assigned} assigned tasks completed
          </p>
        </div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-2">
        <Stat icon={Target} label="Completed" value={m.done} />
        <Stat icon={Clock3} label="Open" value={m.open} />
        <Stat icon={Flame} label="Overdue" value={m.overdue} />
        <Stat icon={CheckCircle2} label="On-time delivery" value={m.onTimeRate === null ? '–' : `${m.onTimeRate}%`} />
        <Stat icon={Sparkles} label="Done in last 7 days" value={m.last7} />
        <Stat icon={FolderCheck} label="Projects finished" value={`${m.projectsDone}/${m.projectsTotal}`} />
      </div>
      <h4 className="mb-2 text-sm font-semibold">Progress by project</h4>
      <ProjectBreakdown rows={m.byProject} />
      <p className="mt-4 text-xs text-slate-400">
        {m.avgDays !== null ? `Average time to finish a task: ${m.avgDays} days. ` : ''}
        {m.lastDoneAt ? `Last completed ${ago(m.lastDoneAt)}.` : 'Nothing completed yet.'}
      </p>
    </Modal>
  )
}

// ---- admin leaderboard --------------------------------------------------------------
const sorts = {
  done: ['Most completed', (a, b) => b.done - a.done || b.completionRate - a.completionRate],
  rate: ['Highest %', (a, b) => b.completionRate - a.completionRate || b.done - a.done],
  overdue: ['Most overdue', (a, b) => b.overdue - a.overdue || a.completionRate - b.completionRate],
}
export function TeamPerformance({ rows }) {
  const [by, setBy] = useState('done')
  const [open, setOpen] = useState(null)
  const list = [...(rows || [])].sort(sorts[by][1])
  const sel = list.find((m) => m.id === open)
  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Team performance</h2>
          <p className="text-xs text-slate-400">Who finished how much. Click a person for the project-wise breakdown.</p>
        </div>
        <select
          value={by}
          onChange={(e) => setBy(e.target.value)}
          aria-label="Sort members"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-amber-400"
        >
          {Object.entries(sorts).map(([k, [l]]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      {list.length === 0 && <p className="py-6 text-center text-sm text-slate-400">No members yet.</p>}
      <ul className="divide-y divide-slate-100">
        {list.map((m, i) => (
          <li key={m.id} className="anim-rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms`, animationFillMode: 'backwards' }}>
            <button
              onClick={() => setOpen(m.id)}
              className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 rounded-lg px-2 py-3 text-left transition hover:bg-amber-50/50 focus-visible:outline-2 focus-visible:outline-amber-500 md:grid-cols-[auto_minmax(0,1.1fr)_minmax(0,1.4fr)_7.5rem]"
            >
              <span className="relative">
                <Avatar name={m.name} size={38} />
                {by === 'done' && i === 0 && m.done > 0 && (
                  <span className="absolute -right-1 -top-1 text-sm" title="Top performer">
                    🏆
                  </span>
                )}
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <b className="truncate text-sm">{m.name}</b>
                  {m.access === 'admin' && <span className="rounded bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-700">Admin</span>}
                </span>
                <span className="block truncate text-xs text-slate-400">{m.email}</span>
              </span>
              <span className="justify-self-end whitespace-nowrap md:order-last">
                <Pill v={m.verdict} />
              </span>
              <span className="col-span-3 md:col-span-1 md:col-start-3 md:row-start-1">
                <span className="flex items-center gap-3">
                  <Bar value={m.completionRate} color={barTone[m.verdict.key]} />
                  <b className="w-10 text-right text-sm tabular-nums">
                    <Num value={m.completionRate} />%
                  </b>
                </span>
                <span className="mt-1 flex gap-3 text-[11px] text-slate-400">
                  <span>
                    <b className="text-slate-600">{m.done}</b>/{m.assigned} done
                  </span>
                  <span>{m.open} open</span>
                  {m.overdue > 0 && <span className="font-medium text-red-500">{m.overdue} overdue</span>}
                  {m.onTimeRate !== null && <span>{m.onTimeRate}% on time</span>}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {sel && <MemberModal m={sel} onClose={() => setOpen(null)} />}
    </section>
  )
}
// self-fetching version for pages that don't already load the summary
export function TeamPerformancePanel() {
  const tasks = useSelector((s) => s.tasks)
  const s = useApi('/analytics/summary', [tasks], 30000)
  return (
    <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <TeamPerformance rows={s?.performance} />
      <AutoAnalysis items={s?.insights} />
    </div>
  )
}

export function RecentDone({ items }) {
  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5">
      <h2 className="mb-1 text-sm font-semibold">Recently completed</h2>
      <p className="mb-3 text-xs text-slate-400">Latest finished tasks across the workspace</p>
      {!items?.length && <p className="py-4 text-center text-sm text-slate-400">Nothing completed yet.</p>}
      <ul className="flex flex-col gap-3">
        {items?.map((t) => (
          <li key={t.id} className="flex items-start gap-2.5 text-sm">
            {t.by ? (
              <Avatar name={t.by} size={28} />
            ) : (
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-xs text-slate-400">?</span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate">
                <b>{t.by || 'Unassigned'}</b> finished <span className="text-slate-700">{t.title}</span>
              </span>
              <span className="block truncate text-xs text-slate-400">
                {t.project || 'No project'} · {ago(t.at)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---- member's own progress: stats, a ranked "plan my day" list, and one-click "mark done" ----
const DoneBtn = ({ onClick }) => (
  <button
    onClick={onClick}
    className="shrink-0 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white transition hover:bg-emerald-700 active:scale-95"
  >
    Mark done
  </button>
)

function Plan({ plan, onDone, onRefresh, busy }) {
  return (
    <div className="anim-rise mt-4 border-t border-slate-100 pt-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <Sparkles size={14} className="text-indigo-500" /> Your plan for today
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-600">{plan.mode === 'ai' ? 'AI' : 'Smart order'}</span>
        </p>
        <button onClick={onRefresh} disabled={busy} aria-label="Refresh plan" className="rounded p-1 text-slate-400 transition hover:text-slate-600">
          <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
        </button>
      </div>
      {plan.tip && <p className="mb-2 text-xs text-slate-500">{plan.tip}</p>}
      {plan.items.length === 0 ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-3 text-center text-sm text-emerald-700">All done for now. Great job!</p>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {plan.items.map((t, i) => (
            <li key={t.id} className="anim-rise flex items-center gap-2.5 rounded-lg bg-slate-50 px-2.5 py-2">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-600">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{t.title}</span>
                <span className="block text-[11px] leading-snug text-slate-400">{t.why}</span>
              </span>
              <DoneBtn onClick={() => onDone(t.id)} />
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export function MyProgress({ me }) {
  const dispatch = useDispatch()
  const tasks = useSelector((s) => s.tasks)
  const p = useApi('/analytics/me', [tasks], 60000)
  const [plan, setPlan] = useState(null)
  const [busy, setBusy] = useState(false)
  const open = tasks
    .filter((t) => t.assignee === me.id && t.col !== 'Done')
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
    .slice(0, 5)
  const m = p?.me
  const finish = (id) => dispatch(moveTask({ id, col: 'Done' }))
  const makePlan = async () => {
    setBusy(true)
    try {
      const { data } = await api.post('/ai/my-plan')
      setPlan({ mode: data.mode, tip: data.tip, items: data.plan })
    } catch (e) {
      dispatch({ type: 'ui/notify', payload: e.response?.data?.message || 'Could not build a plan right now.' })
    } finally {
      setBusy(false)
    }
  }
  const items = plan?.items.filter((t) => tasks.find((x) => x.id === t.id)?.col !== 'Done') || []
  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Target size={16} className="text-indigo-500" /> My progress
          </h2>
          <p className="text-xs text-slate-400">Your own completed work, counted automatically</p>
        </div>
        {!plan && open.length > 0 && (
          <button
            onClick={makePlan}
            disabled={busy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-600 transition hover:bg-indigo-100 disabled:opacity-60"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            {busy ? 'Planning…' : 'Plan my day'}
          </button>
        )}
      </div>
      {!m ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <div className="flex items-center gap-4">
            <Skeleton className="h-[84px] w-[84px] !rounded-full" />
            <div className="grid flex-1 grid-cols-3 gap-2">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          </div>
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center gap-4">
            <Ring value={m.completionRate} size={84} stroke={8} color="#6366f1">
              <span className="text-xl font-bold">
                <Num value={m.completionRate} />%
              </span>
            </Ring>
            <div className="grid flex-1 grid-cols-3 gap-2 text-center">
              {[
                ['Done', m.done],
                ['Open', m.open],
                ['Overdue', m.overdue],
              ].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-slate-50 py-2">
                  <p className={`text-lg font-bold leading-none ${l === 'Overdue' && v ? 'text-red-500' : ''}`}>
                    <Num value={v} />
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{l}</p>
                </div>
              ))}
            </div>
          </div>
          {m.projectsTotal > 0 && (
            <p className="mb-3 flex items-center gap-1.5 text-xs text-slate-500">
              <FolderCheck size={14} className="text-indigo-500" /> Projects fully finished:{' '}
              <b className="text-slate-700">
                {m.projectsDone} of {m.projectsTotal}
              </b>
            </p>
          )}
          <InsightList items={p.insights} />
          {plan ? (
            <Plan plan={{ ...plan, items }} onDone={finish} onRefresh={makePlan} busy={busy} />
          ) : (
            open.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-medium text-slate-500">Finished something? Mark it done:</p>
                <ul className="flex flex-col gap-1.5">
                  {open.map((t) => (
                    <li key={t.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      {t.due && <span className={`shrink-0 text-[11px] ${t.due < today() ? 'font-medium text-red-500' : 'text-slate-400'}`}>{fmt(t.due)}</span>}
                      <DoneBtn onClick={() => finish(t.id)} />
                    </li>
                  ))}
                </ul>
              </div>
            )
          )}
        </>
      )}
    </section>
  )
}
