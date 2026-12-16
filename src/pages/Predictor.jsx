import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, FlaskConical, HeartPulse, Lightbulb, TrendingUp } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from 'recharts'
import { api } from '../api'
import NoProjects from './NoProjects'
import RiskHistory from './RiskHistory'

const colors = ['#f43f5e', '#fbbf24', '#3b82f6', '#a855f7']
const scenarios = [['Add 1 person', 1, 0], ['Add 2 people', 2, 0], ['Extend deadline by 7 days', 0, 7], ['Add 2 people and 7 days', 2, 7]]
const box = 'rounded-2xl border border-indigo-400/20 bg-slate-900/80 p-4 text-slate-100 shadow-lg'
const head = 'mb-3 flex items-center gap-2 text-sm font-semibold text-white'
const field = 'w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-sm text-white'
const tones = { High: 'text-red-400', Medium: 'text-amber-400', Low: 'text-emerald-400' }
const date = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not enough data')

export default function Predictor() {
  const [projects, setProjects] = useState([]); const [id, setId] = useState(''); const [loaded, setLoaded] = useState(false)
  const [r, setR] = useState(null); const [add, setAdd] = useState(0); const [days, setDays] = useState(0)
  const [pick, setPick] = useState(1); const [advice, setAdvice] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const fail = (e) => setErr(e.response?.data?.message || 'Something went wrong')

  useEffect(() => { api.get('/brain').then(({ data }) => { setProjects(data.projects); setId(data.projects[0]?._id || '') }).catch(fail).finally(() => setLoaded(true)) }, [])
  useEffect(() => { setAdd(0); setDays(0); setAdvice(''); setR(null) }, [id])
  useEffect(() => {
    if (!id) return
    let live = true
    setErr('')
    api.get(`/projects/${id}/risk`, { params: { add, days } }).then((x) => live && setR(x.data)).catch(fail)
    return () => { live = false }
  }, [id, add, days])

  const coach = async () => { setBusy(true); setErr(''); try { setAdvice((await api.post(`/projects/${id}/risk/advice`)).data.answer) } catch (e) { fail(e) } setBusy(false) }
  const report = () => {
    const name = projects.find((p) => p._id === id)?.name
    const text = [`Risk report: ${name}`, date(new Date()), `Risk: ${r.score ?? '-'} / 100 (${r.level})`, `Predicted completion: ${date(r.finish)}`, `Progress: ${r.progress}%`, '', 'Reasons:', ...r.reasons, '', 'Actions:', ...r.actions].join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = `${name}-risk.txt`; a.click(); URL.revokeObjectURL(a.href)
  }

  if (!loaded || !projects.length) return <NoProjects title="Project Failure Predictor" loading={!loaded} error={err} />
  const tone = tones[r?.level] || 'text-slate-400'
  const parts = r?.breakdown.filter((b) => b.value) || []
  return (
    <div className="space-y-4 rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 p-4 text-slate-100 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto"><h1 className="text-2xl font-bold text-white">Project Failure Predictor</h1><p className="text-sm text-indigo-200">Risk analysis from your live tasks</p></div>
        <select aria-label="Project" className="rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-sm text-white" value={id} onChange={(e) => setId(e.target.value)}>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
        {r && <button onClick={report} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white hover:bg-white/10"><Download size={15} />Export report</button>}
      </div>
      <RiskHistory projects={projects} />
      {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
      {!r && !err && <p role="status" className="text-sm text-slate-400">Calculating risk…</p>}
      {r && <>
        <div className="grid gap-4 xl:grid-cols-3">
          {r.fixes?.length > 0 && <div className={`${box} col-span-full`}>
            <h2 className={head}>Fix first</h2>
            <p className="mb-3 text-xs text-indigo-200">What the risk score would become if you take one of these steps.</p>
            <ol className="space-y-2">{r.fixes.map((f, i) => (
              <li key={f.label} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-indigo-500/40 text-xs font-bold">{i + 1}</span>
                <span className="min-w-0 flex-1">{f.label}</span>
                <span className="tabular-nums">{r.score} → <b className="text-emerald-300">{f.score}</b></span>
              </li>))}</ol>
          </div>}
          <div className={`rounded-2xl border p-5 shadow-lg ${r.level === 'High' ? 'border-red-500/50 bg-gradient-to-br from-red-950 to-slate-900 shadow-red-900/40' : 'border-indigo-400/20 bg-slate-900/80'}`}>
            <div className="flex items-center gap-4"><AlertTriangle size={52} className={tone} />
              <div><p className="text-sm text-slate-300">Overall risk score</p><p className={`text-5xl font-bold ${tone}`}>{r.score ?? '–'}<span className="text-base text-slate-400"> / 100</span></p></div></div>
            <p className={`mt-3 inline-block rounded-full bg-white/10 px-3 py-1 text-sm font-semibold ${tone}`}>{r.level}{r.score !== null && ' risk'}</p>
            <p className="mt-4 text-sm text-slate-400">Predicted completion</p><p className="font-semibold">{date(r.finish)}{r.delay > 0 && <span className="ml-3 text-red-400">{r.delay} day(s) delay</span>}</p></div>
          <div className={box}><h2 className={head}><TrendingUp size={16} />Risk trend (estimate)</h2>
            <div className="h-44"><ResponsiveContainer><AreaChart data={r.trend}><XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} /><YAxis domain={[0, 100]} width={28} tick={{ fontSize: 10, fill: '#94a3b8' }} /><Tooltip contentStyle={{ color: '#0f172a' }} /><Area dataKey="score" stroke="#f43f5e" strokeWidth={3} fill="#f43f5e33" dot={{ r: 3 }} /></AreaChart></ResponsiveContainer></div></div>
          <div className={box}><h2 className={head}>Risk breakdown</h2>
            <div className="flex items-center gap-3">
              <div className="relative h-36 w-36 shrink-0"><ResponsiveContainer><PieChart><Pie data={parts.length ? parts : [{ value: 1 }]} dataKey="value" innerRadius={46} outerRadius={68} stroke="none">{(parts.length ? parts : [null]).map((b, i) => <Cell key={i} fill={b ? colors[r.breakdown.indexOf(b)] : '#334155'} />)}</Pie></PieChart></ResponsiveContainer>
                <p className="absolute inset-0 flex items-center justify-center text-2xl font-bold">{r.score ?? '–'}</p></div>
              <div className="flex-1 space-y-2 text-xs">{r.breakdown.map((b, i) => <p key={b.name} className="flex items-center gap-2"><span className="h-3 w-3 rounded" style={{ background: colors[i] }} /><span className="mr-auto">{b.name}</span><b>{b.value}/{b.max}</b></p>)}</div>
            </div></div>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className={box}><h2 className={head}><AlertTriangle size={16} className="text-red-400" />Risk analysis</h2>
            {r.reasons.length ? <div className="space-y-1 rounded-xl border border-red-500/30 bg-red-500/10 p-3">{r.reasons.map((x) => <p key={x} className="text-sm">• {x}</p>)}</div> : <p className="text-sm">No risk signals right now.</p>}</div>
          <div className={box}><h2 className={head}><Lightbulb size={16} className="text-amber-300" />Recommended actions</h2>
            {r.actions.map((x) => <p key={x} className="mb-2 flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-sm"><CheckCircle2 size={16} className="shrink-0 text-indigo-400" />{x}</p>)}
            <button disabled={busy} onClick={coach} className="mt-1 rounded-lg bg-indigo-500 px-3 py-2 text-sm text-white disabled:opacity-50">{busy ? 'Thinking…' : 'Ask AI for advice'}</button>
            {advice && <p className="mt-2 whitespace-pre-wrap text-sm text-indigo-200">{advice.replace(/\*\*/g, '')}</p>}</div>
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          <div className={box}><h2 className={head}><FlaskConical size={16} className="text-purple-400" />What-if simulator</h2>
            <select aria-label="Scenario" className={field} value={pick} onChange={(e) => { setPick(+e.target.value); setAdd(0); setDays(0) }}>{scenarios.map(([name], i) => <option key={name} value={i}>{name}</option>)}</select>
            <button onClick={() => { setAdd(scenarios[pick][1]); setDays(scenarios[pick][2]) }} className="mt-2 w-full rounded-lg bg-indigo-500 py-2 text-sm font-medium text-white hover:bg-indigo-400">Simulate</button>
            {r.simulated && <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">Risk {r.score ?? '–'} → {r.simulated.score ?? '–'} ({r.simulated.level})<br />Completion: {date(r.simulated.finish)}</div>}
            <p className="mt-2 text-xs text-slate-400">An estimate. It does not change your project.</p></div>
          <div className={box}><h2 className={head}><AlertTriangle size={16} className="text-red-400" />Critical tasks</h2>{!r.critical.length && <p className="text-sm text-slate-400">None.</p>}{r.critical.map((t, i) => (
            <div key={i} className="flex items-center gap-2 border-t border-white/10 py-2 text-sm"><span className="mr-auto truncate">{t.title}<span className="block text-xs text-slate-400">{t.assignee}</span></span><span className={`rounded-full px-2 py-0.5 text-xs ${t.overdue ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'}`}>{t.overdue ? 'Overdue' : 'High'}</span></div>))}</div>
          <div className={box}><h2 className={head}><HeartPulse size={16} className="text-emerald-400" />Project health</h2>
            <p className={`text-sm font-semibold ${tone}`}>{{ High: 'At risk', Medium: 'Needs attention', Low: 'Healthy' }[r.level] || 'Not enough data'}</p>
            {[['Complete', r.progress, 'bg-emerald-400'], ['Busiest member load', r.load, 'bg-rose-400']].map(([name, v, c]) => (
              <div key={name} className="mt-4 text-xs"><p className="flex justify-between"><span>{name}</span><b>{v}%</b></p><div className="mt-1 h-2 rounded bg-white/10"><div className={`h-2 rounded ${c}`} style={{ width: `${v}%` }} /></div></div>))}
            <p className="mt-2 text-xs text-slate-400">100% load means 6 or more open tasks.</p></div>
        </div>
      </>}
    </div>
  )
}
