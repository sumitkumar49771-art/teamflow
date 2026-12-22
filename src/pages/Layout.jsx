import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  Cpu,
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Users,
  MessageSquare,
  Bell,
  BarChart3,
  Settings,
  Plus,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Brain,
  Activity,
  Zap,
  ClipboardList,
} from 'lucide-react'
import { ThemeToggle, adoptAccountTheme } from '../theme'
import { useMe, clearToast, clearNotice, loadSettings } from '../store'
import { PageLoader, initialsOf, useLeaving } from '../ui'
import CommandPalette from './CommandPalette'
import HeaderSearch from './HeaderSearch'
import { NotificationBell } from './notifUi'
import { ProfileMenu, SidebarAccount } from './accountUi'
import ErrorBoundary from '../ErrorBoundary'

const Item = ({ tone, icon: Icon, text, ms, onClose, role, leaving }) => (
  <div
    role={role}
    className={`anim-toast ${leaving ? 'is-leaving' : ''} relative flex w-full max-w-md items-start gap-2.5 overflow-hidden rounded-xl px-4 py-3 text-sm text-white shadow-xl ${tone}`}
  >
    <Icon size={18} className="mt-0.5 shrink-0" />
    <span className="flex-1 leading-snug">{text}</span>
    <button onClick={onClose} aria-label="Dismiss" className="-mr-1 shrink-0 rounded p-0.5 text-white/70 hover:text-white">
      <X size={15} />
    </button>
    <span className="drain absolute inset-x-0 bottom-0 h-0.5 bg-white/40" style={{ animationDuration: `${ms}ms` }} />
  </div>
)

export function Toast() {
  const dispatch = useDispatch()
  const err = useSelector((s) => s.ui.toast)
  const ok = useSelector((s) => s.ui.notice)
  useEffect(() => {
    if (!err) return
    const t = setTimeout(() => dispatch(clearToast()), 5000)
    return () => clearTimeout(t)
  }, [err, dispatch])
  useEffect(() => {
    if (!ok) return
    const t = setTimeout(() => dispatch(clearNotice()), 3200)
    return () => clearTimeout(t)
  }, [ok, dispatch])
  const [okV, okLeaving] = useLeaving(ok)
  const [errV, errLeaving] = useLeaving(err) // hold each toast a moment so it can slide out
  if (!errV && !okV) return null
  return (
    <div className="fixed inset-x-3 bottom-24 z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-4 md:right-4 md:items-end">
      {okV && (
        <Item
          key={okV.id}
          role="status"
          tone="bg-emerald-600"
          icon={CheckCircle2}
          text={okV.text}
          ms={3200}
          leaving={okLeaving}
          onClose={() => dispatch(clearNotice())}
        />
      )}
      {errV && (
        <Item key={errV} role="alert" tone="bg-red-600" icon={AlertCircle} text={errV} ms={5000} leaving={errLeaving} onClose={() => dispatch(clearToast())} />
      )}
    </div>
  )
}

