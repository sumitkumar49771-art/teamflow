import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { CheckCheck, Trash2, BellRing } from 'lucide-react'
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { markAllRead, clearNotifications, COLS } from '../store'
import { card, btn2, weekly, progressOf } from '../ui'
import { NotifRow, dayLabel } from './notifUi'

export function Notifications() {
  const dispatch = useDispatch(); const items = useSelector((s) => s.notifications.items)
  const [tab, setTab] = useState('all')
  const unread = items.filter((n) => !n.read).length
  const list = tab === 'unread' ? items.filter((n) => !n.read) : items
  const groups = []
  list.forEach((n) => { const g = dayLabel(n.time); const last = groups[groups.length - 1]; if (last?.g === g) last.rows.push(n); else groups.push({ g, rows: [n] }) })
  const off = 'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent'
  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold">Notifications {unread > 0 && <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-600">{unread} new</span>}</h1>
          <p className="mt-1 text-sm text-slate-500">Updates on your tasks and projects. Click any one to jump straight to it.</p>
        </div>
        <div className="flex gap-2">
          <button className={`${btn2} ${off}`} disabled={unread === 0} onClick={() => dispatch(markAllRead())}><CheckCheck size={15} /> Mark all read</button>
          <button className={`${btn2} ${off} hover:text-red-600`} disabled={items.length === 0} onClick={() => window.confirm('Clear all notifications?') && dispatch(clearNotifications())}><Trash2 size={15} /> Clear all</button>
        </div>
      </div>
      <div className="mb-4 inline-flex gap-1 rounded-xl bg-slate-200/60 p-1 text-sm">
        {[['all', 'All', items.length], ['unread', 'Unread', unread]].map(([k, l, c]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 font-medium transition ${tab === k ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            {l}<span className={`rounded-full px-1.5 text-[10px] ${tab === k ? 'bg-indigo-100' : 'bg-slate-200'}`}>{c}</span></button>))}
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white">
        {list.length === 0 && (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-500"><BellRing size={26} /></div>
            <p className="font-semibold text-slate-700">{tab === 'unread' ? 'No unread notifications' : "You're all caught up"}</p>
            <p className="mt-1 text-sm text-slate-400">{tab === 'unread' ? 'Everything has been read.' : 'New task assignments, comments and project updates will show up here.'}</p>
          </div>
        )}
        {groups.map(({ g, rows }) => (
          <section key={g}>
            <p className="border-b border-t border-slate-100 bg-slate-50/80 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400 first:border-t-0">{g}</p>
            <div className="divide-y divide-slate-100">{rows.map((n) => <NotifRow key={n.id} n={n} />)}</div>
          </section>
        ))}
      </div>
    </>
  )
}

const pc = { High: '#ef4444', Medium: '#f59e0b', Low: '#10b981' }
export function Analytics() {
  const tasks = useSelector((s) => s.tasks); const projects = useSelector((s) => s.projects)
  const byCol = COLS.map((c) => ({ name: c, v: tasks.filter((t) => t.col === c).length }))
  const byPrio = Object.keys(pc).map((p) => ({ name: p, v: tasks.filter((t) => t.priority === p).length }))
  return (
    <>
      <h1 className="text-2xl font-bold mb-4">Analytics</h1>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className={card}><h2 className="font-semibold text-sm mb-2">Tasks by status</h2>
          <div className="h-56"><ResponsiveContainer><BarChart data={byCol}><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={24} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="v" name="Tasks" fill="#6366f1" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
        <div className={card}><h2 className="font-semibold text-sm mb-2">Tasks completed per week</h2>
          <div className="h-56"><ResponsiveContainer><LineChart data={weekly(tasks)}><XAxis dataKey="w" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={24} tick={{ fontSize: 11 }} /><Tooltip /><Line type="monotone" dataKey="v" name="Completed" stroke="#6366f1" strokeWidth={2} /></LineChart></ResponsiveContainer></div></div>
        <div className={card}><h2 className="font-semibold text-sm mb-2">Priority split</h2>
          <div className="h-56"><ResponsiveContainer><PieChart><Pie data={byPrio} dataKey="v" nameKey="name" outerRadius={80} label>{byPrio.map((d) => <Cell key={d.name} fill={pc[d.name]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div></div>
        <div className={card}><h2 className="font-semibold text-sm mb-3">Project progress</h2>
          {projects.length === 0 && <p className="text-sm text-slate-500">No projects yet.</p>}
          {projects.map((p) => { const v = progressOf(tasks, p.id); return (
            <div key={p.id} className="mb-3"><div className="flex justify-between text-xs mb-1"><span>{p.name}</span><span>{v}%</span></div>
              <div className="h-1.5 rounded bg-slate-100"><div className="h-full rounded bg-indigo-500" style={{ width: `${v}%` }} /></div></div>) })}
        </div>
      </div>
    </>
  )
}
