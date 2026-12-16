import { useEffect, useState } from 'react'
import { Brain as BrainIcon, FileText, Gavel, FolderKanban, Clock, Upload, Search, Lightbulb, ChevronLeft, ChevronRight, Sparkles, Copy, Pencil, Trash2, Check, BookOpen } from 'lucide-react'
import { api } from '../api'
import { useMe } from '../store'
import { inputCls, Num } from '../ui'

const panel = 'rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-indigo-900/5 backdrop-blur'
const input = `${inputCls} !rounded-xl !py-2.5`
const head = 'flex items-center gap-2.5 text-[15px] font-semibold text-slate-800'
const tile = (tone) => `grid h-8 w-8 shrink-0 place-items-center rounded-lg ${tone}`
const btn = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/30 hover:shadow-lg hover:shadow-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-50'
const ghost = 'rounded-md px-2 py-1 text-xs font-medium hover:bg-slate-100 disabled:opacity-50'
const kinds = { document: [FileText, 'bg-sky-100 text-sky-600'], decision: [Gavel, 'bg-violet-100 text-violet-600'] }
const statTones = ['bg-sky-400/20 text-sky-300', 'bg-violet-400/20 text-violet-300', 'bg-emerald-400/20 text-emerald-300', 'bg-amber-400/20 text-amber-300']

