import { Link, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { ArrowRight, FolderPlus } from 'lucide-react'
import { COLS } from '../store'

// The card at the bottom of the sidebar: a live read of one project. A ring fills to the share of finished tasks, a bar splits the
// tasks by stage, and the line under the name says what needs attention. It follows the project you have open, otherwise the one
// that most needs you (overdue first, then the nearest deadline).
const STAGE = { 'To Do': 'bg-slate-400', 'In Progress': 'bg-blue-500', Review: 'bg-amber-400', Done: 'bg-emerald-500' }
const R = 22
const C = 2 * Math.PI * R
const today = () => new Date().toLocaleDateString('en-CA') // yyyy-mm-dd in the person's own time zone
const short = (d) => new Date(`${d}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

function pick(projects, tasks, openId) {
  if (!projects.length) return null
  const t = today()
  const rank = (p) => {
    const open = tasks.filter((x) => x.project === p.id && x.col !== 'Done')
    if (!open.length) return [2, '']
    const dues = open.map((x) => x.due).filter(Boolean).sort()
    return [dues[0] && dues[0] < t ? 0 : 1, dues[0] || '9999']
  }
  const byNeed = [...projects].sort((a, b) => { const [ra, da] = rank(a), [rb, db] = rank(b); return ra - rb || da.localeCompare(db) })
  return projects.find((p) => p.id === openId) || byNeed[0]
}

export default function PromoCard() {
  const { pathname } = useLocation()
  const projects = useSelector((s) => s.projects); const tasks = useSelector((s) => s.tasks)
  const openId = pathname.match(/^\/projects\/([^/]+)/)?.[1]
  const p = pick(projects, tasks, openId)
  // shown only when the window is tall enough, so it never pushes the menu into a scroll
  const shell = 'mt-3 hidden shrink-0 flex-col rounded-2xl border border-indigo-400/25 bg-gradient-to-b from-indigo-500/25 to-violet-500/10 p-2.5 [@media(min-height:780px)]:flex'

  if (!p) {
    return (
      <aside aria-label="Tip" className={`${shell} items-center text-center`}>
        <span className="relative grid h-11 w-11 place-items-center rounded-full bg-indigo-500/20 text-indigo-300"><span className="pulse-ring absolute inset-0 rounded-full" /><FolderPlus size={20} /></span>
        <p className="mt-2 text-sm font-semibold leading-snug text-white">Start your first project</p>
        <Link to="/projects?new=1" className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-indigo-900/40 hover:brightness-110">New project<ArrowRight size={13} /></Link>
      </aside>
    )
  }

  const mine = tasks.filter((x) => x.project === p.id)
  const total = mine.length; const counts = COLS.map((c) => mine.filter((x) => x.col === c).length); const done = counts[COLS.indexOf('Done')]
  const pct = total ? Math.round((done / total) * 100) : 0
  const t = today(); const open = mine.filter((x) => x.col !== 'Done')
  const late = open.filter((x) => x.due && x.due < t).length
  const next = open.map((x) => x.due).filter((d) => d && d >= t).sort()[0]
  const note = late ? `${late} overdue` : !total ? 'No tasks yet' : !open.length ? 'All tasks done' : next ? `Next due ${short(next)}` : `${open.length} open`

  return (
    <aside aria-label="Tip" className={`${shell} text-left`}>
      {/* keyed on the numbers: when they change, the ring and bar draw again */}
      <div key={`${p.id}:${done}:${total}`} className="flex items-center gap-2.5">
        <div className="relative h-14 w-14 shrink-0" role="img" aria-label={`${pct}% of tasks done`}>
          <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90" aria-hidden>
            <circle cx="28" cy="28" r={R} fill="none" strokeWidth="5" className="stroke-indigo-400/20" />
            <circle cx="28" cy="28" r={R} fill="none" strokeWidth="5" strokeLinecap="round" className="ring-draw stroke-indigo-500" style={{ '--c': C, strokeDasharray: C, strokeDashoffset: C * (1 - pct / 100) }} />
          </svg>
          <span className={`absolute inset-0 grid place-items-center font-bold tabular-nums text-white ${pct === 100 ? 'text-[11px]' : 'text-[13px]'}`}>{pct}%</span>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold leading-tight text-white">{open.length > 0 && <i className="pulse-dot h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden />}<span className="truncate">{p.name}</span></p>
          <p className="mt-0.5 text-xs text-slate-400">{done} of {total} tasks done</p>
          <p className={`text-xs font-medium ${late ? 'text-red-500 dark:text-red-400' : 'text-slate-400'}`}>{note}</p>
        </div>
      </div>
      <div className="mt-2.5 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-indigo-400/15" role="img" aria-label={COLS.map((c, i) => `${counts[i]} ${c}`).join(', ')}>
        {counts.map((n, i) => n > 0 && <span key={COLS[i]} title={`${COLS[i]}: ${n}`} className={`seg-in h-full rounded-full ${STAGE[COLS[i]]}`} style={{ flexGrow: n, animationDelay: `${0.25 + i * 0.12}s` }} />)}
      </div>
      <Link to={`/projects/${p.id}`} className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-indigo-900/40 hover:brightness-110">Open project<ArrowRight size={13} /></Link>
    </aside>
  )
}
