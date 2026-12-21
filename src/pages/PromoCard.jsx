import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { ArrowUpRight, FolderPlus, Layers } from 'lucide-react'
import { COLS } from '../store'

// The card at the bottom of the sidebar: one project as a pipeline. Four stages (the real task columns) sit on a line, each with its
// task count; small packets keep travelling along the line while work is open, and the stage with the most work in flight pulses.
// It follows the project you have open, otherwise the one that most needs you (overdue first, then the nearest deadline).
const STAGES = [['To Do', 'To Do', 'bg-slate-400'], ['In Progress', 'Active', 'bg-blue-500'], ['Review', 'Review', 'bg-amber-400'], ['Done', 'Done', 'bg-emerald-500']]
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

// the percentage counts up to its value (no counting for people who asked for less motion)
function useCount(to) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(to); return undefined }
    let raf = 0; let t0 = null
    const step = (t) => { t0 ??= t; const k = Math.min(1, (t - t0) / 900); setV(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return v
}

function Pipeline({ counts, flowing }) {
  const busiest = counts.slice(0, 3).reduce((best, n, i) => (n > counts[best] ? i : best), 0)
  return (
    <div className="relative mt-3">
      <div className="grid grid-cols-4 text-center">
        {STAGES.map(([col, label, tone], i) => (
          <div key={col} title={`${col}: ${counts[i]}`} className="flex flex-col items-center gap-1">
            <span className="h-3.5 text-xs font-semibold leading-[14px] tabular-nums text-white">{counts[i]}</span>
            <span className="pk-node relative z-10 grid h-3.5 w-3.5 place-items-center" style={{ animationDelay: `${0.1 + i * 0.12}s` }}>
              {flowing && i === busiest && counts[i] > 0 && <span className={`pk-ping absolute inset-0 rounded-full ${tone}`} />}
              <span className={`h-3.5 w-3.5 rounded-full ${counts[i] > 0 ? `${tone} shadow-sm` : 'border-2 border-indigo-400/40 bg-white dark:bg-[#141a2a]'}`} />
            </span>
            <span className="text-[10px] leading-none text-slate-400">{label}</span>
          </div>
        ))}
      </div>
      {/* the line between the first and the last stage, drawn under the stages */}
      <div aria-hidden className="absolute left-[12.5%] right-[12.5%] top-[25px] h-0.5 -translate-y-1/2 rounded-full bg-indigo-400/25">
        {flowing && <>
          <span className="pk-flow absolute inset-0 rounded-full" />
          <i className="pk-packet" /><i className="pk-packet" style={{ animationDelay: '1.8s' }} />
        </>}
      </div>
    </div>
  )
}

export default function PromoCard() {
  const { pathname } = useLocation()
  const projects = useSelector((s) => s.projects); const tasks = useSelector((s) => s.tasks)
  const openId = pathname.match(/^\/projects\/([^/]+)/)?.[1]
  const p = pick(projects, tasks, openId)
  const mine = p ? tasks.filter((x) => x.project === p.id) : []
  const counts = COLS.map((c) => mine.filter((x) => x.col === c).length)
  const total = mine.length; const done = counts[COLS.indexOf('Done')]
  const pct = useCount(total ? Math.round((done / total) * 100) : 0)
  // shown only when the window is tall enough, so it never pushes the menu into a scroll
  const shell = 'group mt-3 hidden shrink-0 rounded-2xl border border-indigo-400/25 bg-gradient-to-b from-indigo-500/25 to-violet-500/10 p-3 transition-colors hover:border-indigo-400/55 [@media(min-height:740px)_and_(max-width:767px)]:block [@media(min-height:815px)_and_(min-width:768px)]:block'

  if (!p) {
    return (
      <aside aria-label="Tip" className={shell}>
        <Link to="/projects?new=1" className="block text-left">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-white"><FolderPlus size={16} /></span>
            <p className="min-w-0 flex-1 text-sm font-semibold leading-tight text-white">Start your first project</p>
            <ArrowUpRight size={15} className="shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </div>
          <Pipeline counts={[0, 0, 0, 0]} flowing />
          <p className="mt-2.5 text-xs text-slate-400">Add tasks and watch them move from To Do to Done.</p>
        </Link>
      </aside>
    )
  }

  const t = today(); const open = mine.filter((x) => x.col !== 'Done')
  const late = open.filter((x) => x.due && x.due < t).length
  const next = open.map((x) => x.due).filter((d) => d && d >= t).sort()[0]
  const [chip, tone] = open.length && p.due && p.due < t ? ['Past due', 'bg-red-500/15 text-red-600 dark:text-red-400']
    : late ? [`${late} overdue`, 'bg-red-500/15 text-red-600 dark:text-red-400']
      : !total ? ['No tasks yet', 'bg-slate-500/15 text-slate-500']
        : !open.length ? ['All done', 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400']
          : next ? [`Next ${short(next)}`, 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300']
            : [`${open.length} open`, 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300']

  return (
    <aside aria-label="Tip" className={shell}>
      <Link to={`/projects/${p.id}`} aria-label={`${p.name}: ${done} of ${total} tasks done. Open project`} className="block text-left">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-sm"><Layers size={16} /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-tight text-white">{p.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-none text-slate-400">{open.length > 0 && <i className="pulse-dot h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />}{open.length > 0 ? 'In progress' : total ? 'Complete' : 'Planning'}</p>
          </div>
          <ArrowUpRight size={15} className="shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </div>
        {/* keyed on the numbers: when a task moves, the stages draw in again */}
        <Pipeline key={`${p.id}:${counts.join('-')}`} counts={counts} flowing={open.length > 0} />
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <p className="shrink-0 whitespace-nowrap text-xs text-slate-400"><span className="text-base font-bold tabular-nums text-white">{pct}%</span> done</p>
          <span className={`min-w-0 truncate rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{chip}</span>
        </div>
      </Link>
    </aside>
  )
}
