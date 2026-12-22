import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, AlertTriangle, Loader2 } from 'lucide-react'

export const inputCls =
  'w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none bg-white placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/15'
export const btn =
  'bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg px-3 py-2 inline-flex items-center gap-1.5 shadow-sm shadow-indigo-500/25 hover:shadow-md hover:shadow-indigo-500/30 hover:-translate-y-px active:translate-y-0'
export const btn2 =
  'border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-sm rounded-lg px-3 py-2 inline-flex items-center gap-1.5 hover:-translate-y-px active:translate-y-0'
export const btnDanger =
  'bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg px-3 py-2 inline-flex items-center gap-1.5 shadow-sm shadow-red-500/25 hover:-translate-y-px active:translate-y-0'
export const card = 'bg-white rounded-xl p-4 border border-slate-100 shadow-sm'
// the date on the person's own calendar (toISOString gives yesterday in India until 5:30 am)
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => dayKey()
// two letters for a tile: "Acme Studio" -> AS, "TeamFlow" -> TF
export const initialsOf = (name = '') =>
  name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'TF'
export const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '')
export const clock = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
export const initials = (n = '?') =>
  n
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
export const statuses = ['Planning', 'In Progress', 'On Track', 'Review', 'Completed', 'On Hold', 'Archived']
export const statusTone = {
  'In Progress': 'text-blue-600',
  'On Track': 'text-emerald-600',
  Review: 'text-purple-600',
  Planning: 'text-orange-500',
  Completed: 'text-slate-500',
  'On Hold': 'text-amber-600',
  Archived: 'text-slate-400',
}
const grads = [
  'from-blue-900 to-blue-600',
  'from-purple-700 to-fuchsia-500',
  'from-emerald-600 to-teal-400',
  'from-indigo-900 to-blue-700',
  'from-rose-600 to-orange-400',
]
export const grad = (id) => grads[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % grads.length]

export const progressOf = (tasks, pid) => {
  const l = tasks.filter((t) => t.project === pid)
  return l.length ? Math.round((100 * l.filter((t) => t.col === 'Done').length) / l.length) : 0
}
export function weekly(tasks) {
  const out = [1, 2, 3, 4].map((i) => ({ w: `Week ${i}`, v: 0 }))
  tasks.forEach((t) => {
    if (!t.doneAt) return
    const a = Math.floor((Date.now() - new Date(t.doneAt)) / 6048e5)
    if (a >= 0 && a < 4) out[3 - a].v++
  })
  return out
}

export const Avatar = ({ name, size = 32 }) => (
  <div
    className="rounded-full bg-indigo-100 text-indigo-700 grid place-items-center font-semibold shrink-0"
    style={{ width: size, height: size, fontSize: size / 2.8 }}
  >
    {initials(name)}
  </div>
)
export const Field = ({ label, children }) => (
  <label className="block mb-3 text-sm">
    <span className="block text-slate-600 in-[.mdl-dark]:text-pj-mute mb-1">{label}</span>
    {children}
  </label>
)
export function Modal({ title, onClose, children, dark = false, wide = false }) {
  // closing plays the exit animation first, then tells the parent to unmount
  const [closing, setClosing] = useState(false)
  const panel = useRef(null)
  const prev = useRef(null)
  const close = useCallback(() => {
    setClosing((c) => {
      if (!c) setTimeout(onClose, 170)
      return true
    })
  }, [onClose])
  useEffect(() => {
    prev.current = document.activeElement
    const html = document.documentElement
    const old = html.style.overflow
    html.style.overflow = 'hidden' // page behind stays put
    if (panel.current && !panel.current.contains(document.activeElement)) panel.current.focus()
    return () => {
      html.style.overflow = old
      prev.current?.focus?.()
    }
  }, [])
  const key = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
      return
    }
    if (e.key !== 'Tab' || !panel.current) return // keep Tab inside the dialog
    const f = [
      ...panel.current.querySelectorAll(
        'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])'
      ),
    ]
    if (!f.length) return
    const first = f[0],
      last = f[f.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
  // rendered on <body> so no parent (sidebar, animated page) can ever stack above or clip the dialog
  return createPortal(
    <div
      className={`modal-backdrop ${closing ? 'is-closing' : ''} fixed inset-0 z-50 grid place-items-end bg-slate-900/45 p-0 backdrop-blur-[2px] sm:place-items-center sm:p-4`}
      onMouseDown={close}
      onKeyDown={key}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`modal-panel ${dark ? 'mdl-dark border border-pj-line bg-pj-modal text-pj-fg2' : 'bg-white'} ${wide ? 'max-w-xl' : 'max-w-md'} max-h-[92vh] w-full overflow-y-auto rounded-t-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl shadow-slate-900/30 outline-none sm:rounded-2xl sm:pb-5`}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-base font-semibold">{title}</h3>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-500/20 hover:text-slate-500"
          >
            <X size={18} />
          </button>
        </div>
        {typeof children === 'function' ? children(close) : children}
      </div>
    </div>,
    document.body
  )
}

