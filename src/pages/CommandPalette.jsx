import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  Search,
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Users,
  MessageSquare,
  Bell,
  BarChart3,
  Settings,
  Plus,
  Sparkles,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  CircleCheck,
  User,
} from 'lucide-react'
import { useMe, addTask } from '../store'
import { today, Avatar } from '../ui'

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '')
// optional first text; the header search passes what you typed (onClick handlers pass an event, which is ignored)
export const openPalette = (q) => window.dispatchEvent(new CustomEvent('tf:palette', { detail: { q: typeof q === 'string' ? q : '' } }))

const PAGES = [
  ['/', 'Dashboard', 'Overview of everything', LayoutDashboard],
  ['/projects', 'Projects', 'All your projects', FolderKanban],
  ['/tasks', 'My Tasks', 'Kanban board', CheckSquare],
  ['/team', 'Team', 'Members and workload', Users],
  ['/chat', 'Chat', 'Talk with your team', MessageSquare],
  ['/notifications', 'Notifications', 'Updates and alerts', Bell],
  ['/analytics', 'Analytics', 'Progress and insights', BarChart3],
  ['/settings', 'Settings', 'Profile and account', Settings],
]

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function Mark({ text = '', terms }) {
  if (!terms.length) return text
  const parts = text.split(new RegExp(`(${terms.map(esc).join('|')})`, 'ig'))
  return parts.map((p, i) =>
    i % 2 ? (
      <mark key={i} className="bg-transparent text-indigo-600 font-semibold">
        {p}
      </mark>
    ) : (
      p
    )
  )
}

// every typed word must appear somewhere in the text; earlier/prefix matches rank higher
const score = (text, terms) => {
  const t = text.toLowerCase()
  let s = 0
  for (const w of terms) {
    const i = t.indexOf(w)
    if (i < 0) return -1
    s += i === 0 ? 3 : t[i - 1] === ' ' ? 2 : 1
  }
  return s
}

const css = `
@keyframes cp-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes cp-pop { from { opacity: 0; transform: translateY(-12px) scale(.97) } to { opacity: 1; transform: none } }
.cp-backdrop { animation: cp-fade .15s ease-out }
.cp-panel { animation: cp-pop .2s cubic-bezier(.2,.9,.3,1.2) }
@media (prefers-reduced-motion: reduce) { .cp-backdrop, .cp-panel { animation: none } }
`

