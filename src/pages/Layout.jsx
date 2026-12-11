import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { LayoutDashboard, FolderKanban, CheckSquare, Users, MessageSquare, Bell, BarChart3, Settings, Search, Plus, LogOut, Menu, X, CheckCircle2, AlertCircle } from 'lucide-react'
import { useMe, logout, clearToast, clearNotice } from '../store'
import { Avatar } from '../ui'
import CommandPalette, { openPalette, isMac } from './CommandPalette'
import { NotificationBell } from './notifUi'
import { ProfileMenu, SidebarAccount } from './accountUi'

const Item = ({ tone, icon: Icon, text, ms, onClose, role }) => (
  <div role={role} className={`anim-toast relative flex max-w-md items-start gap-2.5 overflow-hidden rounded-xl px-4 py-3 text-sm text-white shadow-xl ${tone}`}>
    <Icon size={18} className="mt-0.5 shrink-0" /><span className="flex-1 leading-snug">{text}</span>
    <button onClick={onClose} aria-label="Dismiss" className="-mr-1 shrink-0 rounded p-0.5 text-white/70 hover:text-white"><X size={15} /></button>
    <span className="drain absolute inset-x-0 bottom-0 h-0.5 bg-white/40" style={{ animationDuration: `${ms}ms` }} />
  </div>
)

export function Toast() {
  const dispatch = useDispatch(); const err = useSelector((s) => s.ui.toast); const ok = useSelector((s) => s.ui.notice)
  useEffect(() => { if (!err) return; const t = setTimeout(() => dispatch(clearToast()), 5000); return () => clearTimeout(t) }, [err, dispatch])
  useEffect(() => { if (!ok) return; const t = setTimeout(() => dispatch(clearNotice()), 3200); return () => clearTimeout(t) }, [ok, dispatch])
  if (!err && !ok) return null
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2">
      {ok && <Item key={ok.id} role="status" tone="bg-emerald-600" icon={CheckCircle2} text={ok.text} ms={3200} onClose={() => dispatch(clearNotice())} />}
      {err && <Item key={err} role="alert" tone="bg-red-600" icon={AlertCircle} text={err} ms={5000} onClose={() => dispatch(clearToast())} />}
    </div>
  )
}

export default function Layout() {
  const me = useMe(); const dispatch = useDispatch(); const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const mine = useSelector((s) => s.tasks.filter((t) => t.assignee === me.id && t.col !== 'Done').length)
  const unread = useSelector((s) => s.notifications.items.filter((n) => !n.read).length)
  const chatNew = useSelector((s) => s.notifications.items.filter((n) => !n.read && (n.link || '').startsWith('/chat')).length)
  const links = [
    ['/', 'Dashboard', LayoutDashboard], ['/projects', 'Projects', FolderKanban], ['/tasks', 'My Tasks', CheckSquare, mine],
    ['/team', 'Team', Users], ['/chat', 'Chat', MessageSquare, chatNew], ['/notifications', 'Notifications', Bell, unread],
    ['/analytics', 'Analytics', BarChart3], ['/settings', 'Settings', Settings],
  ]
  return (
    <div className="flex min-h-screen">
      <aside className={`${open ? 'flex fixed inset-y-0 left-0 z-40' : 'hidden'} md:flex md:sticky md:top-0 md:h-screen w-56 shrink-0 flex-col bg-[#1b1f3b] text-slate-300 p-4`}>
        <div className="text-white text-xl font-bold mb-8 px-2">TeamFlow</div>
        <nav className="flex flex-col gap-1">
          {links.map(([to, label, Icon, badge]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-indigo-500 text-white' : 'hover:bg-white/10'}`}>
              <Icon size={16} /><span className="flex-1">{label}</span>
              {badge > 0 && <span className="bg-red-500 text-white text-[10px] rounded-full px-1.5">{badge}</span>}
            </NavLink>
          ))}
        </nav>
        <SidebarAccount roleLabel={me.role} />
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}
      <main className="flex-1 p-4 md:p-5 min-w-0">
        <header className="flex items-center gap-3 mb-5">
          <button className="md:hidden" onClick={() => setOpen(true)}><Menu size={22} /></button>
          <div className="flex-1 max-w-md flex items-center gap-2 bg-white rounded-lg px-3 py-2 text-sm border border-slate-200">
            <Search size={15} className="text-slate-400" />
            <input className="flex-1 outline-none bg-transparent" placeholder="Search tasks… (press Enter)"
              onKeyDown={(e) => { if (e.key === 'Enter') { nav(`/tasks?q=${encodeURIComponent(e.target.value)}`) } }} />
            <button type="button" onClick={openPalette} title="Command palette" className="hidden sm:inline-flex text-[10px] text-slate-400 border border-slate-200 rounded px-1.5 py-0.5 hover:text-indigo-600 hover:border-indigo-300">{isMac ? '⌘' : 'Ctrl'} K</button>
          </div>
          <div className="ml-auto flex items-center gap-4">
            <span className="hidden sm:flex items-center gap-1.5 text-sm"><i className="h-2 w-2 rounded-full bg-emerald-500" /> Online</span>
            <NotificationBell />
            <button onClick={() => nav('/projects?new=1')} className="flex items-center gap-1 bg-indigo-600 text-white text-sm rounded-lg px-3 py-2"><Plus size={15} /> New Project</button>
            <ProfileMenu settingsTo="/settings" />
          </div>
        </header>
        <Toast />
        <CommandPalette />
        <Outlet />
      </main>
    </div>
  )
}
