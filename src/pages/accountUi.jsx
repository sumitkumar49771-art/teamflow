import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDispatch } from 'react-redux'
import { LogOut, ChevronDown, Settings, ShieldCheck } from 'lucide-react'
import { useMe, logout } from '../store'
import { Avatar, Modal, btn2, useLeaving } from '../ui'

export function LogoutModal({ onClose }) {
  const dispatch = useDispatch()
  return (
    <Modal title="Log out of TeamFlow?" onClose={onClose}>
      <p className="mb-5 text-sm text-slate-500">You will need to sign in again to get back to your workspace.</p>
      <div className="flex justify-end gap-2">
        <button type="button" className={btn2} onClick={onClose}>
          Stay signed in
        </button>
        <button
          type="button"
          autoFocus
          onClick={() => dispatch(logout())}
          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white shadow-sm shadow-red-500/30 hover:bg-red-700"
        >
          <LogOut size={15} /> Log out
        </button>
      </div>
    </Modal>
  )
}

// clear, labelled button for the bottom of either sidebar
export function SidebarAccount({ roleLabel, accent = 'text-slate-400' }) {
  const me = useMe()
  const [ask, setAsk] = useState(false)
  return (
    <div className="mt-auto border-t border-white/10 pt-3">
      <div className="mb-2 flex items-center gap-2.5 px-1">
        <Avatar name={me.name} />
        <div className="min-w-0 flex-1 text-xs">
          <p className="truncate font-medium text-white">{me.name}</p>
          <p className={accent}>{roleLabel}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setAsk(true)}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-300 transition hover:bg-red-500/15 hover:text-red-300"
      >
        <LogOut size={16} /> Log out
      </button>
      {ask && <LogoutModal onClose={() => setAsk(false)} />}
    </div>
  )
}

// avatar button in the top bar with Settings + Log out
export function ProfileMenu({ settingsTo, admin }) {
  const me = useMe()
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState(false)
  const box = useRef(null)
  const [shown, leaving] = useLeaving(open ? true : null, 140)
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
  const ring = admin ? 'hover:bg-amber-50' : 'hover:bg-indigo-50'
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Account menu"
        className={`flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 transition ${ring}`}
      >
        <Avatar name={me.name} size={28} />
        <span className="hidden max-w-[110px] truncate text-sm font-medium text-slate-700 sm:block">{me.name}</span>
        <ChevronDown size={14} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {shown && (
        <div
          className={`menu-pop ${leaving ? 'is-leaving pointer-events-none' : ''} absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-2xl bg-white shadow-2xl shadow-slate-900/15 ring-1 ring-slate-200`}
        >
          <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5">
            <Avatar name={me.name} size={38} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{me.name}</p>
              <p className="truncate text-xs text-slate-400">{me.email}</p>
              <span
                className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-px text-[10px] font-semibold ${admin ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-600'}`}
              >
                {admin && <ShieldCheck size={10} />}
                {admin ? 'Admin' : me.role}
              </span>
            </div>
          </div>
          <div className="p-1.5">
            <Link
              to={settingsTo}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <Settings size={15} /> Settings
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setAsk(true)
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"
            >
              <LogOut size={15} /> Log out
            </button>
          </div>
        </div>
      )}
      {ask && <LogoutModal onClose={() => setAsk(false)} />}
    </div>
  )
}
