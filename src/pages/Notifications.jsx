import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Bell, BellRing, Check, CheckCheck, EllipsisVertical, Filter, Search, Settings, Trash2, X, Zap, BarChart3, ArrowRight } from 'lucide-react'
import { markRead, markAllRead, clearNotifications, deleteNotification, loadNotifPrefs, saveNotifPrefs } from '../store'
import { ask, Modal } from '../ui'
import { TYPES, typeOf, titleOf, target, ago, dayLabel } from './notifUi'

// the tabs / filter radios: each one is a set of notification types
const VIEWS = [
  { key: 'all', tab: 'All', radio: 'All Notifications' },
  { key: 'unread', tab: 'Unread', radio: 'Unread Only' },
  { key: 'team', tab: 'Team', radio: 'Team Activity', types: ['team', 'chat'] },
  { key: 'projects', tab: 'Projects', radio: 'Project Updates', types: ['task', 'project', 'risk'] },
  { key: 'system', tab: 'System', radio: 'System Alerts', types: ['automation', 'system'] },
]
const inView = (n, v) => (v.key === 'all' ? true : v.key === 'unread' ? !n.read : v.types.includes(typeOf(n)))
const dotTone = {
  task: 'bg-violet-500',
  team: 'bg-emerald-500',
  risk: 'bg-orange-500',
  project: 'bg-blue-500',
  automation: 'bg-teal-500',
  chat: 'bg-fuchsia-500',
  system: 'bg-slate-400',
}

const Quoted = ({ text }) =>
  text.split(/("[^"]+")/).map((p, i) =>
    /^"[^"]+"$/.test(p) ? (
      <b key={i} className="font-semibold text-pj-fg">
        “{p.slice(1, -1)}”
      </b>
    ) : (
      p
    )
  )

function RowMenu({ n, onClose }) {
  const dispatch = useDispatch()
  const box = useRef(null)
  useEffect(() => {
    const down = (e) => {
      if (box.current && !box.current.contains(e.target)) onClose()
    }
    const key = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])
  const item = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-pj-fg2 hover:bg-pj-soft2'
  return (
    <div
      ref={box}
      role="menu"
      className="menu-pop absolute right-0 top-full z-30 mt-1 w-44 rounded-xl border border-pj-line bg-pj-card p-1.5 shadow-2xl shadow-slate-400/40 dark:shadow-black/50"
    >
      {!n.read && (
        <button
          role="menuitem"
          className={item}
          onClick={() => {
            dispatch(markRead(n.id))
            onClose()
          }}
        >
          <Check size={15} /> Mark as read
        </button>
      )}
      <button
        role="menuitem"
        className={`${item} text-red-500 hover:text-red-500`}
        onClick={() => {
          dispatch(deleteNotification(n.id))
          onClose()
        }}
      >
        <Trash2 size={15} /> Delete
      </button>
    </div>
  )
}