export default function Brain() {
  const me = useMe(); const admin = me.access === 'admin'
  const [data, setData] = useState({ items: [], projects: [], gaps: [] })
  const [project, setProject] = useState(''); const [q, setQ] = useState(''); const [reply, setReply] = useState(null)
  const [title, setTitle] = useState(''); const [text, setText] = useState(''); const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false); const [asking, setAsking] = useState(false); const [msg, setMsg] = useState('')
  const [cite, setCite] = useState(0) // which source the Citations panel shows
  useEffect(() => setCite(0), [reply])
  const load = () => api.get('/brain').then((r) => setData(r.data))
  const run = async (fn) => { setBusy(true); setMsg(''); try { await fn() } catch (e) { setMsg(e.response?.data?.message || 'Something went wrong') } setBusy(false) }
  useEffect(() => { run(load) }, [])

  const save = () => run(async () => {
    const body = new FormData(); body.append('title', title); body.append('project', project)
    if (file) body.append('file', file); else body.append('text', text)
    const r = await api.post('/brain', body)
    setTitle(''); setText(''); setFile(null); setMsg(r.data.status === 'pending' ? 'Sent for admin approval' : 'Saved'); await load()
  })
  const ask = () => q.trim() && !busy && run(async () => { setAsking(true); try { setReply((await api.post('/brain/ask', { question: q, project })).data) } finally { setAsking(false) } })
  const stats = [['Documents', data.items.filter((i) => i.kind === 'document').length], ['Decisions', data.items.filter((i) => i.kind === 'decision').length],
    ['Projects', data.projects.length], ['Pending approval', data.items.filter((i) => i.status === 'pending').length]]
  const clean = (t) => t.replace(/\*\*/g, '').replace(/^\s*\* /gm, '\u2022 ')
  const hasCites = reply?.sources?.length > 0

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-violet-950 p-6 text-white shadow-xl shadow-indigo-950/20">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full border border-white/10" />
        <span aria-hidden className="pointer-events-none absolute -right-8 -top-12 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20 backdrop-blur"><BrainIcon size={28} /></span>
          <div><h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Company Brain</h1><p className="mt-0.5 text-sm text-indigo-200">Your team&rsquo;s shared memory, with sources.</p></div>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(([k, v], i) => { const Icon = [FileText, Gavel, FolderKanban, Clock][i]; return (
          <div key={k} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">
            <p className="flex items-center gap-2 text-xs text-indigo-200"><span className={`grid h-6 w-6 place-items-center rounded-md ${statTones[i]}`}><Icon size={13} /></span>{k}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums"><Num value={v} /></p></div>) })}</div>
      </div>

      {msg && <p role="status" className="anim-rise rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700">{msg}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Project" className={`${input} min-w-0 flex-1 shadow-sm`} value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">Whole company</option>{data.projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
        {project && <button className={btn} disabled={busy} onClick={() => run(async () => setReply((await api.post('/brain/summary', { project })).data))}><Sparkles size={15} />Summarise this project</button>}
      </div>

      <div className={hasCites ? 'grid items-start gap-5 lg:grid-cols-[2fr_1fr]' : ''}>
        <div className={`${panel} space-y-4 ring-1 ring-indigo-200/70`}>
          <h2 className={head}><span className={tile('bg-indigo-100 text-indigo-600')}><Search size={16} /></span>Ask your company brain</h2>
          <div className="flex gap-2">
            <div className="relative flex-1"><Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={`${input} !py-3.5 !pl-11 text-base`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()} placeholder="Why did we choose this?" /></div>
            <button className={btn} disabled={busy || !q.trim()} onClick={ask}>Ask</button>
          </div>
          {!reply && !asking && data.items.some((x) => x.status !== 'pending') && <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-slate-500">Try asking:</span>
            {data.items.filter((x) => x.status !== 'pending').slice(0, 3).map((x) => { const name = x.title.replace(/^[\s:;,.-]+/, ''); const a = x.kind === 'decision' ? `Why did we decide: ${name}?` : `What does "${name}" say?`
              return <button key={x._id} type="button" onClick={() => setQ(a)} className="rounded-full border border-indigo-200 bg-white px-3 py-1.5 font-medium text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50">{a}</button> })}</div>}
          {asking && <div className="anim-rise flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500"><span className="typing"><i /> <i /> <i /></span>Searching your saved knowledge&hellip;</div>}
          {reply && !asking && <div className="anim-rise space-y-3">
            <div className="rounded-2xl border-l-4 border-indigo-500 bg-gradient-to-br from-indigo-50 to-violet-50 p-4">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-indigo-700"><Sparkles size={13} />Answer</p>
              <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-800">{clean(reply.answer)}</p></div>
            {reply.sources.length > 0 && <div><p className="mb-2 text-xs font-semibold text-slate-500">Sources</p>
              <div className="flex flex-wrap gap-2">{reply.sources.map((x, i) => (
                <button key={x.n} onClick={() => setCite(i)} aria-pressed={i === cite} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${i === cite ? 'border-indigo-400 bg-indigo-600 text-white shadow-sm shadow-indigo-500/30' : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:bg-indigo-50'}`}>
                  <FileText size={12} />[{x.n}] {x.title.replace(/^[\s:;,.-]+/, '')}{x.page ? ` \u00b7 p.${x.page}` : ''}</button>))}</div></div>}
            <button type="button" onClick={() => navigator.clipboard?.writeText(clean(reply.answer)).then(() => setMsg('Answer copied'))} className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800"><Copy size={13} />Copy answer</button>
          </div>}
        </div>
        {hasCites && (() => { const n = reply.sources.length, x = reply.sources[Math.min(cite, n - 1)]; return (
          <div className={`${panel} space-y-3`}>
            <h2 className={head}><span className={tile('bg-violet-100 text-violet-600')}><BookOpen size={16} /></span>Citations</h2>
            <div className="rounded-xl border border-slate-100 bg-white p-3"><p className="text-sm font-semibold text-slate-800">[{x.n}] {x.title.replace(/^[\s:;,.-]+/, '')}</p><p className="mt-0.5 text-xs capitalize text-slate-500">{x.kind}{x.page ? ` \u00b7 page ${x.page}` : ''}</p></div>
            <p className="whitespace-pre-wrap rounded-xl border-l-4 border-violet-300 bg-slate-50 p-3 text-xs leading-6 text-slate-600">{x.snippet}</p>
            <div className="flex items-center justify-center gap-3 text-xs text-slate-500">
              <button aria-label="Previous source" className="rounded-full border border-slate-200 bg-white p-1.5 hover:bg-slate-50 disabled:opacity-30" disabled={cite <= 0} onClick={() => setCite(cite - 1)}><ChevronLeft size={14} /></button>
              <span className="font-medium tabular-nums">{Math.min(cite, n - 1) + 1} / {n}</span>
              <button aria-label="Next source" className="rounded-full border border-slate-200 bg-white p-1.5 hover:bg-slate-50 disabled:opacity-30" disabled={cite >= n - 1} onClick={() => setCite(cite + 1)}><ChevronRight size={14} /></button>
            </div>
          </div>) })()}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className={`${panel} space-y-3`}>
          <h2 className={head}><span className={tile('bg-indigo-100 text-indigo-600')}><Upload size={16} /></span>Upload a document or record a decision</h2>
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
          <textarea className={`${input} resize-none disabled:bg-slate-50 disabled:text-slate-400`} rows={4} value={text} disabled={!!file} onChange={(e) => setText(e.target.value)} placeholder="Decision: what was decided and why" />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 px-4 py-2.5 text-sm font-medium text-indigo-600 hover:border-indigo-400 hover:bg-indigo-50 focus-within:ring-2 focus-within:ring-indigo-400">
              <Upload size={16} />{file ? file.name : 'Choose PDF, DOCX or TXT'}
              <input type="file" key={file ? 'f' : 'empty'} accept=".pdf,.docx,.txt" className="sr-only" onChange={(e) => setFile(e.target.files[0] || null)} />
            </label>
            {file && <button className="text-sm text-slate-500 hover:text-slate-800" onClick={() => setFile(null)}>Remove</button>}
            <button className={`${btn} ml-auto`} disabled={busy || (!file && (!title.trim() || !text.trim()))} onClick={save}>{busy ? 'Please wait\u2026' : 'Save'}</button>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {data.gaps.length > 0 && <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-5 shadow-sm">
            <h2 className={head}><span className={tile('bg-amber-100 text-amber-600')}><Lightbulb size={16} /></span>Missing information</h2>
            <ul className="mt-2 space-y-1">{data.gaps.map((g, i) => <li key={i} className="text-sm text-amber-900/80">{g}</li>)}</ul></div>}
          <div className={panel}>
            <h2 className={`${head} mb-1`}><span className={tile('bg-emerald-100 text-emerald-600')}><BookOpen size={16} /></span>Saved knowledge</h2>
            {!data.items.length && <p className="py-4 text-sm text-slate-500">Nothing saved yet. Record your first decision on the left.</p>}
            {data.items.map((i) => { const [KIcon, ktone] = kinds[i.kind] || kinds.document; return (
              <div key={i._id} className="flex items-start gap-3 border-t border-slate-100 py-3 first:border-t-0 text-sm">
                <span className={tile(ktone)}><KIcon size={15} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-800">{i.title.replace(/^[\s:;,.-]+/, '')}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${i.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{i.status}</span></div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{i.kind} &middot; {i.createdBy?.name} &middot; {i.preview}</p>
                  {i.history?.length > 0 && <details className="mt-1 text-xs text-slate-500"><summary className="cursor-pointer">History ({i.history.length})</summary>{i.history.map((v, n) => <p key={n}>{new Date(v.at).toLocaleDateString()}: {v.text} (changed by {v.by})</p>)}</details>}</div>
                <div className="flex shrink-0 items-center gap-0.5">
                  {i.status === 'approved' && <button className={`${ghost} text-indigo-600`} disabled={busy} onClick={() => run(async () => { setReply((await api.post('/brain/summary', { id: i._id })).data); window.scrollTo({ top: 0, behavior: 'smooth' }) })}>Summary</button>}
                  {admin && i.kind === 'decision' && <button aria-label="Edit" title="Edit" className={`${ghost} text-slate-600`} onClick={() => { const t = window.prompt('Edit decision', i.text); if (t && t !== i.text) run(async () => { await api.patch(`/brain/${i._id}`, { text: t }); await load() }) }}><Pencil size={14} /></button>}
                  {admin && i.status === 'pending' && <button aria-label="Approve" title="Approve" className={`${ghost} text-emerald-600`} onClick={() => run(async () => { await api.patch(`/brain/${i._id}/approve`); await load() })}><Check size={15} /></button>}
                  {(admin || (i.status === 'pending' && i.createdBy?._id === me.id)) && <button aria-label="Delete" title="Delete" className={`${ghost} text-red-600 hover:!bg-red-50`} onClick={() => window.confirm('Delete this item?') && run(async () => { await api.delete(`/brain/${i._id}`); await load() })}><Trash2 size={14} /></button>}
                </div>
              </div>) })}
          </div>
        </div>
      </div>
    </div>
  )
}