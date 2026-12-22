import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  Cpu,
  LayoutDashboard,
  Users,
  FolderKanban,
  CheckSquare,
  BarChart3,
  MessageSquare,
  Settings,
  Menu,
  ShieldCheck,
  Zap,
  History,
  Brain,
  Activity,
  ClipboardList,
  Server,
} from 'lucide-react'
import { ThemeToggle, adoptAccountTheme } from '../theme'
import { loadSettings, useMe } from '../store'
import { api } from '../api'
import { Toast } from './Layout'
import ErrorBoundary from '../ErrorBoundary'
import { PageLoader } from '../ui'
import { ProfileMenu, SidebarAccount } from './accountUi'

// the menu is grouped by what an admin is doing: watching the work, using the tools, or checking the system
const groups = [
  [
    'Overview',
    [
      ['/admin', 'Dashboard', LayoutDashboard],
      ['/admin/analytics', 'Analytics', BarChart3],
    ],
  ],
  [
    'Work',
    [
      ['/admin/projects', 'Projects', FolderKanban],
      ['/admin/tasks', 'Tasks', CheckSquare],
      ['/admin/chat', 'Chat', MessageSquare],
    ],
  ],
  [
    'Tools',
    [
      ['/admin/brain', 'Company Brain', Brain],
      ['/admin/predictor', 'Risk Predictor', Activity],
      ['/admin/impact', 'AI Impact Analyzer', Cpu],
      ['/admin/workflows', 'Workflow Automation', Zap],
    ],
  ],
  [
    'People and security',
    [
      ['/admin/team', 'Team', Users],
      ['/admin/users', 'Users', Users],
      ['/admin/logins', 'Login history', History],
      ['/admin/security', 'Security', ShieldCheck],
      ['/admin/audit', 'Audit trail', ClipboardList],
    ],
  ],
  [
    'System',
    [
      ['/admin/system', 'Testing & deployment', Server],
      ['/admin/settings', 'Settings', Settings],
    ],
  ],
]
const links = groups.flatMap(([, items]) => items)

export default function AdminLayout() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const dispatch = useDispatch()
  const me = useMe()
  const ws = useSelector((s) => s.settings.workspace)
  useEffect(() => {
    dispatch(loadSettings())
    adoptAccountTheme(me.prefs?.theme)
  }, [dispatch, me.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setOpen(false)
  }, [pathname])
  useEffect(() => {
    const page = links.find(([to]) => to === pathname)?.[1]
    document.title = page ? `${page} · TeamFlow Admin` : 'TeamFlow'
  }, [pathname])
  useEffect(
    () => () => {
      document.title = 'TeamFlow'
    },
    []
  )
  useEffect(() => {
    if (!open) return
    const k = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open])
  // unread chat messages (the admin's own count; muted chats are left out)
  const msgCount = useSelector((s) => Object.values(s.chat).reduce((n, l) => n + l.length, 0))
  const [chatUnread, setChatUnread] = useState(0)
  useEffect(() => {
    const load = () =>
      api
        .get('/chat/admin/conversations')
        .then(({ data }) => setChatUnread([...data.groups, ...data.direct].filter((c) => !c.muted).reduce((n, c) => n + c.unread, 0)))
        .catch(() => {})
    const t = setTimeout(load, 800)
    window.addEventListener('chat-read', load)
    return () => {
      clearTimeout(t)
      window.removeEventListener('chat-read', load)
    }
  }, [msgCount])
  return (
    <div className={`flex min-h-screen ${pathname === '/admin/settings' ? 'pj-shell' : ''}`}>
      <aside
        className={`drawer aside-in ${open ? 'is-open' : ''} flex md:sticky md:top-0 md:h-screen w-56 shrink-0 flex-col overflow-y-auto bg-slate-900 text-slate-300 p-4 shadow-2xl md:shadow-none`}
      >
        <div className="mb-4 flex items-center gap-2.5 px-2">
          {ws.logo ? (
            <img src={ws.logo} alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
          ) : (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-lg shadow-amber-500/20">
              <Zap size={18} />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-xl font-bold leading-none text-white">{ws.name}</p>
            <p className="mt-1 text-[10px] font-semibold tracking-widest text-amber-400">ADMIN PANEL</p>
          </div>
        </div>
        <nav className="flex flex-col gap-0.5">
          {groups.map(([group, items]) => (
            <div key={group} role="group" aria-label={group} className="flex flex-col gap-0.5">
              <p className="px-3 pt-1.5 text-xs font-medium text-slate-500">{group}</p>
              {items.map(([to, label, Icon]) => {
                const badge = to === '/admin/chat' ? chatUnread : 0
                return (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/admin'}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `nav-link flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm ${isActive ? 'is-active bg-amber-500 text-white shadow-md shadow-amber-500/20' : 'hover:bg-white/10 hover:text-white'}`
                    }
                  >
                    <Icon size={16} />
                    <span className="flex-1">{label}</span>
                    {badge > 0 && <span className="badge-pulse rounded-full bg-red-500 px-1.5 text-[10px] text-white">{badge}</span>}
                  </NavLink>
                )
              })}
            </div>
          ))}
        </nav>
        <SidebarAccount roleLabel="Admin" accent="text-amber-400" />
      </aside>
      <div className={`scrim ${open ? 'is-open' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200/70 bg-[#f6f7fb]/85 px-4 py-3 backdrop-blur md:px-6">
          <button className="md:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
            <ShieldCheck size={13} /> Admin mode
          </span>
          <div className="ml-auto flex items-center gap-4">
            <span className="hidden items-center gap-1.5 text-sm sm:flex">
              <i className="h-2 w-2 rounded-full bg-emerald-500" /> Online
            </span>
            <ThemeToggle />
            <ProfileMenu settingsTo="/admin/settings" admin />
          </div>
        </header>
        <div className="p-4 md:p-6">
          <Toast />
          <div key={pathname} className="page">
            <ErrorBoundary scope="page">
              <Suspense fallback={<PageLoader />}>
                <div className="page-ready">
                  <Outlet />
                </div>
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      </main>
    </div>
  )
}
