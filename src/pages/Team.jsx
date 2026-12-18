import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { Users, ShieldCheck, Wifi, ListChecks, Search, ChevronDown, ChevronLeft, ChevronRight, MessageSquare, Eye, Crown, Mail, CheckCheck } from 'lucide-react'
import { useMe } from '../store'
import { Avatar, Modal, Num, today, fmt } from '../ui'
import { dkInput, Meter } from './projectParts'

const PER_PAGE = 6
const tick = { fontSize: 12, fill: '#9aa3d0' }
const late = (t) => t.col !== 'Done' && !!t.due && t.due < today()
const FILTERS = ['All', 'Admins', 'Members', 'Online']
const SORTS = { name: 'Name A–Z', open: 'Most open tasks', done: 'Most completed', load: 'Workload' }
const badge = { 'To Do': 'bg-slate-500/25 text-slate-200', 'In Progress': 'bg-blue-600 text-white', Review: 'bg-purple-600 text-white', Done: 'bg-emerald-600 text-white' }
const accessTone = { admin: 'bg-violet-500/20 text-violet-300', member: 'bg-sky-500/15 text-sky-300' }

function MemberTasks({ m, tasks, onClose }) {
  const mine = tasks.filter((t) => t.assignee === m.id).sort((a, b) => (a.col === 'Done') - (b.col === 'Done') || (a.due || '9999').localeCompare(b.due || '9999'))
  return (
    <Modal title={`${m.name}'s tasks`} onClose={onClose} dark wide>
      <p className="mb-3 text-xs text-slate-400">You see the tasks of projects you share with {m.name.split(' ')[0]}.</p>
      {mine.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No visible tasks assigned.</p> : (
        <ul className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto">{mine.map((t) => (
          <li key={t.id} className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5">
            <span className="min-w-0 flex-1"><span className={`block truncate text-sm font-medium ${t.col === 'Done' ? 'text-slate-400 line-through' : 'text-white'}`}>{t.title}</span><span className={`text-xs ${late(t) ? 'text-red-400' : 'text-slate-400'}`}>{t.due ? fmt(t.due) : 'No deadline'}{late(t) && ' · overdue'}</span></span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs ${badge[t.col]}`}>{t.col}</span></li>))}</ul>)}
    </Modal>
  )
}

export default function Team() {
  const me = useMe(); const nav = useNavigate()
  const team = useSelector((s) => s.team); const tasks = useSelector((s) => s.tasks); const online = useSelector((s) => s.online)
  const [filter, setFilter] = useState('All'); const [q, setQ] = useState(''); const [sort, setSort] = useState('name'); const [page, setPage] = useState(1); const [view, setView] = useState(null)

  const people = useMemo(() => team.map((m) => {
    const mine = tasks.filter((t) => t.assignee === m.id); const done = mine.filter((t) => t.col === 'Done').length
    return { ...m, open: mine.length - done, done, overdue: mine.filter(late).length, total: mine.length, on: !!online[m.id] || m.id === me.id }
  }), [team, tasks, online, me.id])

  const maxOpen = Math.max(1, ...people.map((p) => p.open))
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const by = { name: (a, b) => a.name.localeCompare(b.name), open: (a, b) => b.open - a.open, done: (a, b) => b.done - a.done, load: (a, b) => b.overdue - a.overdue || b.open - a.open }[sort]
    return people.filter((p) => (filter === 'All' || (filter === 'Admins' ? p.access === 'admin' : filter === 'Members' ? p.access !== 'admin' : p.on)) && (!needle || `${p.name} ${p.email} ${p.role}`.toLowerCase().includes(needle))).sort(by)
  }, [people, filter, q, sort])
  const pageCount = Math.max(1, Math.ceil(shown.length / PER_PAGE)); const cur = Math.min(page, pageCount); const rows = shown.slice((cur - 1) * PER_PAGE, cur * PER_PAGE)
  const reset = (fn) => (v) => { fn(v); setPage(1) }
  const count = (f) => people.filter((p) => f === 'All' || (f === 'Admins' ? p.access === 'admin' : f === 'Members' ? p.access !== 'admin' : p.on)).length

  const stats = [
    ['Total Members', Users, people.length, 'border-blue-500/50 from-blue-600/25', 'bg-blue-600'],
    ['Admins', ShieldCheck, people.filter((p) => p.access === 'admin').length, 'border-violet-500/50 from-violet-600/25', 'bg-violet-600'],
    ['Online Now', Wifi, people.filter((p) => p.on).length, 'border-emerald-500/50 from-emerald-600/25', 'bg-emerald-600'],
    ['Open Tasks', ListChecks, people.reduce((a, p) => a + p.open, 0), 'border-amber-500/50 from-amber-600/25', 'bg-amber-500'],
  ]
  const chart = people.slice(0, 12).map((p) => ({ name: p.name.split(' ')[0], Open: p.open, Done: p.done }))
  const viewing = view && people.find((p) => p.id === view)

  return (
    <div className="pj-page mx-auto flex max-w-[1500px] flex-col gap-4">
      <div className="flex items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-600/40 sm:h-[72px] sm:w-[72px]"><Users size={30} /></span>
        <div><h1 className="text-2xl font-bold text-white sm:text-3xl">Team</h1><p className="text-sm text-slate-300">{people.length} member{people.length === 1 ? '' : 's'}. Teammates join by registering on the sign-up page.</p></div>
      </div>

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, Icon, n, tone, dot]) => (
          <div key={label} className={`lift flex items-center gap-4 rounded-2xl border bg-gradient-to-br to-[#0f1538] p-4 ${tone}`}>
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full text-white shadow-lg ${dot}`}><Icon size={26} /></span>
            <span><span className="block text-base font-medium text-slate-100">{label}</span><span className="block text-3xl font-bold text-white"><Num value={n} /></span></span>
          </div>))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 flex-wrap gap-2" role="tablist" aria-label="Filter members">
          {FILTERS.map((f) => <button key={f} role="tab" aria-selected={filter === f} type="button" onClick={() => reset(setFilter)(f)}
            className={`rounded-full px-4 py-2 text-sm font-medium ${filter === f ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/40' : 'border border-indigo-400/20 bg-[#101744] text-slate-200 hover:bg-[#1b2461]'}`}>{f} ({count(f)})</button>)}
        </div>
        <label className="relative min-w-[12rem] flex-1 sm:max-w-xs"><span className="sr-only">Search members</span><Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-300" />
          <input value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder="Search members..." className={`${dkInput} !rounded-full !py-2.5 pl-10`} /></label>
        <label className="relative"><span className="sr-only">Sort members</span>
          <select value={sort} onChange={(e) => reset(setSort)(e.target.value)} className="appearance-none rounded-full border border-indigo-400/25 bg-[#101744] py-2.5 pl-4 pr-10 text-sm text-slate-100 outline-none hover:border-indigo-400/50">
            {Object.entries(SORTS).map(([k, l]) => <option key={k} value={k}>Sort: {l}</option>)}</select>
          <ChevronDown size={14} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-300" /></label>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="overflow-hidden rounded-2xl border border-indigo-400/20 bg-[#0f1538]/80">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead><tr className="text-sm text-slate-300">{['Member', 'Role', 'Open tasks', 'Completed', 'Workload', 'Actions'].map((h, i) => <th key={h} className={`py-3.5 pr-3 font-medium ${i === 0 ? 'pl-4' : ''}`}>{h}</th>)}</tr></thead>
              <tbody>{rows.map((p) => (
                <tr key={p.id} className="row-in border-t border-white/[.07] transition-colors hover:bg-white/[.03]">
                  <td className="py-3 pl-4 pr-3"><div className="flex items-center gap-3">
                    <span className="relative"><Avatar name={p.name} size={38} /><i title={p.on ? 'Online' : 'Offline'} className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[#0f1538] ${p.on ? 'bg-emerald-500' : 'bg-slate-500'}`} /></span>
                    <div className="min-w-0"><p className="flex items-center gap-1.5 text-sm font-semibold text-white">{p.name}{p.id === me.id && <span className="rounded bg-indigo-500/25 px-1.5 text-[10px] font-medium text-indigo-200">You</span>}{p.access === 'admin' && <Crown size={12} className="text-amber-400" />}</p><p className="truncate text-xs text-slate-400">{p.email}</p></div></div></td>
                  <td className="py-3 pr-3"><span className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${accessTone[p.access] || accessTone.member}`}>{p.access}</span><p className="mt-1 text-xs text-slate-400">{p.role}</p></td>
                  <td className="py-3 pr-3 text-sm font-semibold text-white">{p.open}{p.overdue > 0 && <span className="ml-2 rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-medium text-red-300">{p.overdue} overdue</span>}</td>
                  <td className="py-3 pr-3 text-sm text-emerald-300">{p.done}</td>
                  <td className="w-40 py-3 pr-3"><div className="flex items-center gap-2"><Meter value={Math.round((100 * p.open) / maxOpen)} color={p.overdue ? '#ef4444' : 'linear-gradient(90deg,#6366f1,#8b5cf6)'} /><span className="w-8 text-right text-xs text-slate-400">{p.total}</span></div></td>
                  <td className="py-3 pr-4"><div className="flex items-center gap-1.5 text-slate-300">
                    <button type="button" onClick={() => setView(p.id)} aria-label={`View ${p.name}'s tasks`} title="View tasks" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10 hover:text-white"><Eye size={16} /></button>
                    {p.id !== me.id && <button type="button" onClick={() => nav('/chat')} aria-label={`Message ${p.name}`} title="Message" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10 hover:text-white"><MessageSquare size={15} /></button>}
                    <a href={`mailto:${p.email}`} aria-label={`Email ${p.name}`} title="Email" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10 hover:text-white"><Mail size={15} /></a></div></td>
                </tr>))}</tbody>
            </table>
          </div>
          {rows.length === 0 && <p className="px-4 py-12 text-center text-sm text-slate-400">No members match these filters.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[.07] px-4 py-3 text-sm text-slate-300">
            <span>{shown.length ? `Showing ${(cur - 1) * PER_PAGE + 1}–${Math.min(cur * PER_PAGE, shown.length)} of ${shown.length} members` : 'Showing 0 members'}</span>
            <nav aria-label="Pages" className="flex items-center gap-1.5">
              <button type="button" disabled={cur === 1} onClick={() => setPage(cur - 1)} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-lg border border-indigo-400/25 bg-[#101744] hover:bg-[#1b2461]"><ChevronLeft size={15} /></button>
              <span className="px-2 text-slate-200">{cur} / {pageCount}</span>
              <button type="button" disabled={cur === pageCount} onClick={() => setPage(cur + 1)} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-lg border border-indigo-400/25 bg-[#101744] hover:bg-[#1b2461]"><ChevronRight size={15} /></button>
            </nav>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
          <section className="rounded-2xl border border-indigo-400/20 bg-[#0f1538]/80 p-4">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-white"><CheckCheck size={17} className="text-violet-400" />Workload</h2>
            <div className="h-56"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{ left: -18, right: 4 }}>
              <CartesianGrid stroke="rgba(255,255,255,.08)" vertical={false} /><XAxis dataKey="name" tick={tick} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,.12)' }} /><YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,.05)' }} contentStyle={{ background: '#2a2f8f', border: 'none', borderRadius: 10, color: '#fff', fontSize: 12 }} itemStyle={{ color: '#fff' }} labelStyle={{ color: '#c7d2fe' }} />
              <Bar dataKey="Open" stackId="a" fill="#6366f1" /><Bar dataKey="Done" stackId="a" fill="#34d399" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
            <p className="mt-2 flex gap-4 text-xs text-slate-300"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-indigo-500" />Open</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-emerald-400" />Done</span></p>
          </section>
          <section className="rounded-2xl border border-indigo-400/20 bg-[#0f1538]/80 p-4">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-white"><Wifi size={17} className="text-violet-400" />Online now</h2>
            {people.filter((p) => p.on).length === 0 ? <p className="text-sm text-slate-400">Nobody is online.</p> : (
              <ul className="space-y-2.5">{people.filter((p) => p.on).slice(0, 6).map((p) => <li key={p.id} className="flex items-center gap-3"><Avatar name={p.name} size={30} /><span className="min-w-0 flex-1 truncate text-sm text-slate-100">{p.name}{p.id === me.id && ' (you)'}</span><i className="h-2 w-2 rounded-full bg-emerald-500" /></li>)}</ul>)}
          </section>
        </div>
      </div>
      {viewing && <MemberTasks m={viewing} tasks={tasks} onClose={() => setView(null)} />}
    </div>
  )
}
