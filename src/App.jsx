import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { boot, startSession } from './store'
import Layout from './pages/Layout'
import AdminLayout from './pages/AdminLayout'
import Auth from './pages/Auth'
import Dashboard from './pages/Dashboard'
import Projects from './pages/Projects'
import Tasks from './pages/Tasks'
import Team from './pages/Team'
import Chat from './pages/Chat'
import AdminChat from './pages/AdminChat'
import AdminDashboard from './pages/Admin'
import { AdminUsers, AdminProjects, AdminTasks } from './pages/AdminPages'
import { Notifications, Analytics } from './pages/Insights'
import Settings from './pages/Settings'

export default function App() {
  const dispatch = useDispatch(); const { pathname } = useLocation()
  const { user: me, ready } = useSelector((s) => s.auth)
  useEffect(() => { dispatch(boot()) }, [dispatch])
  useEffect(() => { if (me?.id) dispatch(startSession()) }, [me?.id, dispatch])
  if (!ready) return <div className="min-h-screen grid place-items-center text-slate-500">Loading…</div>

  if (!me) return (
    <Routes>
      <Route path="/login" element={<Auth portal="user" mode="login" />} />
      <Route path="/register" element={<Auth portal="user" mode="register" />} />
      <Route path="/admin/login" element={<Auth portal="admin" mode="login" />} />
      <Route path="/admin/register" element={<Auth portal="admin" mode="register" />} />
      <Route path="*" element={<Navigate to={pathname.startsWith('/admin') ? '/admin/login' : '/login'} replace />} />
    </Routes>
  )
  if (me.access === 'admin') return (
    <Routes>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboard />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="projects" element={<AdminProjects />} />
        <Route path="tasks" element={<AdminTasks />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="chat" element={<AdminChat />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  )
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="projects" element={<Projects />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="team" element={<Team />} />
        <Route path="chat" element={<Chat />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
