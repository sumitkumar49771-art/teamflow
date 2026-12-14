import { useEffect, useState } from 'react'
import { api } from '../api'
import { useMe } from '../store'
import { card } from '../ui'

const input = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm'
const btn = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50'

export default function Brain() {
  const me = useMe(); const admin = me.access === 'admin'
  const [data, setData] = useState({ items: [], projects: [], gaps: [] })
  const [project, setProject] = useState(''); const [q, setQ] = useState(''); const [reply, setReply] = useState(null)
  const [title, setTitle] = useState(''); const [text, setText] = useState(''); const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('')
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
      <div><h1 className="text-2xl font-bold">Company Brain</h1><p className="text-sm text-slate-500">Documents, decisions and answers with sources.</p></div>
      {msg && <p role="status" className="text-sm text-indigo-600">{msg}</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{stats.map(([k, v]) => <div key={k} className={card}><p className="text-xs text-slate-500">{k}</p><p className="text-2xl font-bold">{v}</p></div>)}</div>
      <select aria-label="Project" className={input} value={project} onChange={(e) => setProject(e.target.value)}>
        <option value="">Whole company</option>{data.projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
      </select>
      <div className={`${card} space-y-2`}>
        <h2 className="text-sm font-semibold">Ask</h2>
        <div className="flex gap-2"><input className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Why did we choose this?" />
          <button className={btn} disabled={busy || !q.trim()} onClick={() => run(async () => setReply((await api.post('/brain/ask', { question: q, project })).data))}>Ask</button></div>
        {reply && <><p className="whitespace-pre-wrap text-sm">{reply.answer}</p>
          {reply.sources.map((s) => <details key={s.n} className="text-xs text-slate-500"><summary>[{s.n}] {s.title} ({s.kind})</summary><p className="whitespace-pre-wrap">{s.snippet}</p></details>)}</>}
      </div>
      <div className={`${card} space-y-2`}>
        <h2 className="text-sm font-semibold">Upload a document or record a decision</h2>
        <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
        <textarea className={input} rows={3} value={text} disabled={!!file} onChange={(e) => setText(e.target.value)} placeholder="Decision: what was decided and why" />
        <input type="file" key={file ? 'f' : 'empty'} accept=".pdf,.docx,.txt" className="text-sm" onChange={(e) => setFile(e.target.files[0] || null)} />
        <button className={btn} disabled={busy || (!file && (!title.trim() || !text.trim()))} onClick={save}>Save</button>
      </div>
      {data.gaps.length > 0 && <div className={card}><h2 className="text-sm font-semibold">Missing information</h2>{data.gaps.map((g, i) => <p key={i} className="text-sm text-slate-500">{g}</p>)}</div>}
      <div className={card}>
        <h2 className="text-sm font-semibold">Saved knowledge</h2>
        {!data.items.length && <p className="text-sm text-slate-500">Nothing saved yet.</p>}
        {data.items.map((i) => (
          <div key={i._id} className="flex items-start gap-3 border-t border-slate-100 py-2 text-sm">
            <div className="min-w-0 flex-1"><p className="font-medium">{i.title}</p><p className="truncate text-xs text-slate-500">{i.kind} · {i.status} · {i.createdBy?.name} · {i.preview}</p></div>
            {admin && i.status === 'pending' && <button className="text-emerald-600" onClick={() => run(async () => { await api.patch(`/brain/${i._id}/approve`); await load() })}>Approve</button>}
            {(admin || (i.status === 'pending' && i.createdBy?._id === me.id)) && <button className="text-red-600" onClick={() => window.confirm('Delete this item?') && run(async () => { await api.delete(`/brain/${i._id}`); await load() })}>Delete</button>}
          </div>))}
      </div>
    </div>
  )
}