export default function CommandPalette() {
  const nav = useNavigate()
  const dispatch = useDispatch()
  const me = useMe()
  const tasks = useSelector((s) => s.tasks)
  const projects = useSelector((s) => s.projects)
  const team = useSelector((s) => s.team)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const first = useRef('')

  const close = useCallback(() => setOpen(false), [])
  const go = useCallback(
    (to) => {
      setOpen(false)
      nav(to)
    },
    [nav]
  )

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    const onOpen = (e) => {
      first.current = e.detail?.q || ''
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('tf:palette', onOpen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('tf:palette', onOpen)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setQ(first.current)
      first.current = ''
      setActive(0)
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [open])
  useEffect(() => {
    setActive(0)
  }, [q])

  const items = useMemo(() => {
    const text = q.trim()
    const terms = text.toLowerCase().split(/\s+/).filter(Boolean)
    const out = []
    const add = (group, list) => list.forEach((i) => out.push({ group, ...i }))
    const rank = (list, key, cap) =>
      (terms.length
        ? list
            .map((x) => [score(key(x), terms), x])
            .filter(([s]) => s >= 0)
            .sort((a, b) => b[0] - a[0])
            .map(([, x]) => x)
        : list
      ).slice(0, cap)

    const actions = []
    if (text) {
      actions.push({
        id: 'create-task',
        label: `Create task “${text}”`,
        sub: 'Added to To Do, assigned to you, due today',
        icon: Sparkles,
        accent: true,
        run: () => {
          dispatch(
            addTask({
              title: text,
              project: projects.find((p) => p.owner === me.id || p.members.some((m) => m.id === me.id))?.id || '',
              assignee: me.id,
              priority: 'Medium',
              due: today(),
              col: 'To Do',
            })
          )
          go(`/tasks?q=${encodeURIComponent(text)}`)
        },
      })
    }
    const newProject = { id: 'new-project', label: 'New project', sub: 'Start a fresh project', icon: Plus, run: () => go('/projects?new=1') }
    if (!terms.length || score('new project create', terms) >= 0) actions.push(newProject)
    add('Quick actions', actions)

    add(
      'Pages',
      rank(
        PAGES.map(([to, label, sub, icon]) => ({ id: to, label, sub, icon, run: () => go(to) })),
        (x) => x.label,
        terms.length ? 4 : 8
      )
    )

    const pool = terms.length ? tasks : tasks.filter((t) => t.assignee === me.id && t.col !== 'Done')
    add(
      'Tasks',
      rank(
        pool.map((t) => {
          const p = projects.find((x) => x.id === t.project)
          const who = team.find((m) => m.id === t.assignee)
          return {
            id: `t-${t.id}`,
            label: t.title,
            sub: [t.col, p?.name, who && who.id !== me.id ? who.name : null].filter(Boolean).join(' · '),
            icon: t.col === 'Done' ? CircleCheck : CheckSquare,
            run: () => go(`/tasks?q=${encodeURIComponent(t.title)}&all=1`),
            key: `${t.title} ${p?.name || ''}`,
          }
        }),
        (x) => x.key,
        6
      )
    )

    add(
      'Projects',
      rank(
        projects.map((p) => ({ id: `p-${p.id}`, label: p.name, sub: p.status, icon: FolderKanban, run: () => go('/projects'), key: `${p.name} ${p.status}` })),
        (x) => x.key,
        4
      )
    )
    add(
      'People',
      rank(
        team.map((m) => ({ id: `m-${m.id}`, label: m.name, sub: m.email, avatar: m.name, icon: User, run: () => go('/team'), key: `${m.name} ${m.email}` })),
        (x) => x.key,
        4
      )
    )
    return out
  }, [q, tasks, projects, team, me, go, dispatch])

  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  if (!open) return null
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (items.length ? (a + 1) % items.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (items.length ? (a - 1 + items.length) % items.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      items[active]?.run()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      close()
    }
  }

  return (
    <div className="cp-backdrop fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-sm flex items-start justify-center px-3 pt-[12vh]" onMouseDown={close}>
      <style>{css}</style>
      <div
        role="dialog"
        aria-label="Command palette"
        onKeyDown={onKeyDown}
        onMouseDown={(e) => e.stopPropagation()}
        className="cp-panel w-full max-w-xl bg-white/95 rounded-2xl shadow-2xl shadow-indigo-900/20 ring-1 ring-slate-200 overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 border-b border-slate-100">
          <Search size={18} className="text-indigo-500 shrink-0" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tasks, projects, people… or type to create a task"
            className="flex-1 py-4 text-sm outline-none bg-transparent placeholder:text-slate-400"
          />
          <kbd className="text-[10px] text-slate-400 border border-slate-200 rounded px-1.5 py-0.5">ESC</kbd>
        </div>

        <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
          {items.length === 0 && <p className="text-center text-sm text-slate-400 py-10">No results for “{q}”</p>}
          {items.map((it, i) => (
            <div key={it.id}>
              {(i === 0 || items[i - 1].group !== it.group) && (
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 px-3 pt-2 pb-1">{it.group}</p>
              )}
              <button
                data-i={i}
                onMouseMove={() => setActive(i)}
                onClick={it.run}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${i === active ? 'bg-indigo-50' : ''}`}
              >
                {it.avatar ? (
                  <Avatar name={it.avatar} size={30} />
                ) : (
                  <span
                    className={`h-[30px] w-[30px] rounded-lg grid place-items-center shrink-0 ${it.accent ? 'bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white' : i === active ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-500'}`}
                  >
                    <it.icon size={15} />
                  </span>
                )}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-slate-800 truncate">
                    <Mark text={it.label} terms={it.accent ? [] : terms} />
                  </span>
                  {it.sub && <span className="block text-xs text-slate-400 truncate">{it.sub}</span>}
                </span>
                {i === active && <CornerDownLeft size={14} className="text-indigo-400 shrink-0" />}
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-4 px-4 py-2.5 border-t border-slate-100 bg-slate-50/80 text-[11px] text-slate-400">
          <span className="flex items-center gap-1">
            <ArrowUp size={11} />
            <ArrowDown size={11} /> navigate
          </span>
          <span className="flex items-center gap-1">
            <CornerDownLeft size={11} /> select
          </span>
          <span className="ml-auto hidden sm:block">{isMac ? '⌘' : 'Ctrl'} K to toggle</span>
        </div>
      </div>
    </div>
  )
}
