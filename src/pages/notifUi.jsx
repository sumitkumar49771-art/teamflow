import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Bell, Check, CheckCheck, ChevronRight, CheckCircle2, MessageSquare, FolderClock, Users, TriangleAlert, Zap, Info } from 'lucide-react'
import { markRead, markAllRead } from '../store'
import { fmt, useLeaving } from '../ui'

// The six kinds of notification the server sends (plus "system"). `tone` colours the small icon in the bell menu; the full page uses `solid` + `chip`.
export const TYPES = {
  task: {
    label: 'Task',
    title: 'Task Update',
    icon: CheckCircle2,
    tone: 'bg-indigo-100 text-indigo-600',
    solid: 'from-indigo-500 to-violet-600 shadow-violet-500/40',
    chip: 'bg-violet-500/15 text-violet-600 dark:text-violet-300',
  },
  team: {
    label: 'Team',
    title: 'Team Update',
    icon: Users,
    tone: 'bg-emerald-100 text-emerald-600',
    solid: 'from-green-500 to-emerald-600 shadow-emerald-500/40',
    chip: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
  },
  risk: {
    label: 'Risk',
    title: 'Project Risk Alert',
    icon: TriangleAlert,
    tone: 'bg-amber-100 text-amber-600',
    solid: 'from-orange-400 to-orange-600 shadow-orange-500/40',
    chip: 'bg-orange-500/15 text-orange-600 dark:text-orange-300',
  },
  project: {
    label: 'Project',
    title: 'Project Update',
    icon: FolderClock,
    tone: 'bg-sky-100 text-sky-600',
    solid: 'from-blue-500 to-blue-700 shadow-blue-500/40',
    chip: 'bg-blue-500/15 text-blue-600 dark:text-blue-300',
  },
  automation: {
    label: 'Automation',
    title: 'Automation Executed',
    icon: Zap,
    tone: 'bg-teal-100 text-teal-600',
    solid: 'from-teal-400 to-emerald-500 shadow-teal-500/40',
    chip: 'bg-teal-500/15 text-teal-600 dark:text-teal-300',
  },
  chat: {
    label: 'Chat',
    title: 'New Message',
    icon: MessageSquare,
    tone: 'bg-fuchsia-100 text-fuchsia-600',
    solid: 'from-purple-500 to-fuchsia-600 shadow-fuchsia-500/40',
    chip: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300',
  },
  system: {
    label: 'System',
    title: 'System Alert',
    icon: Info,
    tone: 'bg-slate-100 text-slate-500',
    solid: 'from-slate-500 to-slate-700 shadow-slate-500/30',
    chip: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
  },
}
// Rows saved before types existed come back as "system": work out the real kind (and a title) from what they say
const LEGACY = [
  [/^Automation "/i, 'automation', 'Automation Executed'], // rows saved before types existed
  [/assigned you/i, 'task', 'Task Assigned'],
  [/marked done/i, 'task', 'Task Completed'],
  [/commented/i, 'task', 'New Comment'],
  [/sent you a message|new messages|mentioned you/i, 'chat', 'New Message'],
  [/new project/i, 'project', 'New Project'],
  [/added to the/i, 'team', 'Added to Team'],
]
export const typeOf = (n) => {
  if (n.type && n.type !== 'system') return n.type
  return LEGACY.find(([re]) => re.test(n.text))?.[1] || 'system'
}
export const titleOf = (n) => n.title || LEGACY.find(([re]) => re.test(n.text))?.[2] || TYPES[typeOf(n)].title
export const kind = (n) => {
  const t = TYPES[typeOf(n)]
  return { label: t.label, icon: t.icon, tone: t.tone }
}

// where a click should take the person; task notifications open that exact task (even if it's someone else's)
export const target = (n) => {
  const title = n.text.match(/"([^"]+)"/)?.[1]
  if ((n.link || '').startsWith('/tasks') && title) return `/tasks?q=${encodeURIComponent(title)}&all=1`
  return n.link || '/notifications'
}

