import { useEffect, useState } from 'react'
import { AlertTriangle, CalendarDays, CheckCircle2, Cpu, Lightbulb, Users, Wand2 } from 'lucide-react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend } from 'recharts'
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
  const stat = (Icon, tone, label, value) => (
    <div className={`flex items-center gap-3 rounded-2xl border p-4 ${tone}`}><Icon size={26} /><div><p className="text-sm text-slate-600">{label}</p><p className="text-2xl font-bold">{value}</p></div></div>)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-slate-900 via-blue-900 to-violet-700 p-6 text-white">
        <Cpu size={44} /><div><h1 className="text-2xl font-bold text-white sm:text-3xl">AI Impact Analyzer</h1><p className="text-indigo-100">Understand the impact before you make changes</p></div>
      </div>

      <div className={`${card} space-y-3`}>
        <h2 className="font-semibold text-slate-800">Analyze Change</h2>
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
            <h2 className={head}>Impact Analysis Results <span className="float-right text-xs font-normal text-slate-500">Analyzed: {new Date(r.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span></h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {stat(AlertTriangle, 'border-red-100 bg-red-50 text-red-600', 'Affected Tasks', r.affected.length)}
              {stat(CalendarDays, 'border-blue-100 bg-blue-50 text-blue-700', 'Deadline Impact', `+${r.delay} days`)}
              {stat(Users, 'border-emerald-100 bg-emerald-50 text-emerald-700', 'Team Impact', `${r.people.length} members`)}
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-5">
            <div className={`${card} lg:col-span-3`}>
              <h2 className={head}>Dependency Graph</h2>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <p className="rounded-xl border border-blue-300 bg-blue-50 p-3 text-sm font-medium text-blue-800 sm:w-2/5">{r.target.title}</p>
                <span aria-hidden className="text-center text-slate-400">→</span>
                <ul className="flex-1 space-y-2">{r.graph.map((t) => <li key={t.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 text-sm"><span className="flex-1">{t.title}<span className="block text-xs text-slate-500">waits for {t.waitsFor.join(', ')}</span></span><span className={`rounded-full px-2 py-0.5 text-xs ${t.atRisk ? 'bg-red-100 text-red-700' : 'bg-indigo-100 text-indigo-700'}`}>{t.atRisk ? 'At Risk' : 'Depends'}</span></li>)}
                  {!r.graph.length && <li className="text-sm text-slate-500">No dependent tasks. Mark them under “This task waits for”.</li>}</ul>
              </div>
            </div>
            <div className={`${card} lg:col-span-2`}>
              <h2 className={head}>Detailed Impact</h2>
              {[['Project Timeline', `+${r.delay} days`], ['Tasks moved', r.affected.filter((t) => t.moved).length + (r.target.moved ? 1 : 0)], ['Team Members', `${r.people.length} affected`], ['Risk Level', `${r.riskBefore.level} → ${r.riskAfter.level}`]].map(([k, v]) => <p key={k} className="flex justify-between gap-2 border-t border-slate-100 py-2.5 text-sm first-of-type:border-0"><span className="text-slate-600">{k}</span><span className="font-semibold">{v}</span></p>)}
            </div>
          </div>
          <div className={card}>
            <h2 className={head}>Impact Forecast <span className="text-xs font-normal text-slate-500">(% of tasks planned to be finished)</span></h2>
            <div className="h-48"><ResponsiveContainer><LineChart data={r.forecast}><XAxis dataKey="date" tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} width={32} tick={{ fontSize: 11 }} /><Tooltip /><Legend />
              <Line dataKey="current" name="Current Plan" stroke="#2563eb" strokeWidth={2} /><Line dataKey="after" name="After Change" stroke="#9333ea" strokeWidth={2} strokeDasharray="6 4" /></LineChart></ResponsiveContainer></div>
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
