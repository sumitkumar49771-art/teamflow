import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, ArrowUp, ArrowDown, BookOpen, Brain, CheckCircle2, ChevronDown, Clock, Cpu, Download, FlaskConical, FolderOpen, Gauge, Info, LineChart as LineIcon, Link2, Loader2, RefreshCw, ShieldCheck, Sparkles, Trophy, Users, Lightbulb, CalendarDays } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, ReferenceArea, ReferenceDot, CartesianGrid } from 'recharts'
import { api } from '../api'
import NoProjects from './NoProjects'

// Risk Predictor. Every number comes from the server (utils/risk.js); the graph is made only of risk records saved in MongoDB.
const box = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm'
const select = 'w-full appearance-none bg-transparent py-2.5 pr-8 text-sm font-semibold text-slate-800 outline-none'
const tones = {
  High: { text: 'text-red-600', card: 'border-red-200 bg-gradient-to-br from-red-50 to-rose-50', ring: '#ef4444', chip: 'bg-red-100 text-red-700' },
  Medium: { text: 'text-amber-600', card: 'border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50', ring: '#f59e0b', chip: 'bg-amber-100 text-amber-700' },
  Low: { text: 'text-emerald-600', card: 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50', ring: '#10b981', chip: 'bg-emerald-100 text-emerald-700' },
}
const none = { text: 'text-slate-500', card: 'border-slate-200 bg-slate-50', ring: '#94a3b8', chip: 'bg-slate-100 text-slate-600' }
const factorUi = { deadline: [Clock, '#ef4444', 'bg-red-50 text-red-500'], resource: [Users, '#3b82f6', 'bg-blue-50 text-blue-500'], dependencies: [Link2, '#f97316', 'bg-orange-50 text-orange-500'], scope: [RefreshCw, '#22c55e', 'bg-green-50 text-green-500'], workload: [Gauge, '#a855f7', 'bg-purple-50 text-purple-500'] }
const periods = [[1, '1M', 'Last month'], [3, '3M', 'Last 3 months'], [6, '6M', 'Last 6 months'], [12, '1Y', 'Last 12 months']]
const scenarios = [['Add 1 person', 1, 0], ['Add 2 people', 2, 0], ['Extend deadline by 7 days', 0, 7], ['Add 2 people and 7 days', 2, 7]]
const date = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not enough data')
const short = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const delta = (v, unit = ' pts') => (v === null || v === undefined ? null : { up: v > 0, text: v === 0 ? 'No change' : `${v > 0 ? '+' : '−'}${Math.abs(v)}${unit}` })

function Spark({ data, color }) {
  if (data.length < 2) return null
  return <div className="hidden h-14 w-20 shrink-0 2xl:block"><ResponsiveContainer><AreaChart data={data}><Area dataKey="v" stroke={color} fill={color} fillOpacity={0.15} strokeWidth={2} dot={false} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
}
function Change({ d, since, goodWhenUp }) {
  if (!d) return <p className="text-xs text-slate-400">Needs 2 saved days</p>
  const bad = d.up !== !!goodWhenUp && d.text !== 'No change'
  return <p className={`flex items-center gap-1 text-xs font-medium ${d.text === 'No change' ? 'text-slate-500' : bad ? 'text-red-600' : 'text-emerald-600'}`}>{d.text !== 'No change' && (d.up ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}{d.text}<span className="font-normal text-slate-400">since {short(since)}</span></p>
}
function Ring({ score, color }) {
  const c = 2 * Math.PI * 38
  return (
    <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0 -rotate-90" role="img" aria-label={`Risk score ${score ?? 'not available'}`}>
      <circle cx="50" cy="50" r="38" fill="none" stroke="#e2e8f0" strokeWidth="10" />
      {score !== null && <circle cx="50" cy="50" r="38" fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c * score / 100} ${c}`} />}
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central" transform="rotate(90 50 50)" className="fill-slate-800 text-[22px] font-bold">{score === null ? '–' : `${score}%`}</text>
    </svg>
  )
}

// banner picture: the TeamFlow robot holding a shield
function Robot() {
  return (
    <svg aria-hidden viewBox="0 0 170 130" className="absolute bottom-0 right-2 hidden h-full max-h-36 md:block">
      <defs><linearGradient id="rbBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#a5b4fc" /></linearGradient>
        <linearGradient id="rbShield" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#67e8f9" /><stop offset="1" stopColor="#2563eb" /></linearGradient></defs>
      <circle cx="100" cy="62" r="60" fill="#60a5fa" opacity=".18" />
      <path d="M68 130c0-30 14-44 40-44s40 14 40 44z" fill="url(#rbBody)" /><circle cx="108" cy="110" r="8" fill="#22d3ee" />
      <path d="M108 8v14" stroke="#c7d2fe" strokeWidth="4" /><circle cx="108" cy="8" r="5" fill="#22d3ee" />
      <rect x="62" y="40" width="14" height="30" rx="7" fill="#3b82f6" /><rect x="140" y="40" width="14" height="30" rx="7" fill="#3b82f6" />
      <rect x="69" y="20" width="78" height="68" rx="32" fill="url(#rbBody)" /><rect x="79" y="34" width="58" height="40" rx="19" fill="#0b1230" />
      <path d="M90 53q7-10 14 0M113 53q7-10 14 0" stroke="#22d3ee" strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M101 63q7 6 14 0" stroke="#22d3ee" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M38 52l28 10v22c0 20-12 32-28 40-16-8-28-20-28-40V62z" fill="url(#rbShield)" stroke="#e0f2fe" strokeWidth="3" />
      <path d="M26 88l9 9 17-19" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="66" cy="100" r="9" fill="url(#rbBody)" />
    </svg>
  )
}

export default function Predictor() {
  const [projects, setProjects] = useState([]); const [id, setId] = useState(''); const [loaded, setLoaded] = useState(false)
  const [r, setR] = useState(null); const [months, setMonths] = useState(3); const [add, setAdd] = useState(0); const [days, setDays] = useState(0); const [pick, setPick] = useState(0)
  const [thisMonth, setThisMonth] = useState(false)
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [more, setMore] = useState(false); const [act, setAct] = useState(false); const [ranAt, setRanAt] = useState(null)
  const fail = (e) => setErr(e.response?.data?.message || 'Something went wrong')

  useEffect(() => { api.get('/brain').then(({ data }) => { setProjects(data.projects); setId(data.projects[0]?._id || '') }).catch(fail).finally(() => setLoaded(true)) }, [])
  useEffect(() => { setAdd(0); setDays(0); setR(null); setMore(false); setAct(false); setRanAt(null) }, [id])
  useEffect(() => {
    if (!id) return
    let live = true
    setErr('')
    api.get(`/projects/${id}/risk`, { params: { months, add, days } }).then((x) => live && setR((old) => (ranAt && old?.ai ? { ...x.data, analysis: old.analysis, ai: true } : x.data))).catch(fail)
    return () => { live = false }
  }, [id, months, add, days]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    setBusy(true); setErr('')
    try { setR((await api.post(`/projects/${id}/risk/analyze`, null, { params: { months } })).data); setRanAt(new Date()) } catch (e) { fail(e) }
    setBusy(false)
  }
  const report = () => {
    const name = projects.find((p) => p._id === id)?.name
    const text = [`Risk report: ${name}`, date(new Date()), `Risk: ${r.score ?? '-'} / 100 (${r.level})`, `On-time chance: ${r.success ?? '-'}%`, `Predicted completion: ${date(r.finish)}`, `Progress: ${r.progress}%`, `Prediction confidence: ${r.confidence.level}`, ...r.confidence.reasons, '', 'Analysis:', r.analysis, '', 'Reasons:', ...r.reasons, '', 'Actions:', ...r.actions].join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = `${name}-risk.txt`; a.click(); URL.revokeObjectURL(a.href)
  }

  if (!loaded || !projects.length) return <NoProjects title="Risk Predictor" loading={!loaded} error={err} />
  const t = tones[r?.level] || none
  const pts = r?.trend.filter((p) => p.score !== null) || []
  const hist = r?.history
  const lowConf = r && r.confidence.level !== 'High' && r.score !== null
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const chart = thisMonth ? pts.filter((p) => new Date(p.date) >= monthStart) : pts
  const range = (v) => { setThisMonth(false); setMonths(v) }
  const mid = chart[Math.floor((chart.length - 1) / 2)]
  return (
    <div className="space-y-4">
      {/* banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1b1f3b] via-indigo-900 to-blue-700 p-5 text-white shadow-lg md:p-6">
        <div className="relative z-10 flex flex-wrap items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 shadow-lg shadow-blue-900/40"><ShieldCheck size={30} /></span>
          <div className="mr-auto min-w-0"><h1 className="text-2xl font-bold md:text-3xl">Risk Predictor</h1><p className="text-sm text-indigo-100">Predict project risks with AI and stay ahead of challenges</p></div>
          <span className="hidden items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm sm:flex md:mr-40"><Sparkles size={15} className="text-amber-300" />Powered by TeamFlow AI</span>
        </div>
        <Robot />
      </div>

      {/* controls */}
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-sm"><FolderOpen size={17} className="shrink-0 text-slate-500" /><span className="shrink-0 text-sm text-slate-600">Select Project</span>
          <span className="relative min-w-0 flex-1"><select aria-label="Project" className={select} value={id} onChange={(e) => setId(e.target.value)}>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select><ChevronDown size={15} className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-slate-500" /></span></label>
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 shadow-sm"><CalendarDays size={17} className="shrink-0 text-slate-500" /><span className="shrink-0 text-sm text-slate-600">Analysis Period</span>
          <span className="relative min-w-0 flex-1"><select aria-label="Analysis period" className={select} value={months} onChange={(e) => range(+e.target.value)}>{periods.map(([v, , l]) => <option key={v} value={v}>{l}</option>)}</select><ChevronDown size={15} className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-slate-500" /></span></label>
        <div className="flex gap-2">
          <button onClick={run} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-60 md:flex-none">{busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}{busy ? 'Analysing…' : 'Run Risk Analysis'}</button>
          {r && <button onClick={report} aria-label="Export report" title="Export report" className="grid w-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-50"><Download size={16} /></button>}
        </div>
      </div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      {!r && !err && <p role="status" className="text-sm text-slate-500">Calculating risk…</p>}

      {r && <>
        {/* low-confidence warning */}
        {lowConf && (
          <div role="status" className={`flex gap-3 rounded-2xl border p-4 text-sm ${r.confidence.level === 'Low' ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-sky-200 bg-sky-50 text-sky-900'}`}>
            <Info size={20} className="mt-0.5 shrink-0" />
            <div><p className="font-semibold">Prediction confidence: {r.confidence.level}{r.confidence.level === 'Low' && ' — treat this as a rough guide, not a promise'}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{r.confidence.reasons.map((x) => <li key={x}>{x}</li>)}</ul></div>
          </div>)}

        {/* 4 summary cards */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className={`flex items-center gap-3 rounded-2xl border p-4 ${t.card}`}>
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/70 ${t.text}`}><AlertTriangle size={28} /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-medium text-slate-700">Overall Risk Level</p>
              <p className={`text-3xl font-bold ${t.text}`}>{r.score === null ? 'No data' : r.level}</p>
              <Change d={delta(hist.scoreChange)} since={hist.since} /></div>
            <Spark data={pts.map((p) => ({ v: p.score }))} color={t.ring} />
          </div>
          <div className={`flex items-center gap-3 rounded-2xl border p-4 ${t.card}`}>
            <Ring score={r.score} color={t.ring} />
            <div className="min-w-0"><p className="text-sm font-medium text-slate-700">Risk Score</p>
              <p className={`flex items-center gap-1 text-2xl font-bold ${t.text}`}>{r.score === null ? '–' : r.level}<span title="0 = no risk signals, 100 = every signal at its worst. 30 and above is Medium, 60 and above is High."><Info size={15} /></span></p>
              <p className="text-xs text-slate-500">(0-100)</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/70 text-emerald-600"><Trophy size={28} /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-medium text-slate-700">On-Time Success Chance</p>
              <p className="text-3xl font-bold text-slate-800">{r.success === null ? '–' : `${r.success}%`}</p>
              {r.success === null ? <p className="text-xs text-slate-500">{r.finish === null && r.stats.open ? 'No finished task in 14 days' : 'Needs a deadline and tasks'}</p> : <Change d={delta(hist.successChange, '%')} since={hist.since} goodWhenUp />}</div>
            <Spark data={pts.filter((p) => p.success !== null).map((p) => ({ v: p.success }))} color="#10b981" />
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-indigo-50 p-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/70 text-violet-600"><Clock size={28} /></span>
            <div className="min-w-0"><p className="text-sm font-medium text-slate-700">Predicted Delay</p>
              {r.delayRange ? <>
                <p className="text-2xl font-bold text-slate-800">{r.delay > 0 ? `~ ${r.delayRange[0]}–${r.delayRange[1]} days` : 'On schedule'}</p>
                <p className="text-xs text-slate-500">(± {r.spread} days{r.delay > 0 && ` · best guess ${r.delay}`})</p></> : <>
                <p className="text-2xl font-bold text-slate-800">Can’t predict</p><p className="text-xs text-slate-500">{r.score === null ? 'Not enough data' : 'Needs a deadline and finished tasks'}</p></>}</div>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          {/* trend: only saved risk records */}
          <div className={box}>
            <div className="mb-2 flex flex-wrap items-center gap-2"><h2 className="mr-auto flex items-center gap-2 font-semibold text-slate-800"><LineIcon size={18} className="text-indigo-600" />Risk Trend Analysis</h2>
              <div className="flex gap-1">{periods.map(([v, l]) => <button key={v} onClick={() => range(v)} aria-pressed={!thisMonth && months === v} className={`rounded-lg px-3 py-1 text-sm font-medium ${!thisMonth && months === v ? 'bg-blue-100 text-blue-700 ring-1 ring-blue-300' : 'text-slate-500 hover:bg-slate-100'}`}>{l}</button>)}</div>
              <select aria-label="Chart range" className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-slate-700" value={thisMonth ? 'month' : months} onChange={(e) => { if (e.target.value === 'month') { setThisMonth(true); setMonths(1) } else range(+e.target.value) }}><option value="month">This Month</option>{periods.map(([v, , l]) => <option key={v} value={v}>{l}</option>)}</select>
              <button onClick={() => range(12)} title="All saved records (up to 12 months)" className="flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline">View All <ArrowRight size={14} /></button></div>
            <div className="mb-1 flex items-center justify-center gap-4 text-xs text-slate-500"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-blue-600" />Risk Score</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-4 rounded bg-emerald-200" />Safe Range (under 30)</span></div>
            {chart.length === 0 ? <p className="grid h-56 place-items-center text-center text-sm text-slate-500">No saved risk records in this period yet.<br />A record is saved automatically every day.</p> : (
              <div className="h-56"><ResponsiveContainer><AreaChart data={chart} margin={{ top: 22, right: 24, left: 0, bottom: 0 }}>
                <defs><linearGradient id="riskFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} /><stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <ReferenceArea y1={0} y2={30} fill="#10b981" fillOpacity={0.1} />
                <XAxis dataKey="date" tickFormatter={short} minTickGap={40} padding={{ left: 16, right: 16 }} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} width={38} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} labelFormatter={date} formatter={(v) => [`${v}%`, 'Saved risk score']} />
                <Area dataKey="score" stroke="#2563eb" strokeWidth={2.5} fill="url(#riskFill)" dot={{ r: 3, fill: '#2563eb', strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
                {[chart[0], chart.length > 2 && mid, chart.length > 1 && chart.at(-1)].filter(Boolean).map((p, i, all) => <ReferenceDot key={p.date} x={p.date} y={p.score} r={5} fill={i === all.length - 1 ? t.ring : '#2563eb'} stroke="#fff" strokeWidth={2} label={{ value: `${p.score}%`, position: 'top', fontSize: 11, fontWeight: 600, fill: i === all.length - 1 ? t.ring : '#1d4ed8' }} />)}
              </AreaChart></ResponsiveContainer></div>)}
            <p className="mt-1 text-xs text-slate-500">{chart.length < 2 ? `Only ${chart.length} saved record so far: the trend line appears after 2 saved days.` : `Every point is a risk score saved in the database on that day (${chart.length} record${chart.length === 1 ? '' : 's'} in this period). Days without a saved record are left empty, never estimated.`}</p>
          </div>

          {/* top risk factors */}
          <div className={box}>
            <div className="mb-3 flex items-center gap-2"><h2 className="mr-auto flex items-center gap-2 font-semibold text-slate-800"><AlertTriangle size={18} className="text-orange-500" />Top Risk Factors</h2>
              <button onClick={() => setMore(!more)} aria-expanded={more} className="flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline">View Details <ArrowRight size={14} className={more ? 'rotate-90' : ''} /></button></div>
            {!r.factors.length && <p className="text-sm text-slate-500">Not enough task data to measure risk factors yet.</p>}
            <div className="space-y-3">{r.factors.map((f) => { const [Icon, color, tint] = factorUi[f.key]; return (
              <div key={f.key}><div className="flex items-center gap-3"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tint}`}><Icon size={17} /></span>
                <span className="w-36 shrink-0 text-sm font-medium text-slate-700">{f.name}</span>
                <div className="h-2 flex-1 rounded-full bg-slate-100" role="meter" aria-label={f.name} aria-valuenow={f.value} aria-valuemin={0} aria-valuemax={100}><div className="h-2 rounded-full" style={{ width: `${f.value}%`, background: color }} /></div>
                <b className="w-10 text-right text-sm tabular-nums text-slate-800">{f.value}%</b></div>
                {more && <p className="ml-12 mt-1 text-xs text-slate-500">{f.detail}</p>}</div>) })}</div>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          {/* details */}
          <div className={`${box} bg-gradient-to-br from-white to-indigo-50/40`}>
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-800"><Sparkles size={18} className="text-indigo-600" />Risk Prediction Details</h2>
            <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
              <div className="flex gap-3 rounded-xl bg-indigo-100/60 p-4"><Brain size={44} className="shrink-0 text-indigo-500" />
                <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">AI Analysis Result<span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${r.ai ? 'bg-indigo-600 text-white' : 'bg-white text-slate-500'}`}>{r.ai ? 'Written by AI' : 'Rule-based'}</span><span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${r.confidence.level === 'Low' ? 'bg-amber-100 text-amber-800' : r.confidence.level === 'Medium' ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-700'}`}>Confidence: {r.confidence.level}</span></p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{r.analysis}</p>
                  {!r.ai && r.score !== null && <p className="mt-2 text-xs text-slate-500">Press “Run Risk Analysis” for a written AI analysis{ranAt ? ' (AI is not configured, so the rule-based text is shown)' : ''}.</p>}</div></div>
              <div><p className="mb-2 font-semibold text-slate-800">Key Insights:</p>
                <ul className="space-y-2">{r.insights.map((x) => <li key={x} className="flex items-start gap-2 text-sm text-slate-700"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-500" />{x}</li>)}</ul>
                {r.reasons.length > 0 && <ul className="mt-3 space-y-1 border-t border-slate-200 pt-2 text-xs text-slate-500">{r.reasons.map((x) => <li key={x}>• {x}</li>)}</ul>}</div>
            </div>
          </div>

          {/* actions */}
          <div className={`${box} bg-gradient-to-br from-white to-violet-50/60`}>
            <div className="mb-3 flex items-center gap-2"><h2 className="mr-auto flex items-center gap-2 font-semibold text-slate-800"><Lightbulb size={18} className="text-amber-500" />Recommended Actions</h2>
              <button onClick={() => setAct(!act)} aria-expanded={act} className="flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-blue-700">Take Action <ArrowRight size={14} /></button></div>
            {!r.actions.length && <p className="text-sm text-slate-500">No actions needed right now.</p>}
            <ul className="space-y-2.5">{r.actions.map((x) => <li key={x} className="flex items-center gap-2.5 text-sm text-slate-700"><CheckCircle2 size={18} className="shrink-0 text-emerald-500" />{x}</li>)}</ul>
          </div>
        </div>

        {/* Take Action: fix first + what-if */}
        {act && <div className="grid gap-4 xl:grid-cols-2">
          <div className={box}><h2 className="mb-1 font-semibold text-slate-800">Fix first</h2><p className="mb-3 text-xs text-slate-500">What the risk score would become after one of these steps (calculated, not guessed).</p>
            {!r.fixes.length && <p className="text-sm text-slate-500">No single step lowers the score right now.</p>}
            <ol className="space-y-2">{r.fixes.map((f, i) => <li key={f.label} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"><span className="grid h-6 w-6 place-items-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">{i + 1}</span><span className="min-w-0 flex-1">{f.label}</span><span className="tabular-nums">{r.score} → <b className="text-emerald-600">{f.score}</b></span></li>)}</ol></div>
          <div className={box}><h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-800"><FlaskConical size={16} className="text-purple-500" />What-if simulator</h2>
            <select aria-label="Scenario" className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" value={pick} onChange={(e) => { setPick(+e.target.value); setAdd(0); setDays(0) }}>{scenarios.map(([n], i) => <option key={n} value={i}>{n}</option>)}</select>
            <button onClick={() => { setAdd(scenarios[pick][1]); setDays(scenarios[pick][2]) }} className="mt-2 w-full rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700">Simulate</button>
            {r.simulated && <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">Risk {r.score ?? '–'} → {r.simulated.score ?? '–'} ({r.simulated.level})<br />On-time chance: {r.success ?? '–'}% → {r.simulated.success ?? '–'}%<br />Completion: {date(r.simulated.finish)}</div>}
            <p className="mt-2 text-xs text-slate-500">An estimate. It does not change your project or the saved records.</p></div>
        </div>}

        {/* connected: Company Brain + AI Impact Analyzer */}
        <div className="grid gap-4 xl:grid-cols-2">
          <div className={box}>
            <div className="mb-3 flex items-center gap-2"><h2 className="mr-auto flex items-center gap-2 font-semibold text-slate-800"><BookOpen size={18} className="text-indigo-600" />Possible solutions from Company Brain</h2><Link to="../brain" relative="path" className="text-sm font-medium text-blue-600 hover:underline">Open <ArrowRight size={13} className="inline" /></Link></div>
            {r.brain.length ? <ul className="space-y-3">{r.brain.map((n) => <li key={n.id} className="rounded-xl border border-slate-200 p-3"><p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">{n.title}<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-normal text-slate-600">{n.kind}</span><span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-normal text-orange-700">for {n.factorName}</span></p><p className="mt-1 text-xs text-slate-500">{n.snippet}</p></li>)}</ul>
              : <p className="text-sm text-slate-500">{r.score === null ? 'Add tasks first.' : 'No approved note in Company Brain matches the top risks yet. Add a decision or lesson learned about them, and it will show up here next time.'}</p>}
          </div>
          <div className={box}>
            <div className="mb-3 flex items-center gap-2"><h2 className="mr-auto flex items-center gap-2 font-semibold text-slate-800"><Cpu size={18} className="text-violet-600" />If a critical task slips (AI Impact Analyzer)</h2><Link to="../impact" relative="path" className="text-sm font-medium text-blue-600 hover:underline">Open <ArrowRight size={13} className="inline" /></Link></div>
            {r.impact.length ? <ul className="space-y-3">{r.impact.map((x) => <li key={x.taskId} className="rounded-xl border border-slate-200 p-3 text-sm"><p className="flex flex-wrap items-center gap-2 font-medium text-slate-800">{x.title}<span className={`rounded-full px-2 py-0.5 text-[11px] font-normal ${x.overdue ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{x.overdue ? 'Overdue' : 'High priority'}</span></p>
              <p className="mt-1 text-xs text-slate-600">If it slips {x.slip} days: the project is {x.projectDelay > 0 ? `about ${x.projectDelay} day(s) late` : 'not late'}, {x.affected} other task(s) move{x.affected === 1 ? 's' : ''}, risk {x.riskBefore ?? '–'} → <b>{x.riskAfter ?? '–'}</b>.</p></li>)}</ul>
              : <p className="text-sm text-slate-500">No overdue or high-priority open task to analyse.</p>}
          </div>
        </div>
      </>}
    </div>
  )
}
