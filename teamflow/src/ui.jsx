import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

export const inputCls = 'w-full border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-400 bg-white'
export const btn = 'bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg px-3 py-2 inline-flex items-center gap-1.5'
export const btn2 = 'border border-slate-200 hover:bg-slate-50 text-sm rounded-lg px-3 py-2 inline-flex items-center gap-1.5'
export const card = 'bg-white rounded-xl p-4 border border-slate-100'
export const today = () => new Date().toISOString().slice(0, 10)
export const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '')
export const clock = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
export const initials = (n = '?') => n.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase()
export const statuses = ['Planning', 'In Progress', 'On Track', 'Review', 'Completed']
export const statusTone = { 'In Progress': 'text-blue-600', 'On Track': 'text-emerald-600', Review: 'text-purple-600', Planning: 'text-orange-500', Completed: 'text-slate-500' }
const grads = ['from-blue-900 to-blue-600', 'from-purple-700 to-fuchsia-500', 'from-emerald-600 to-teal-400', 'from-indigo-900 to-blue-700', 'from-rose-600 to-orange-400']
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
  <div className="rounded-full bg-indigo-100 text-indigo-700 grid place-items-center font-semibold shrink-0" style={{ width: size, height: size, fontSize: size / 2.8 }}>{initials(name)}</div>
)
export const Field = ({ label, children }) => (
  <label className="block mb-3 text-sm"><span className="block text-slate-600 mb-1">{label}</span>{children}</label>
)
export function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 grid place-items-center p-4" onMouseDown={onClose}>
      <div className="bg-white rounded-xl w-full max-w-md p-5 max-h-[90vh] overflow-y-auto" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex justify-between mb-4"><h3 className="font-semibold">{title}</h3><button onClick={onClose}><X size={18} /></button></div>
        {children}
      </div>
    </div>
  )
}

export const Skeleton = ({ className = '' }) => <div className={`skeleton rounded-lg ${className}`} aria-hidden="true" />

// numbers glide to their new value instead of jumping (instant when the OS asks for reduced motion)
export function useCountUp(target, ms = 700) {
  const [v, setV] = useState(0); const cur = useRef(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { cur.current = target; setV(target); return }
    const from = cur.current, t0 = performance.now(); let raf
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms); cur.current = Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3))); setV(cur.current)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}
export const Num = ({ value }) => <>{useCountUp(Number(value) || 0)}</>