// ---- confirmation dialog: replaces the browser's plain window.confirm ----
// usage: if (await ask('Delete this task?', { confirmLabel: 'Delete' })) ...
let host = null
export const ask = (message, opts = {}) => new Promise((res) => (host ? host({ message, ...opts, res }) : res(window.confirm(message))))
export function ConfirmHost() {
  const [req, setReq] = useState(null)
  useEffect(() => {
    host = setReq
    return () => {
      host = null
    }
  }, [])
  if (!req) return null
  const { message, title = 'Are you sure?', confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = true, res } = req
  const finish = (v) => {
    res(v)
    setReq(null)
  }
  return (
    <Modal title={title} onClose={() => finish(false)}>
      {(close) => (
        <>
          <div className="mb-5 flex items-start gap-3">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${danger ? 'bg-red-50 text-red-500' : 'bg-indigo-50 text-indigo-500'}`}>
              <AlertTriangle size={18} />
            </span>
            <p className="pt-1.5 text-sm leading-relaxed text-slate-600">{message}</p>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className={btn2} onClick={close}>
              {cancelLabel}
            </button>
            <button type="button" autoFocus className={danger ? btnDanger : btn} onClick={() => finish(true)}>
              {confirmLabel}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

// ---- small shared pieces ----
export const Bar = ({ value, className = 'from-indigo-500 to-violet-500' }) => (
  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
    <div className={`bar h-full rounded-full bg-gradient-to-r ${className}`} style={{ width: `${value}%` }} />
  </div>
)
export const EmptyState = ({ icon: Icon, title, text, children }) => (
  <div className="anim-rise rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 px-4 py-10 text-center">
    {Icon && (
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-indigo-50 text-indigo-500">
        <Icon size={24} />
      </div>
    )}
    <p className="text-sm font-semibold text-slate-700">{title}</p>
    {text && <p className="mx-auto mt-1 max-w-xs text-xs text-slate-400">{text}</p>}
    {children && <div className="mt-4 flex justify-center">{children}</div>}
  </div>
)
// full-screen branded loader (first load) and an inline one (page chunks)
export const Splash = () => {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5000)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading TeamFlow">
      <div className="flex flex-col items-center gap-4">
        <span className="breathe grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-lg font-bold text-white">
          TF
        </span>
        <span className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 size={15} className="spinner" /> Loading your workspace…
        </span>
        {slow && <span className="max-w-xs text-center text-xs text-slate-400">The server is starting up. This can take up to a minute.</span>}
      </div>
    </div>
  )
}
export const PageLoader = () => (
  <div className="flex flex-col gap-4 py-2" role="status" aria-label="Loading page">
    <Skeleton className="h-8 w-48" />
    <Skeleton className="h-4 w-72 max-w-full" />
    <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24 !rounded-2xl" />
      ))}
    </div>
    <Skeleton className="h-64 !rounded-2xl" />
  </div>
)

export const Skeleton = ({ className = '' }) => <div className={`skeleton rounded-lg ${className}`} aria-hidden="true" />

// keeps something on screen for `ms` after it goes away, so it can play its exit animation
// usage: const [shown, leaving] = useLeaving(open ? true : null)  ->  {shown && <div className={leaving ? 'is-leaving' : ''} />}
export function useLeaving(value, ms = 200) {
  const [held, setHeld] = useState(value || null)
  useEffect(() => {
    if (value) {
      setHeld(value)
      return undefined
    }
    const t = setTimeout(() => setHeld(null), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return [value || held, !value && !!held]
}

// numbers glide to their new value instead of jumping (instant when the OS asks for reduced motion)
export function useCountUp(target, ms = 700) {
  const [v, setV] = useState(0)
  const cur = useRef(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      cur.current = target
      setV(target)
      return
    }
    const from = cur.current,
      t0 = performance.now()
    let raf
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms)
      cur.current = Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3)))
      setV(cur.current)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}
export const Num = ({ value }) => <>{useCountUp(Number(value) || 0)}</>