export default function Layout() {
  const me = useMe()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const dispatch = useDispatch()
  const ws = useSelector((s) => s.settings.workspace) // the company name and logo an admin set in Settings
  const [open, setOpen] = useState(false)
  useEffect(() => {
    dispatch(loadSettings())
    adoptAccountTheme(me.prefs?.theme)
  }, [dispatch, me.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setOpen(false)
  }, [pathname]) // drawer closes itself after navigating
  useEffect(() => {
    if (!open) return
    const k = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open])
  const mine = useSelector((s) => s.tasks.filter((t) => t.assignee === me.id && t.col !== 'Done').length)
  const unread = useSelector((s) => s.notifications.items.filter((n) => !n.read).length)
  const chatNew = useSelector((s) => s.notifications.items.filter((n) => !n.read && (n.link || '').startsWith('/chat')).length)
  const links = [
    ['/', 'Dashboard', LayoutDashboard],
    ['/projects', 'Projects', FolderKanban],
    ['/brain', 'Company Brain', Brain],
    ['/predictor', 'Risk Predictor', Activity],
    ['/impact', 'AI Impact Analyzer', Cpu],
    ['/workflows', 'Workflow Automation', Zap],
    ['/tasks', 'My Tasks', CheckSquare, mine],
    ['/team', 'Team', Users],
    ['/chat', 'Chat', MessageSquare, chatNew],
    ['/notifications', 'Notifications', Bell, unread],
    ['/analytics', 'Analytics', BarChart3],
    ['/audit', 'Audit Trail', ClipboardList],
    ['/settings', 'Settings', Settings],
  ]
  const tabs = [links[0], links[1], links[6], links[8]]
  const pageName = links.find(([to]) => to === pathname)?.[1]
  useEffect(() => {
    document.title = pageName ? `${pageName} · TeamFlow` : 'TeamFlow'
  }, [pageName])
  useEffect(
    () => () => {
      document.title = 'TeamFlow'
    },
    []
  )
  return (
    <div
      className={`flex min-h-screen ${['/projects', '/tasks', '/team', '/chat', '/impact', '/notifications', '/analytics', '/settings'].some((x) => pathname.startsWith(x)) ? 'pj-shell' : ''}`}
    >
      <aside
        className={`drawer aside-in ${open ? 'is-open' : ''} flex md:sticky md:top-0 md:h-screen w-64 md:w-56 shrink-0 flex-col overflow-y-auto bg-[#1b1f3b] text-slate-300 p-4 pt-[max(1rem,env(safe-area-inset-top))] shadow-2xl md:shadow-none`}
      >
        <div className="mb-8 flex items-center gap-2.5 px-2 [@media(max-height:900px)]:mb-5">
          {ws.logo ? (
            <img src={ws.logo} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
          ) : (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-indigo-400 to-violet-500 text-xs font-bold text-white shadow-lg shadow-indigo-500/30">
              {initialsOf(ws.name)}
            </span>
          )}
          <span className="min-w-0 truncate text-xl font-bold text-white">{ws.name}</span>
        </div>
        <nav className="flex flex-col gap-1">
          {links.map(([to, label, Icon, badge]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `nav-link flex items-center gap-3 rounded-lg px-3 py-2 [@media(max-height:900px)]:py-1.5 text-sm ${isActive ? 'is-active bg-indigo-500 text-white shadow-md shadow-indigo-900/30' : 'hover:bg-white/10 hover:text-white'}`
              }
            >
              <Icon size={16} />
              <span className="flex-1">{label}</span>
              {badge > 0 && <span className="badge-pulse rounded-full bg-red-500 px-1.5 text-[10px] text-white">{badge}</span>}
            </NavLink>
          ))}
        </nav>
        <SidebarAccount roleLabel={me.role} />
      </aside>
      <div className={`scrim ${open ? 'is-open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <main className="flex-1 min-w-0 p-3 pb-28 sm:p-4 sm:pb-28 md:p-5 md:pb-5">
        <header className="sticky top-0 z-20 -mx-3 mb-4 flex items-center gap-2 border-b border-slate-200/70 bg-white/55 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur sm:-mx-4 sm:gap-3 sm:px-4 md:static md:mx-0 md:mb-5 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-bold text-white shadow-md shadow-indigo-500/30 md:hidden">
            TF
          </span>
          <HeaderSearch />
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
            <span className="hidden sm:flex items-center gap-1.5 text-sm">
              <i className="h-2 w-2 rounded-full bg-emerald-500" /> Online
            </span>
            <ThemeToggle />
            <NotificationBell />
            <button
              onClick={() => nav('/projects?new=1')}
              aria-label="New project"
              className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-2 text-sm text-white shadow-sm shadow-indigo-500/30 active:scale-95 sm:px-3"
            >
              <Plus size={16} />
              <span className="hidden sm:inline">New Project</span>
            </button>
            <ProfileMenu settingsTo="/settings" />
          </div>
        </header>
        <Toast />
        <CommandPalette />
        {/* keyed on the route: every page change replays the entrance animation */}
        <div key={pathname} className="page">
          <ErrorBoundary scope="page">
            <Suspense fallback={<PageLoader />}>
              <div className="page-ready">
                <Outlet />
              </div>
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {tabs.map(([to, label, Icon, badge]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${isActive ? 'text-indigo-600' : 'text-slate-500'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${isActive ? 'bg-indigo-50' : ''}`}>
                    <Icon size={19} strokeWidth={isActive ? 2.4 : 2} />
                  </span>
                  {label}
                  {badge > 0 && (
                    <span className="absolute right-3.5 top-1 min-w-[16px] rounded-full bg-red-500 px-1 text-center text-[10px] leading-4 text-white">
                      {badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
          <button
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-slate-500"
          >
            <span className="grid h-7 w-12 place-items-center rounded-full">
              <Menu size={19} />
            </span>
            More
          </button>
        </div>
      </nav>
    </div>
  )
}
