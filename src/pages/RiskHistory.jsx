import { useEffect, useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { History, Lightbulb, TrendingDown, TrendingUp, Minus } from 'lucide-react'
import { api } from '../api'

const box = 'rounded-2xl border border-indigo-400/20 bg-slate-900/80 p-4 text-slate-100 shadow-lg'
const field = 'rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-sm text-white'
const tones = { High: ['text-red-400', 'border-red-500/40 bg-red-500/10'], Medium: ['text-amber-400', 'border-amber-500/40 bg-amber-500/10'], Low: ['text-emerald-400', 'border-emerald-500/40 bg-emerald-500/10'] }
const month = (d) => new Date(d).toLocaleDateString('en-GB', { month: 'short' })
const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// Risk over time. A point is the score saved on that day; days from before saving started are estimates.
export default function RiskHistory({ projects }) {
  const [scope, setScope] = useState(''); const [months, setMonths] = useState(6); const [d, setD] = useState(null); const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    setD(null); setErr('')
    api.get('/analytics/risk-history', { params: { months, project: scope || undefined } }).then((r) => live && setD(r.data)).catch((e) => live && setErr(e.response?.data?.message || 'Could not load the risk history'))
    return () => { live = false }
  }, [scope, months])
  const [tone, tint] = tones[d?.current.level] || ['text-slate-400', 'border-white/10 bg-white/5']
  const Arrow = d?.change > 0 ? TrendingUp : d?.change < 0 ? TrendingDown : Minus
  return (
    <section aria-label="Risk history" className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto flex items-center gap-2 text-lg font-semibold text-white"><History size={18} className="text-indigo-300" />Risk history</h2>
        <select aria-label="Scope" className={field} value={scope} onChange={(e) => setScope(e.target.value)}><option value="">All projects</option>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
        <select aria-label="Period" className={field} value={months} onChange={(e) => setMonths(+e.target.value)}>{[[3, 'Last 3 months'], [6, 'Last 6 months'], [12, 'Last 12 months']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </div>
      {err && <p role="alert" className="text-sm text-red-400">{err}</p>}
      {!d && !err && <p role="status" className="text-sm text-slate-400">Loading the history…</p>}
      {d && (
        <div className="grid gap-4 xl:grid-cols-3">
          <div className={box}>
            <p className="text-sm text-slate-300">Current risk score</p>
            <p className={`text-5xl font-bold ${tone}`}>{d.current.score ?? '–'}{d.current.score !== null && <span className="text-base text-slate-400"> / 100</span>}</p>
            <p className={`mt-2 inline-block rounded-full bg-white/10 px-3 py-1 text-sm font-semibold ${tone}`}>{d.current.level}{d.current.score !== null && ' risk'}</p>
            {d.change !== null && <p className={`mt-3 flex items-center gap-1.5 text-sm ${d.change > 0 ? 'text-red-400' : d.change < 0 ? 'text-emerald-400' : 'text-slate-400'}`}><Arrow size={16} />{d.change === 0 ? 'No change' : `${Math.abs(d.change)} point${Math.abs(d.change) === 1 ? '' : 's'} ${d.change > 0 ? 'higher' : 'lower'}`} than 30 days ago</p>}
            <p className="mt-4 text-xs text-slate-400">Average of the {d.activeProjects} project{d.activeProjects === 1 ? '' : 's'} that still have open tasks.</p>
          </div>
          <div className={`${box} xl:col-span-2`}>
            <h3 className="mb-2 text-sm font-semibold text-white">Risk trend (last {d.months} months)</h3>
            <div className="h-44"><ResponsiveContainer><AreaChart data={d.points}>
              <XAxis dataKey="date" tickFormatter={month} minTickGap={32} tick={{ fontSize: 10, fill: '#94a3b8' }} /><YAxis domain={[0, 100]} width={28} tick={{ fontSize: 10, fill: '#94a3b8' }} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }} labelFormatter={day} formatter={(v, _, item) => [v ?? 'No data', item.payload.estimated ? 'Risk (estimated)' : 'Risk']} />
              <Area dataKey="score" stroke="#818cf8" fill="#818cf833" strokeWidth={2} connectNulls={false} dot={d.points.filter((p) => p.score !== null).length < 2 ? { r: 4 } : false} /></AreaChart></ResponsiveContainer></div>
            <p className="mt-1 text-xs text-slate-500">{d.points.some((p) => p.estimated) ? 'Some points are estimates: no score was saved then, so they are worked out from the tasks that exist today.' : 'Every past point is a score saved at that time.'}</p>
          </div>
          <div className={box}>
            <h3 className="mb-2 text-sm font-semibold text-white">Risk factors</h3>
            {!d.factors.length && <p className="text-sm text-slate-400">No risk signals right now.</p>}
            {d.factors.map((f) => <p key={f.project} className="border-t border-white/10 py-2 text-sm first:border-0"><span className="font-medium">{f.project}</span> <span className="text-xs text-slate-400">({f.score}/100)</span><br /><span className="text-slate-300">{f.reason}</span></p>)}
          </div>
          <div className={`rounded-2xl border p-4 xl:col-span-2 ${tint}`}>
            <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white"><Lightbulb size={16} className="text-amber-300" />Prediction insight</h3>
            <p className="text-sm text-slate-100">{d.insight}</p>
          </div>
        </div>)}
    </section>
  )
}
