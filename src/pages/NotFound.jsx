import { Link, Navigate, useLocation } from 'react-router-dom'
import { btn } from '../ui'

const APP = ['projects', 'tasks', 'team', 'chat', 'notifications', 'analytics', 'brain', 'predictor', 'impact', 'workflows', 'audit', 'settings']
const GUEST = ['login', 'register', 'forgot-password', 'reset-password']

// Known pages of another sign-in state are redirected; only addresses that do not exist show "Page not found".
export default function NotFound({ me }) {
  const { pathname } = useLocation()
  const [first = '', second = ''] = pathname.split('/').filter(Boolean)
  const admin = first === 'admin'
  const home = !me ? (admin ? '/admin/login' : '/login') : me.access === 'admin' ? '/admin' : '/'
  const elsewhere = !me ? admin || APP.includes(first) : me.access === 'admin' ? !admin || GUEST.includes(second) : admin || GUEST.includes(first)
  if (elsewhere) return <Navigate to={home} replace />
  return (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <h1 className="text-xl font-semibold text-slate-800">Page not found</h1>
        <p className="mt-1 text-sm text-slate-500">There is no page at this address. Check the link for typing mistakes.</p>
        <Link to={home} className={`${btn} mt-4 inline-block`}>
          {me ? 'Go to dashboard' : 'Go to sign in'}
        </Link>
      </div>
    </main>
  )
}
