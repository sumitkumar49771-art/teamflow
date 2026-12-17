import { useEffect, useState } from 'react'
import { AlertTriangle, BarChart3, CalendarDays, CheckCircle2, Clock, Cpu, Lightbulb, RefreshCw, Settings, Sparkles, TrendingUp, Users, Wand2 } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, Legend } from 'recharts'
import { api } from '../api'
import NoProjects from './NoProjects'

const card = 'rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm'
const field = 'min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm'
const head = 'mb-3 font-semibold text-slate-800'
const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const fixed = [['priority:High', 'Change priority to High'], ['priority:Low', 'Change priority to Low'], ['delay:2', 'Delay by 2 days'], ['delay:7', 'Delay by 7 days']]

export default function Impact() {
  const [projects, setProjects] = useState(null); const [pid, setPid] = useState(''); const [data, setData] = useState({ tasks: [], members: [] })
  const [taskId, setTaskId] = useState(''); const [change, setChange] = useState('priority:High'); const [r, setR] = useState(null)
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [full, setFull] = useState(false)
  const fail = (e) => setErr(e.response?.data?.message || 'Something went wrong')
  const load = (p) => api.get(`/projects/${p}/impact`).then((x) => setData(x.data)).catch(fail)

  useEffect(() => { api.get('/brain').then(({ data }) => { setProjects(data.projects); setPid(data.projects[0]?._id || '') }).catch((e) => { setProjects([]); fail(e) }) }, [])
  useEffect(() => { setData({ tasks: [], members: [] }); setTaskId(''); setR(null); setErr(''); if (pid) load(pid) }, [pid])
  useEffect(() => { setR(null); setErr('') }, [taskId, change])

  if (!projects?.length) return <NoProjects title="AI Impact Analyzer" loading={!projects} error={err} />
  const open = data.tasks.filter((t) => !t.done)
  const task = data.tasks.find((t) => t.id === taskId)
  const run = async () => {
    const [type, v] = change.split(':')
    setBusy(true); setErr('')
    try { setR((await api.post(`/projects/${pid}/impact`, { taskId, type, value: type === 'delay' ? +v : v })).data) } catch (e) { fail(e) }
    setBusy(false)
  }
  const toggle = async (dep) => {
    const dependsOn = task.dependsOn.includes(dep) ? task.dependsOn.filter((d) => d !== dep) : [...task.dependsOn, dep]
    setErr(''); setR(null)
    try { await api.put(`/projects/${pid}/impact/depends`, { taskId, dependsOn }); await load(pid) } catch (e) { fail(e) }
  }
  const stat = (Icon, tone, label, value, extra) => (
    <div className={`flex items-center gap-3 rounded-2xl border p-4 ${tone}`}><span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/70"><Icon size={24} /></span><div className="mr-auto"><p className="text-sm text-slate-700">{label}</p><p className="text-2xl font-bold">{value}</p></div>{extra}</div>)
  const pill = { red: 'bg-red-100 text-red-600', amber: 'bg-amber-100 text-amber-700', blue: 'bg-blue-100 text-blue-700' }
  const moved = r ? r.affected.filter((t) => t.moved).length : 0
  const last = r?.forecast.at(-1)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-5 overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b1550] via-[#1531a8] to-[#6d35e8] px-6 py-5 text-white">
        <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-blue-500 to-violet-500 shadow-lg"><Cpu size={44} /></span>
        <div className="mr-auto"><h1 className="text-2xl font-bold text-white sm:text-4xl"><span className="text-cyan-300">AI</span> Impact Analyzer</h1><p className="mt-1 text-indigo-100 sm:text-lg">Understand the impact before you make changes</p></div>
        <span className="hidden items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold lg:flex"><Sparkles size={16} className="text-amber-300" />Powered by TeamFlow AI</span>
        <svg aria-hidden viewBox="0 0 100 100" className="-mb-5 hidden h-28 w-28 md:block"><path d="M50 8v12" stroke="#a5b4fc" strokeWidth="3" /><circle cx="50" cy="8" r="4" fill="#22d3ee" /><rect x="18" y="20" width="64" height="46" rx="22" fill="#eef2ff" /><rect x="27" y="30" width="46" height="27" rx="13" fill="#0f172a" /><circle cx="40" cy="43" r="5" fill="#22d3ee" /><circle cx="60" cy="43" r="5" fill="#22d3ee" /><path d="M28 100c0-20 8-30 22-30s22 10 22 30z" fill="#c7d2fe" /></svg>
      </div>

      <div className={`${card} space-y-3`}>
        <div className="flex items-center gap-3"><Settings className="text-blue-600" /><div><h2 className="font-semibold text-slate-800">Analyze Change</h2><p className="text-xs text-slate-500">Select a task and a change to see its impact across the project.</p></div></div>
        <div className="flex flex-col gap-2 lg:flex-row">
          <select aria-label="Project" className={field} value={pid} onChange={(e) => setPid(e.target.value)}>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
          <select aria-label="Task" className={field} value={taskId} onChange={(e) => setTaskId(e.target.value)}><option value="">Select an open task</option>{open.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
          <select aria-label="Change" className={field} value={change} onChange={(e) => setChange(e.target.value)}>
            {fixed.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            {data.members.map((m) => <option key={m._id} value={`reassign:${m._id}`}>Reassign to {m.name}</option>)}
          </select>
          <button className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={!taskId || busy} onClick={run}><Wand2 size={16} />{busy ? 'Analyzing…' : 'Analyze Impact'}</button>
        </div>
        {task && <details className="text-sm"><summary className="cursor-pointer font-medium text-indigo-600">This task waits for ({task.dependsOn.length})</summary>
          <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">{data.tasks.filter((t) => t.id !== taskId).map((t) => <label key={t.id} className="flex gap-2"><input type="checkbox" disabled={!task.canEdit} checked={task.dependsOn.includes(t.id)} onChange={() => toggle(t.id)} />{t.title}</label>)}</div></details>}
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </div>

      {r && <div className="grid items-start gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <div className={card}>
            <div className="mb-3 flex flex-wrap items-center gap-2"><BarChart3 className="text-blue-600" /><h2 className="mr-auto font-semibold text-slate-800">Impact Analysis Results</h2><span className="text-xs text-slate-500">Analyzed: {new Date(r.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span><button aria-label="Analyze again" className="rounded-lg bg-indigo-50 p-1.5 text-indigo-700" disabled={busy} onClick={run}><RefreshCw size={14} /></button></div>
            <div className="grid gap-3 sm:grid-cols-3">
              {stat(AlertTriangle, 'border-red-100 bg-red-50 text-red-600', 'Affected Tasks', r.affected.length, moved > 0 && <span className="text-xs text-red-600">{moved} move later</span>)}
              {stat(CalendarDays, 'border-blue-100 bg-blue-50 text-blue-700', 'Deadline Impact', `+${r.delay} days`)}
              {stat(Users, 'border-emerald-100 bg-emerald-50 text-emerald-700', 'Team Impact', `${r.people.length} member${r.people.length === 1 ? '' : 's'}`, <div className="flex -space-x-2">{r.people.slice(0, 3).map((x) => <span key={x.id} title={x.name} className="grid h-8 w-8 place-items-center rounded-full border-2 border-white bg-indigo-600 text-xs font-bold text-white">{x.name?.[0]}</span>)}</div>)}
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-5">
            <div className={`${card} lg:col-span-3`}>
              <h2 className={head}>Dependency Graph</h2>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-0">
                <div className="flex items-center gap-2 self-center rounded-xl border border-blue-300 bg-blue-50 p-3 text-sm font-medium text-blue-800 sm:w-2/5"><Settings size={22} className="shrink-0" />{r.target.title}</div>
                {r.graph.length > 0 && <svg aria-hidden viewBox="0 0 40 100" preserveAspectRatio="none" className="hidden w-10 sm:block">{r.graph.map((t, i) => <path key={t.id} d={`M0 50 C20 50 20 ${(i + 0.5) * 100 / r.graph.length} 40 ${(i + 0.5) * 100 / r.graph.length}`} fill="none" stroke="#818cf8" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}</svg>}
                <ul className="grid flex-1 auto-rows-fr gap-2 sm:pl-1">{r.graph.map((t) => <li key={t.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-sm">{t.atRisk ? <AlertTriangle size={18} className="shrink-0 text-violet-600" /> : <Clock size={18} className="shrink-0 text-amber-500" />}<span className="flex-1">{t.title}{t.waitsFor.some((w) => w !== r.target.title) && <span className="block text-xs text-slate-500">waits for {t.waitsFor.join(', ')}</span>}</span><span className={`rounded-full px-2 py-0.5 text-xs ${t.atRisk ? pill.red : pill.blue}`}>{t.atRisk ? 'At Risk' : 'Depends'}</span></li>)}
                  {!r.graph.length && <li className="self-center px-3 text-sm text-slate-500">No dependent tasks. Mark them under “This task waits for”.</li>}</ul>
              </div>
            </div>
            <div className={`${card} lg:col-span-2`}>
              <h2 className={head}>Detailed Impact</h2>
              {[[CalendarDays, 'Project Timeline', `+${r.delay} days`, pill.red], [TrendingUp, 'Tasks Moved', moved + (r.target.moved ? 1 : 0), pill.amber], [Users, 'Team Members', `${r.people.length} affected`, pill.blue], [AlertTriangle, 'Risk Level', r.riskBefore.level === r.riskAfter.level ? r.riskAfter.level : `${r.riskBefore.level} → ${r.riskAfter.level}`, pill.amber]].map(([Icon, k, v, tone]) => <p key={k} className="flex items-center gap-2 border-t border-slate-100 py-2.5 text-sm first-of-type:border-0"><Icon size={16} className="text-indigo-500" /><span className="mr-auto text-slate-700">{k}</span><span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${tone}`}>{v}</span></p>)}
            </div>
          </div>
          <div className={card}>
            <h2 className={head}>Impact Forecast <span className="text-xs font-normal text-slate-500">(% of tasks planned to be finished)</span><span className="float-right flex gap-2 text-xs"><span className="rounded-md bg-violet-100 px-2 py-1 text-violet-700">After {last.after}%</span><span className="rounded-md bg-blue-100 px-2 py-1 text-blue-700">Current {last.current}%</span></span></h2>
            <div className="h-44"><ResponsiveContainer><AreaChart data={r.forecast}><XAxis dataKey="date" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} width={38} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11 }} /><Tooltip /><Legend />
              <Area type="monotone" dataKey="current" name="Current Plan" stroke="#2563eb" fill="#2563eb22" strokeWidth={2} dot={{ r: 3 }} /><Area type="monotone" dataKey="after" name="After Change" stroke="#9333ea" fill="#9333ea18" strokeWidth={2} dot={{ r: 3 }} /></AreaChart></ResponsiveContainer></div>
            <p className="mt-2 text-xs text-slate-500">Estimate rules: priority High delays the same person’s other work by 1 day; priority Low delays this task by 2 days; reassigning to a busier person adds up to 5 days. Tasks without a date use the project deadline, or one week.</p>
          </div>
        </div>
        <div className="space-y-4">
          <div className={card}>
            <h2 className={`${head} flex items-center gap-2`}><Lightbulb size={16} className="text-blue-600" />{r.ai ? 'AI Insights' : 'Insights'}</h2>
            <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">{r.insights.map((x, i) => <li key={i}>{x}</li>)}</ul>
            <button className="mt-4 w-full rounded-full bg-indigo-600 py-2 text-sm font-semibold text-white" onClick={() => setFull(!full)}>{full ? 'Hide Full Report' : 'View Full Report'}</button>
            {full && <ul className="mt-3 space-y-2 text-sm">{[r.target, ...r.affected].map((t) => <li key={t.id}><b>{t.title}</b><span className="block text-xs text-slate-500">{t.assignee} · {day(t.from)}{t.moved ? ` → ${day(t.to)}` : ' (no change)'}</span></li>)}</ul>}
          </div>
          <div className={card}>
            <h2 className={head}>Recommended Actions</h2>
            {r.actions.map((a) => <p key={a} className="flex gap-2 py-1.5 text-sm text-slate-700"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-500" />{a}</p>)}
          </div>
        </div>
      </div>}
    </div>
  )
}
