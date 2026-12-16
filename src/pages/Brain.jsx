import { useEffect, useState } from 'react'
import { Brain as BrainIcon, FileText, Gavel, FolderKanban, Clock, Upload, Search, Lightbulb, ChevronLeft, ChevronRight } from 'lucide-react'
import { api } from '../api'
import { useMe } from '../store'
import { card } from '../ui'

const input = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm'
const head = 'flex items-center gap-2 text-sm font-semibold'
const btn = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50'

export default function Brain() {
  const me = useMe(); const admin = me.access === 'admin'
  const [data, setData] = useState({ items: [], projects: [], gaps: [] })
  const [project, setProject] = useState(''); const [q, setQ] = useState(''); const [reply, setReply] = useState(null)
  const [title, setTitle] = useState(''); const [text, setText] = useState(''); const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('')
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
  const stats = [['Documents', data.items.filter((i) => i.kind === 'document').length], ['Decisions', data.items.filter((i) => i.kind === 'decision').length],
    ['Projects', data.projects.length], ['Pending approval', data.items.filter((i) => i.status === 'pending').length]]

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-lg">
        <div className="flex items-center gap-3"><span className="rounded-xl bg-indigo-500/30 p-3"><BrainIcon size={28} /></span>
          <div><h1 className="text-2xl font-bold text-white">Company Brain</h1><p className="text-sm text-indigo-200">Your team’s shared memory, with sources.</p></div></div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(([k, v], i) => { const Icon = [FileText, Gavel, FolderKanban, Clock][i]; return (
          <div key={k} className="rounded-xl border border-white/10 bg-white/5 p-3"><p className="flex items-center gap-2 text-xs text-indigo-200"><Icon size={14} />{k}</p><p className="mt-1 text-2xl font-bold">{v}</p></div>) })}</div>
      </div>
      {msg && <p role="status" className="text-sm text-indigo-600">{msg}</p>}
      <select aria-label="Project" className={input} value={project} onChange={(e) => setProject(e.target.value)}>
        <option value="">Whole company</option>{data.projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
      </select>
      {project && <button className={btn} disabled={busy} onClick={() => run(async () => setReply((await api.post('/brain/summary', { project })).data))}>Summarise this project</button>}
      <div className={reply?.sources?.length ? 'grid items-start gap-4 lg:grid-cols-[2fr_1fr]' : ''}>
      <div className={`${card} space-y-3 !border-indigo-200 shadow-md shadow-indigo-500/10`}>
        <h2 className={head}><Search size={16} className="text-indigo-600" />Ask</h2>
        <div className="flex gap-2"><input className={`${input} !py-3 text-base`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Why did we choose this?" />
          <button className={btn} disabled={busy || !q.trim()} onClick={() => run(async () => setReply((await api.post('/brain/ask', { question: q, project })).data))}>Ask</button></div>
        {!reply && data.items.some((x) => x.status !== 'pending') && <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-slate-500">Try asking:</span>
          {data.items.filter((x) => x.status !== 'pending').slice(0, 3).map((x) => { const name = x.title.replace(/^[\s:;,.-]+/, ''); const ask = x.kind === 'decision' ? `Why did we decide: ${name}?` : `What does "${name}" say?`
            return <button key={x._id} type="button" onClick={() => setQ(ask)} className="rounded-full border border-indigo-200 px-3 py-1 text-indigo-700 hover:bg-indigo-50">{ask}</button> })}</div>}
        {reply && <><p className="whitespace-pre-wrap text-sm">{reply.answer.replace(/\*\*/g, '').replace(/^\s*\* /gm, '• ')}</p>
          {reply.sources.length > 0 && <div className="border-t border-slate-100 pt-2"><p className="mb-1 text-xs font-semibold text-slate-500">Sources</p>
            <div className="flex flex-wrap gap-2">{reply.sources.map((x, i) => (
              <button key={x.n} onClick={() => setCite(i)} aria-pressed={i === cite} className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${i === cite ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                <FileText size={12} />[{x.n}] {x.title}{x.page ? ` · p.${x.page}` : ''}</button>))}</div></div>}</>}
        {reply && <button type="button" onClick={() => navigator.clipboard?.writeText(reply.answer.replace(/\*\*/g, '')).then(() => setMsg('Answer copied'))} className="self-start text-xs text-indigo-600 hover:underline">Copy answer</button>}
      </div>
      {reply?.sources?.length > 0 && (() => { const n = reply.sources.length, x = reply.sources[Math.min(cite, n - 1)]; return (
        <div className={`${card} space-y-2`}>
          <h2 className={head}><FileText size={16} className="text-indigo-600" />Citations</h2>
          <div className="rounded-lg border border-slate-100 p-3"><p className="text-sm font-medium">[{x.n}] {x.title}</p><p className="text-xs text-slate-500">{x.kind}{x.page ? ` · page ${x.page}` : ''}</p></div>
          <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{x.snippet}</p>
          <div className="flex items-center justify-center gap-3 text-xs text-slate-500">
            <button aria-label="Previous source" className="rounded p-1 hover:bg-slate-100 disabled:opacity-30" disabled={cite <= 0} onClick={() => setCite(cite - 1)}><ChevronLeft size={14} /></button>
            <span>{Math.min(cite, n - 1) + 1} / {n}</span>
            <button aria-label="Next source" className="rounded p-1 hover:bg-slate-100 disabled:opacity-30" disabled={cite >= n - 1} onClick={() => setCite(cite + 1)}><ChevronRight size={14} /></button>
          </div>
        </div>) })()}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className={`${card} space-y-2`}>
        <h2 className={head}><Upload size={16} className="text-indigo-600" />Upload a document or record a decision</h2>
        <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
        <textarea className={input} rows={3} value={text} disabled={!!file} onChange={(e) => setText(e.target.value)} placeholder="Decision: what was decided and why" />
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-indigo-300 px-4 py-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50 focus-within:ring-2 focus-within:ring-indigo-400">
            <Upload size={16} />{file ? file.name : 'Choose PDF, DOCX or TXT'}
            <input type="file" key={file ? 'f' : 'empty'} accept=".pdf,.docx,.txt" className="sr-only" onChange={(e) => setFile(e.target.files[0] || null)} />
          </label>
          {file && <button className="text-sm text-slate-500" onClick={() => setFile(null)}>Remove</button>}
          <button className={`${btn} ml-auto`} disabled={busy || (!file && (!title.trim() || !text.trim()))} onClick={save}>{busy ? 'Please wait…' : 'Save'}</button>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
      {data.gaps.length > 0 && <div className={card}><h2 className={head}><Lightbulb size={16} className="text-indigo-600" />Missing information</h2>{data.gaps.map((g, i) => <p key={i} className="text-sm text-slate-500">{g}</p>)}</div>}
      <div className={card}>
        <h2 className={head}><FileText size={16} className="text-indigo-600" />Saved knowledge</h2>
        {!data.items.length && <p className="text-sm text-slate-500">Nothing saved yet.</p>}
        {data.items.map((i) => (
          <div key={i._id} className="flex items-start gap-3 border-t border-slate-100 py-2 text-sm">
            <div className="min-w-0 flex-1"><p className="font-medium">{i.title}</p><p className="truncate text-xs text-slate-500"><span className={`mr-2 rounded-full px-2 py-0.5 font-medium ${i.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{i.status}</span>{i.kind} · {i.createdBy?.name} · {i.preview}</p>
              {i.history?.length > 0 && <details className="text-xs text-slate-500"><summary>History ({i.history.length})</summary>{i.history.map((v, n) => <p key={n}>{new Date(v.at).toLocaleDateString()}: {v.text} (changed by {v.by})</p>)}</details>}</div>
            {i.status === 'approved' && <button className="text-indigo-600" disabled={busy} onClick={() => run(async () => { setReply((await api.post('/brain/summary', { id: i._id })).data); window.scrollTo({ top: 0, behavior: 'smooth' }) })}>Summary</button>}
            {admin && i.kind === 'decision' && <button className="text-slate-600" onClick={() => { const t = window.prompt('Edit decision', i.text); if (t && t !== i.text) run(async () => { await api.patch(`/brain/${i._id}`, { text: t }); await load() }) }}>Edit</button>}
            {admin && i.status === 'pending' && <button className="text-emerald-600" onClick={() => run(async () => { await api.patch(`/brain/${i._id}/approve`); await load() })}>Approve</button>}
            {(admin || (i.status === 'pending' && i.createdBy?._id === me.id)) && <button className="text-red-600" onClick={() => window.confirm('Delete this item?') && run(async () => { await api.delete(`/brain/${i._id}`); await load() })}>Delete</button>}
          </div>))}
      </div>
      </div>
      </div>
    </div>
  )
}
