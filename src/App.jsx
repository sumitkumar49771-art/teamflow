import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { boot, startSession } from './store'
import Layout from './pages/Layout'
import AdminLayout from './pages/AdminLayout'
import Auth from './pages/Auth'
import Home from './pages/Home'
import { Splash, ConfirmHost, btn } from './ui'
// pages load when they are first opened, so the first screen downloads far less code
const named = (load, key) => lazy(() => load().then((m) => ({ default: m[key] })))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Projects = lazy(() => import('./pages/Projects'))
const ProjectDetails = lazy(() => import('./pages/ProjectDetails'))
const Tasks = lazy(() => import('./pages/Tasks'))
const Team = lazy(() => import('./pages/Team'))
const Chat = lazy(() => import('./pages/Chat'))
const AdminChat = lazy(() => import('./pages/AdminChat'))
const AdminDashboard = lazy(() => import('./pages/Admin'))
const AdminUsers = named(() => import('./pages/AdminPages'), 'AdminUsers')
const AdminProjects = named(() => import('./pages/AdminPages'), 'AdminProjects')
const AdminTasks = named(() => import('./pages/AdminPages'), 'AdminTasks')
const AdminLogins = named(() => import('./pages/AdminPages'), 'AdminLogins')
const AdminSecurity = named(() => import('./pages/AdminSecurity'), 'AdminSecurity')
const AuditTrail = lazy(() => import('./pages/AuditTrail'))
const AdminSystem = named(() => import('./pages/AdminSecurity'), 'AdminSystem')
const Notifications = lazy(() => import('./pages/Notifications'))
const AdminAnalytics = named(() => import('./pages/Insights'), 'Analytics') // the admin portal keeps its own workspace-wide view
const Analytics = lazy(() => import('./pages/Analytics'))
const Brain = lazy(() => import('./pages/Brain'))
const Predictor = lazy(() => import('./pages/Predictor'))
const Impact = lazy(() => import('./pages/Impact'))
const Workflows = lazy(() => import('./pages/Workflows'))
const Settings = lazy(() => import('./pages/Settings'))

export default function App() {
  const dispatch = useDispatch()
  const { pathname } = useLocation()
  const { user: me, ready, offline } = useSelector((s) => s.auth)
  useEffect(() => {
    dispatch(boot())
  }, [dispatch])
  useEffect(() => {
    if (me?.id) dispatch(startSession())
  }, [me?.id, dispatch])
  if (!ready) return <Splash />
  if (offline)
    return (
      <div role="alert" className="grid min-h-screen place-items-center px-4 text-center">
        <div>
          <p className="font-semibold text-slate-800">Cannot reach the server</p>
          <p className="mt-1 text-sm text-slate-500">You are still signed in. Check your internet connection and try again.</p>
          <button type="button" onClick={() => dispatch(boot())} className={`${btn} mt-4`}>
            Try again
          </button>
        </div>
      </div>
    )

  // keyed on who is signed in: login -> dashboard (and logout -> login) fades the whole screen in
  const shell = !me ? 'guest' : me.access === 'admin' ? 'admin' : 'user'
  return (
    <>
      <div key={shell} className="shell-in">
        <Routing me={me} pathname={pathname} />
      </div>
      <ConfirmHost />
    </>
  )
}

function Routing({ me, pathname }) {
  if (!me)
    return (
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Auth portal="user" mode="login" />} />
          <Route path="/register" element={<Auth portal="user" mode="register" />} />
          <Route path="/forgot-password" element={<Auth portal="user" mode="forgot" />} />
          <Route path="/reset-password" element={<Auth portal="user" mode="reset" />} />
          <Route path="/admin/login" element={<Auth portal="admin" mode="login" />} />
          <Route path="/admin/register" element={<Auth portal="admin" mode="register" />} />
          <Route path="*" element={<Navigate to={pathname.startsWith('/admin') ? '/admin/login' : '/login'} replace />} />
        </Routes>
      </Suspense>
    )
  if (me.access === 'admin')
    return (
      <Suspense fallback={<Splash />}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="team" element={<Team />} />
            <Route path="logins" element={<AdminLogins />} />
            <Route path="security" element={<AdminSecurity />} />
            <Route path="audit" element={<AuditTrail />} />
            <Route path="system" element={<AdminSystem />} />
            <Route path="projects" element={<AdminProjects />} />
            <Route path="tasks" element={<AdminTasks />} />
            <Route path="analytics" element={<AdminAnalytics />} />
            <Route path="chat" element={<AdminChat />} />
            <Route path="brain" element={<Brain />} />
            <Route path="predictor" element={<Predictor />} />
            <Route path="impact" element={<Impact />} />
            <Route path="workflows" element={<Workflows />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </Suspense>
    )
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="projects" element={<Projects />} />
          <Route path="projects/:id" element={<ProjectDetails />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="team" element={<Team />} />
          <Route path="chat" element={<Chat />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="brain" element={<Brain />} />
          <Route path="predictor" element={<Predictor />} />
          <Route path="impact" element={<Impact />} />
          <Route path="workflows" element={<Workflows />} />
          <Route path="audit" element={<AuditTrail />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