function Row({ n }) {
  const dispatch = useDispatch()
  const nav = useNavigate()
  const t = TYPES[typeOf(n)]
  const [menu, setMenu] = useState(false)
  const open = () => {
    if (!n.read) dispatch(markRead(n.id))
    nav(target(n))
  } // opens the related task / project / chat
  return (
    <li
      className={`row-in group relative rounded-2xl border transition ${menu ? 'z-20' : ''} ${n.read ? 'border-pj-hair bg-pj-panel hover:border-pj-line' : 'border-violet-500/60 bg-gradient-to-r from-violet-500/15 via-pj-panel to-pj-panel shadow-[0_0_24px_-6px_rgba(139,92,246,.55)]'}`}
    >
      <div className="flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
        <button
          type="button"
          onClick={open}
          aria-label={`Open: ${titleOf(n)}`}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:gap-4"
        >
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br text-white shadow-lg sm:h-14 sm:w-14 ${t.solid}`}>
            <t.icon className="h-5 w-5 sm:h-7 sm:w-7" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <b className={`text-[15px] sm:truncate sm:text-base ${n.read ? 'font-semibold text-pj-fg2' : 'font-bold text-pj-fg'}`}>{titleOf(n)}</b>
              <span className="flex shrink-0 items-center gap-2 text-xs text-pj-dim">
                {ago(n.time)}
                <i
                  title={n.read ? 'Read' : 'Unread'}
                  aria-label={n.read ? 'Read' : 'Unread'}
                  className={`h-2.5 w-2.5 rounded-full ${n.read ? 'bg-pj-hair' : 'bg-blue-500 shadow-[0_0_8px_2px_rgba(59,130,246,.7)]'}`}
                />
              </span>
            </span>
            <span className={`mt-0.5 block text-sm leading-snug ${n.read ? 'text-pj-dim' : 'text-pj-mute'}`}>
              <Quoted text={n.text} />
            </span>
            <span className={`mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${t.chip}`}>{t.label}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={open}
          className="shrink-0 rounded-lg border border-pj-line bg-pj-btn px-2.5 py-1.5 text-xs font-semibold text-pj-fg hover:bg-pj-btnh sm:px-4 sm:text-sm"
        >
          View
        </button>
        <div className="relative shrink-0">
          <button
            type="button"
            aria-label="More actions"
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
            className="grid h-8 w-8 place-items-center rounded-lg text-pj-dim hover:bg-pj-soft2 hover:text-pj-fg"
          >
            <EllipsisVertical size={18} />
          </button>
          {menu && <RowMenu n={n} onClose={() => setMenu(false)} />}
        </div>
      </div>
    </li>
  )
}

const Switch = ({ on, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange(!on)}
    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-violet-600' : 'bg-slate-400/50'}`}
  >
    <i className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
  </button>
)
const PREF_TEXT = {
  task: 'Task assigned, completed, commented',
  team: 'New members joined, added to a team',
  risk: 'A project reaches High Risk',
  project: 'New projects, deadline reminders',
  automation: 'Your automations ran',
  chat: 'New messages and mentions',
  system: 'Account and system alerts',
}