export const ago = (d) => {
  const m = Math.floor((Date.now() - new Date(d)) / 60000)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.floor(m / 60)} hr ago`
  if (m < 2880) return 'Yesterday'
  return fmt(d)
}
export const dayLabel = (d) => {
  const a = new Date(d)
  const b = new Date()
  a.setHours(0, 0, 0, 0)
  b.setHours(0, 0, 0, 0)
  const diff = Math.round((b - a) / 864e5)
  return diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : diff < 7 ? 'This week' : 'Earlier'
}

const Text = ({ text }) =>
  text.split(/("[^"]+")/).map((p, i) =>
    /^"[^"]+"$/.test(p) ? (
      <b key={i} className="font-semibold text-slate-900">
        “{p.slice(1, -1)}”
      </b>
    ) : (
      p
    )
  )

export function NotifRow({ n, onDone }) {
  const dispatch = useDispatch()
  const nav = useNavigate()
  const k = kind(n)
  const open = () => {
    if (!n.read) dispatch(markRead(n.id))
    onDone?.()
    nav(target(n))
  }
  return (
    <div
      className={`row-in group relative flex items-start gap-3 px-4 py-3.5 transition-colors ${n.read ? 'hover:bg-slate-50' : 'bg-indigo-50/60 hover:bg-indigo-50'}`}
    >
      {!n.read && <i className="absolute inset-y-3 left-0 w-[3px] rounded-r bg-indigo-500" />}
      <button
        type="button"
        onClick={open}
        className="flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${k.tone}`}>
          <k.icon size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-sm leading-snug ${n.read ? 'text-slate-500' : 'text-slate-700'}`}>
            <Text text={n.text} />
          </span>
          <span className="mt-1 flex items-center gap-2 text-xs text-slate-400">
            <span>{ago(n.time)}</span>
            <span className="rounded bg-slate-100 px-1.5 py-px text-[10px] font-medium text-slate-500">{k.label}</span>
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1 self-center">
        {!n.read && (
          <button
            type="button"
            title="Mark as read"
            onClick={() => dispatch(markRead(n.id))}
            className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 opacity-0 transition hover:bg-white hover:text-indigo-600 focus:opacity-100 group-hover:opacity-100"
          >
            <Check size={14} />
          </button>
        )}
        <ChevronRight size={16} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
      </div>
    </div>
  )
}

export function NotificationBell() {
  const dispatch = useDispatch()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const items = useSelector((s) => s.notifications.items)
  const unread = items.filter((n) => !n.read).length
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const [shown, leaving] = useLeaving(open ? true : null, 140) // keeps the panel mounted while it fades out
  useEffect(() => {
    setOpen(false)
  }, [pathname])
  useEffect(() => {
    if (!open) return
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
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        aria-expanded={open}
        className={`relative grid h-9 w-9 place-items-center rounded-lg transition ${open ? 'bg-indigo-50 text-indigo-600' : 'text-slate-600 hover:bg-slate-100'}`}
      >
        <Bell size={18} />
        {unread > 0 && (
          <b className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-red-500 px-1 text-[10px] leading-[18px] text-white ring-2 ring-[#f6f7fb]">
            {unread > 99 ? '99+' : unread}
          </b>
        )}
      </button>
      {shown && (
        <div
          className={`menu-pop ${leaving ? 'is-leaving pointer-events-none' : ''} fixed inset-x-3 top-16 z-50 overflow-hidden rounded-2xl bg-white shadow-2xl shadow-slate-900/15 ring-1 ring-slate-200 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[390px]`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold">
              Notifications {unread > 0 && <span className="ml-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] text-indigo-600">{unread} new</span>}
            </p>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => dispatch(markAllRead())}
                className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 && (
              <div className="px-4 py-10 text-center text-sm text-slate-400">
                <Bell size={24} className="mx-auto mb-2 text-slate-300" />
                You're all caught up.
              </div>
            )}
            {items.slice(0, 6).map((n) => (
              <NotifRow key={n.id} n={n} onDone={() => setOpen(false)} />
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              nav('/notifications')
            }}
            className="block w-full border-t border-slate-100 bg-slate-50/70 py-2.5 text-center text-xs font-medium text-indigo-600 hover:bg-slate-50"
          >
            View all notifications
          </button>
        </div>
      )}
    </div>
  )
}