function Preferences({ onClose }) {
  const dispatch = useDispatch()
  const [prefs, setPrefs] = useState(null)
  useEffect(() => {
    dispatch(loadNotifPrefs()).then((a) => setPrefs(a.payload || {}))
  }, [dispatch])
  const flip = async (k, v) => {
    const before = prefs
    setPrefs({ ...prefs, [k]: v }) // shows at once; goes back if the server says no
    const a = await dispatch(saveNotifPrefs({ [k]: v }))
    if (a.error) setPrefs(before)
  }
  return (
    <Modal title="Notification preferences" onClose={onClose} dark>
      <p className="mb-3 text-sm text-pj-dim">Choose what TeamFlow notifies you about. Switched-off types are not delivered at all.</p>
      {!prefs ? (
        <p className="py-6 text-center text-sm text-pj-dim">Loading…</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {Object.keys(TYPES).map((k) => (
            <li key={k} className="flex items-center gap-3 rounded-xl bg-pj-soft px-3 py-2.5">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br text-white ${TYPES[k].solid}`}>
                {(() => {
                  const I = TYPES[k].icon
                  return <I size={16} />
                })()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-pj-fg">{TYPES[k].label}</span>
                <span className="block truncate text-xs text-pj-dim">{PREF_TEXT[k]}</span>
              </span>
              <Switch on={prefs[k] !== false} onChange={(v) => flip(k, v)} label={`${TYPES[k].label} notifications`} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

const Panel = ({ icon: Icon, title, action, children }) => (
  <section className="rounded-2xl border border-pj-line bg-pj-panel p-4 shadow-lg shadow-slate-300/20 dark:shadow-black/20">
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2.5 text-base font-bold text-pj-fg">
        <Icon size={22} className="text-violet-500" />
        {title}
      </h2>
      {action}
    </div>
    {children}
  </section>
)

export function Notifications() {
  const dispatch = useDispatch()
  const nav = useNavigate()
  const items = useSelector((s) => s.notifications.items)
  const [view, setView] = useState('all')
  const [type, setType] = useState('')
  const [q, setQ] = useState('')
  const [prefs, setPrefs] = useState(false)
  const unread = items.filter((n) => !n.read).length
  const sameDay = (d) => new Date(d).toDateString() === new Date().toDateString()
  const today = items.filter((n) => sameDay(n.time)).length
  const v = VIEWS.find((x) => x.key === view)
  const count = (x) => items.filter((n) => inView(n, x)).length

  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    return items.filter(
      (n) => inView(n, v) && (!type || typeOf(n) === type) && (!term || `${titleOf(n)} ${n.text} ${TYPES[typeOf(n)].label}`.toLowerCase().includes(term))
    )
  }, [items, v, type, q])
  const groups = []
  list.forEach((n) => {
    const g = dayLabel(n.time)
    const last = groups[groups.length - 1]
    if (last?.g === g) last.rows.push(n)
    else groups.push({ g, rows: [n] })
  })
  const filtering = view !== 'all' || type || q.trim()

  return (
    <div className="pj-page mx-auto max-w-[1500px]">
      <div className="mb-5 flex flex-wrap items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-xl shadow-violet-500/40 sm:h-[72px] sm:w-[72px]">
          <Bell className="h-7 w-7 sm:h-9 sm:w-9" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-3 text-2xl font-bold text-pj-fg sm:text-3xl">
            Notifications
            <span
              title="Updates arrive instantly, no refresh needed"
              className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300"
            >
              <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              Live
            </span>
          </h1>
          <p className="text-sm text-pj-mute sm:text-base">Stay updated with your team and project activities</p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button
            type="button"
            disabled={unread === 0}
            onClick={() => dispatch(markAllRead())}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none sm:flex-none sm:px-5"
          >
            <CheckCheck size={18} /> Mark All as Read
          </button>
          <button
            type="button"
            aria-label="Notification preferences"
            title="Notification preferences"
            onClick={() => setPrefs(true)}
            className="grid h-11 w-11 place-items-center rounded-xl border border-pj-line bg-pj-btn text-pj-fg2 hover:bg-pj-btnh"
          >
            <Settings size={20} />
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <div role="tablist" aria-label="Notification views" className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {VIEWS.map((x) => (
              <button
                key={x.key}
                role="tab"
                aria-selected={view === x.key}
                onClick={() => setView(x.key)}
                className={`shrink-0 rounded-xl border px-4 py-2 text-sm font-semibold transition ${view === x.key ? 'border-transparent bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-violet-500/30' : 'border-pj-line bg-pj-panel text-pj-fg2 hover:bg-pj-soft2'}`}
              >
                {x.tab} ({count(x)})
              </button>
            ))}
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-pj-line bg-pj-field px-3 py-2 focus-within:border-violet-400">
              <Search size={16} className="text-pj-dim" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search notifications…"
                aria-label="Search notifications"
                className="w-full bg-transparent text-sm text-pj-fg outline-none placeholder:text-pj-dim"
              />
              {q && (
                <button type="button" aria-label="Clear search" onClick={() => setQ('')} className="text-pj-dim hover:text-pj-fg">
                  <X size={15} />
                </button>
              )}
            </label>
            {items.length > 0 && (
              <button
                type="button"
                onClick={async () =>
                  (await ask('All of your notifications will be removed.', { title: 'Clear notifications?', confirmLabel: 'Clear all' })) &&
                  dispatch(clearNotifications())
                }
                className="flex items-center gap-1.5 rounded-xl border border-pj-line bg-pj-btn px-3 py-2 text-sm text-pj-fg2 hover:bg-pj-btnh hover:text-red-500"
              >
                <Trash2 size={15} /> Clear all
              </button>
            )}
          </div>
          <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1" aria-label="Filter by type">
            {[
              ['', 'All types'],
              ...Object.entries(TYPES)
                .filter(([k]) => k !== 'system')
                .map(([k, t]) => [k, t.label]),
            ].map(([k, label]) => (
              <button
                key={k || 'all'}
                type="button"
                aria-pressed={type === k}
                onClick={() => setType(k)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${type === k ? 'bg-violet-600 text-white' : 'bg-pj-soft text-pj-mute hover:bg-pj-soft2'}`}
              >
                {label}
              </button>
            ))}
          </div>

          {list.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-pj-line px-6 py-16 text-center">
              <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-violet-500/15 text-violet-500">
                <BellRing size={26} />
              </div>
              <p className="font-semibold text-pj-fg">{filtering ? 'Nothing matches' : "You're all caught up"}</p>
              <p className="mt-1 text-sm text-pj-dim">
                {filtering ? 'Try another filter or clear the search.' : 'Task updates, team activity, risk alerts and messages will appear here instantly.'}
              </p>
              {filtering && (
                <button
                  type="button"
                  onClick={() => {
                    setView('all')
                    setType('')
                    setQ('')
                  }}
                  className="mt-4 rounded-lg bg-pj-btn px-3 py-1.5 text-sm text-pj-fg2 hover:bg-pj-btnh"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            groups.map(({ g, rows }) => (
              <section key={g} className="mb-4">
                <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-pj-dim">{g}</p>
                <ul className="flex flex-col gap-2.5">
                  {rows.map((n) => (
                    <Row key={n.id} n={n} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-4 lg:order-none">
          <Panel icon={BarChart3} title="Notification Summary">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              {[
                ['Total', items.length, 'from-blue-600/40 to-blue-700/20 border-blue-500/40'],
                ['Unread', unread, 'from-emerald-500/35 to-emerald-700/15 border-emerald-500/40'],
                ['Today', today, 'from-violet-500/40 to-violet-700/20 border-violet-500/40'],
              ].map(([l, val, tone]) => (
                <div key={l} className={`rounded-xl border bg-gradient-to-br py-3 ${tone}`}>
                  <p className="text-3xl font-bold leading-none text-pj-fg">{val}</p>
                  <p className="mt-1.5 text-sm text-pj-mute">{l}</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel icon={Filter} title="Filter Notifications">
            <div role="radiogroup" aria-label="Filter notifications" className="flex flex-col gap-1">
              {VIEWS.map((x) => (
                <button
                  key={x.key}
                  type="button"
                  role="radio"
                  aria-checked={view === x.key}
                  onClick={() => setView(x.key)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[15px] transition ${view === x.key ? 'bg-gradient-to-r from-indigo-600 to-violet-600 font-semibold text-white' : 'text-pj-fg2 hover:bg-pj-soft2'}`}
                >
                  <span className={`grid h-5 w-5 place-items-center rounded-full border-2 ${view === x.key ? 'border-white' : 'border-pj-dim'}`}>
                    {view === x.key && <i className="h-2 w-2 rounded-full bg-white" />}
                  </span>
                  {x.radio}
                </button>
              ))}
            </div>
          </Panel>

          <Panel
            icon={Zap}
            title="Recent Activity"
            action={
              <button
                type="button"
                onClick={() => {
                  setView('all')
                  setType('')
                  setQ('')
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                className="flex items-center gap-1 text-sm font-semibold text-pj-link hover:text-pj-link2"
              >
                View All <ArrowRight size={15} />
              </button>
            }
          >
            {items.length === 0 ? (
              <p className="text-sm text-pj-dim">Nothing yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {items.slice(0, 4).map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.read) dispatch(markRead(n.id))
                        nav(target(n))
                      }}
                      className="flex w-full items-center gap-3 text-left text-sm"
                    >
                      <i className={`h-3 w-3 shrink-0 rounded-full ${dotTone[typeOf(n)]}`} />
                      <span className="w-20 shrink-0 text-xs text-pj-dim">{ago(n.time)}</span>
                      <span className="min-w-0 truncate font-medium text-pj-fg2 hover:text-pj-fg">{titleOf(n)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
      {prefs && <Preferences onClose={() => setPrefs(false)} />}
    </div>
  )
}

export default Notifications
