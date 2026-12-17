import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, BarChart3, Brain as BrainIcon, CalendarDays, Check, CheckCircle2, Clock, FileText, Gavel, Headphones, MessageCircle, Pencil, Rocket, Send, Shield, Sparkles, Trash2, Upload, Users } from 'lucide-react'
import { api } from '../api'
import { useMe } from '../store'

const card = 'rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm'
const field = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm'
const btn = 'rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'
const link = 'rounded-md px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-50'
const chips = [['⭐', 'Project deadline policy?'], ['📊', 'Latest project status?'], ['📘', 'What features does TeamFlow have?', true], ['⚠️', 'Why is the project at risk?'], ['💡', 'Show meeting summary']]
const quick = [
  [CalendarDays, 'bg-blue-100 text-blue-600', 'Project Information', 'Get details about any project, deadlines and status.', 'What is the status and deadline of each project?'],
  [Users, 'bg-emerald-100 text-emerald-600', 'Team & Roles', 'Know who owns and works on your projects.', 'Who is the owner and who are the team members of each project?'],
  [BarChart3, 'bg-violet-100 text-violet-600', 'Reports & Analytics', 'View insights and reports from your workspace.', null],
  [Shield, 'bg-amber-100 text-amber-600', 'Policies & Guidelines', 'Find company policies and best practices.', 'What are our company policies and guidelines?'],
  [Rocket, 'bg-teal-100 text-teal-600', 'Feature Help', 'Learn how to use any feature in TeamFlow.', 'How do I create a project and add tasks in TeamFlow?', true],
  [Headphones, 'bg-pink-100 text-pink-600', 'Support', 'Get help and troubleshooting steps.', 'My notifications are not showing. What should I check in TeamFlow?', true],
]
const tabs = ['Quick Answers', 'Documents', 'Ask from Projects', 'Knowledge Base']
const ago = (d) => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }
const clean = (t) => t.replace(/\*\*/g, '').replace(/^\s*\* /gm, '• ')

export default function Brain() {
  const me = useMe(); const admin = me.access === 'admin'
  const nav = useNavigate(); const { pathname } = useLocation()
  const [data, setData] = useState({ items: [], projects: [], gaps: [] })
  const [history, setHistory] = useState([]); const [all, setAll] = useState(false)
  const [tab, setTab] = useState(tabs[0]); const [project, setProject] = useState(''); const [q, setQ] = useState(''); const [reply, setReply] = useState(null)
  const [find, setFind] = useState(''); const [found, setFound] = useState(null)
  const [title, setTitle] = useState(''); const [text, setText] = useState(''); const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('')
  const load = async () => {
    setData((await api.get('/brain')).data); setFound(null)
    setHistory((await api.get('/brain/history')).data.items)
  }
  const run = async (fn) => { setBusy(true); setMsg(''); try { await fn() } catch (e) { setMsg(e.response?.data?.message || 'Something went wrong') } setBusy(false) }
  useEffect(() => { run(load) }, [])

  const show = (r) => { setReply(r); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const ask = (question, help) => !busy && question.trim() && run(async () => {
    setQ(question); setReply(null)
    if (help) return show({ question, answer: (await api.post('/ai/help', { question })).data.text, sources: [], help: true })
    show({ question, ...(await api.post('/brain/ask', { question, project })).data })
    setHistory((await api.get('/brain/history')).data.items)
  })
  const summary = (body) => run(async () => show((await api.post('/brain/summary', body)).data))

  // opens the original upload; a PDF jumps to the cited page
  const open = async (s) => {
    const id = s.id || s._id
    if (s.kind === 'live') return nav(`${admin ? '/admin' : ''}/projects`)
    const tabWin = window.open('', '_blank')
    try {
      const r = await api.get(`/brain/${id}/file`, { responseType: 'blob' })
      const url = URL.createObjectURL(r.data)
      if (/pdf|text/.test(r.data.type) && tabWin) tabWin.location = url + (s.page ? `#page=${s.page}` : '')
      else { tabWin?.close(); const a = document.createElement('a'); a.href = url; a.download = s.title.endsWith('.docx') ? s.title : `${s.title}.docx`; a.click() }
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch { tabWin?.close(); setMsg('The original file is not available. Upload it again to open it from here.') }
  }

  const save = () => run(async () => {
    const body = new FormData(); body.append('title', title); body.append('project', project)
    if (file) body.append('file', file); else body.append('text', text)
    const r = await api.post('/brain', body)
    setTitle(''); setText(''); setFile(null); await load()
    setMsg(r.data.status === 'pending' ? 'Sent for admin approval' : 'Saved')
  })
  const search = () => run(async () => setFound(find.trim() ? (await api.get('/brain', { params: { q: find } })).data.items : null))

  const row = (i) => (
    <div key={i._id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 py-3 text-sm first:border-0">
      {i.kind === 'decision' ? <Gavel size={18} className="text-violet-600" /> : <FileText size={18} className="text-red-500" />}
      <div className="min-w-0 flex-1"><p className="font-semibold text-slate-800">{i.title} {i.status === 'pending' && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">pending</span>}</p>
        <p className="truncate text-xs text-slate-500">{i.createdBy?.name} · {i.preview}</p>
        {i.history?.length > 0 && <details className="text-xs text-slate-500"><summary>History ({i.history.length})</summary>{i.history.map((v, n) => <p key={n}>{new Date(v.at).toLocaleDateString()}: {v.text} (changed by {v.by})</p>)}</details>}</div>
      {i.hasFile && <button className={link} onClick={() => open(i)}>Open</button>}
      {i.status === 'approved' && <button className={link} disabled={busy} onClick={() => summary({ id: i._id })}>Summary</button>}
      {admin && i.kind === 'decision' && <button aria-label="Edit" className={link} onClick={() => { const t = window.prompt('Edit decision', i.text); if (t && t !== i.text) run(async () => { await api.patch(`/brain/${i._id}`, { text: t }); await load() }) }}><Pencil size={14} /></button>}
      {admin && i.status === 'pending' && <button aria-label="Approve" className={link} onClick={() => run(async () => { await api.patch(`/brain/${i._id}/approve`); await load() })}><Check size={15} /></button>}
      {(admin || (i.status === 'pending' && i.createdBy?._id === me.id)) && <button aria-label="Delete" className="p-1 text-red-600" onClick={() => window.confirm('Delete this item?') && run(async () => { await api.delete(`/brain/${i._id}`); await load() })}><Trash2 size={14} /></button>}
    </div>)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-5 overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b1550] via-[#1c2fc0] to-[#3b6cf0] px-6 py-5 text-white">
        <span className="hidden h-24 w-24 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 shadow-lg sm:grid"><BrainIcon size={52} /></span>
        <div className="mr-auto"><h1 className="text-2xl font-bold text-white sm:text-4xl">Company Brain <span className="rounded-full bg-white/15 px-3 py-1 align-middle text-xs">Beta</span></h1>
          <p className="mt-1 text-indigo-100 sm:text-lg">Your AI-powered company knowledge assistant</p>
          <p className="mt-2 flex flex-wrap gap-4 text-xs">{['Search across all documents', 'Get instant answers', 'With real sources'].map((t) => <span key={t} className="flex items-center gap-1.5"><CheckCircle2 size={14} className="text-cyan-300" />{t}</span>)}</p></div>
        <p className="hidden -rotate-6 text-2xl italic text-indigo-100 lg:block">Ask anything…</p>
        <svg aria-hidden viewBox="0 0 100 100" className="-mb-5 hidden h-32 w-32 md:block"><path d="M50 8v12" stroke="#a5b4fc" strokeWidth="3" /><circle cx="50" cy="8" r="4" fill="#22d3ee" /><rect x="18" y="20" width="64" height="46" rx="22" fill="#eef2ff" /><rect x="27" y="30" width="46" height="27" rx="13" fill="#0f172a" /><circle cx="40" cy="43" r="5" fill="#22d3ee" /><circle cx="60" cy="43" r="5" fill="#22d3ee" /><path d="M28 100c0-20 8-30 22-30s22 10 22 30z" fill="#c7d2fe" /></svg>
      </div>

      <div className={card}>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2 pl-4"><Sparkles size={20} className="text-indigo-600" />
          <input aria-label="Ask" className="min-w-0 flex-1 bg-transparent outline-none" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(q)} placeholder="Ask anything about your projects, company docs, or workflows…" />
          <button aria-label="Send" className={btn} disabled={busy || !q.trim()} onClick={() => ask(q)}><Send size={18} /></button></div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">{chips.map(([icon, c, help]) => <button key={c} className="rounded-full border border-indigo-100 bg-indigo-50/60 px-4 py-1.5 text-sm text-slate-700 hover:border-indigo-300" onClick={() => ask(c, help)}>{icon} {c}</button>)}</div>
      </div>
      {msg && <p role="status" className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm text-indigo-700">{msg}</p>}

      <div className="grid items-start gap-4 xl:grid-cols-4">
        <div className="space-y-4 xl:col-span-3">
          {busy && !reply && q && <p className={`${card} text-sm text-slate-500`}>Searching your company knowledge…</p>}
          {reply && <div className={`${card} border-l-4 !border-l-indigo-500`}>
            {reply.question && <p className="mb-1 text-sm font-semibold text-indigo-700">{reply.question}</p>}
            <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-800">{clean(reply.answer)}</p>
            {reply.help && <p className="mt-2 text-xs text-slate-500">From TeamFlow help, not from your documents.</p>}</div>}
          <div className={card}>
            <div role="tablist" className="mb-4 flex gap-6 overflow-x-auto border-b border-slate-100">{tabs.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={`whitespace-nowrap border-b-2 pb-2 text-sm font-semibold ${tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600'}`} onClick={() => setTab(t)}>{t}</button>)}</div>
            {tab === tabs[0] && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{quick.map(([Icon, tone, name, about, question, help]) => (
              <button key={name} className="flex gap-3 rounded-xl border border-indigo-100 p-4 text-left hover:border-indigo-400 hover:shadow" onClick={() => (question ? ask(question, help) : nav(`${admin ? '/admin' : ''}/analytics`))}>
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${tone}`}><Icon size={22} /></span><span className="flex-1"><b className="block text-sm text-slate-800">{name}</b><span className="text-xs text-slate-500">{about}</span></span><ArrowRight size={16} className="self-end text-blue-600" /></button>))}</div>}
            {tab === tabs[1] && <div className="space-y-3">
              <div className="flex gap-2"><input className={field} value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} placeholder="Search inside documents" /><button className={btn} onClick={search}>Search</button></div>
              <div className="flex flex-wrap items-center gap-2">
                <input className={`${field} sm:!w-56`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" />
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 px-4 py-2 text-sm text-indigo-600"><Upload size={16} />{file ? file.name : 'Choose PDF, DOCX or TXT (max 5 MB)'}<input type="file" key={file ? 'f' : 'e'} accept=".pdf,.docx,.txt" className="sr-only" onChange={(e) => setFile(e.target.files[0] || null)} /></label>
                <button className={btn} disabled={busy || !file} onClick={save}>Upload</button></div>
              <div>{(found || data.items).filter((i) => i.kind === 'document').map(row)}{!(found || data.items).some((i) => i.kind === 'document') && <p className="text-sm text-slate-500">No documents found.</p>}</div></div>}
            {tab === tabs[2] && <div className="space-y-2">
              <select aria-label="Ask about" className={field} value={project} onChange={(e) => setProject(e.target.value)}><option value="">Questions use: whole company</option>{data.projects.map((p) => <option key={p._id} value={p._id}>Questions use: {p.name}</option>)}</select>
              {data.projects.map((p) => <div key={p._id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 py-2 text-sm"><b className="mr-auto">{p.name}</b>
                <button className={link} disabled={busy} onClick={() => ask(`Why is the deadline of ${p.name} delayed?`)}>Why delayed?</button>
                <button className={link} disabled={busy} onClick={() => ask(`What is the status of ${p.name}?`)}>Status</button>
                <button className={link} disabled={busy} onClick={() => summary({ project: p._id })}>Summarise</button></div>)}
              {!data.projects.length && <p className="text-sm text-slate-500">You are not in any project yet.</p>}</div>}
            {tab === tabs[3] && <div className="space-y-3">
              <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Decision title" />
              <textarea className={field} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="What was decided and why" />
              <button className={btn} disabled={busy || !title.trim() || !text.trim() || !!file} onClick={save}>Save decision</button>
              {data.gaps.length > 0 && <ul className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{data.gaps.map((g) => <li key={g}>{g}</li>)}</ul>}
              <div>{[...data.items].sort((a, b) => (b.status === 'pending') - (a.status === 'pending')).map(row)}</div></div>}
          </div>
          <div className={card}>
            <div className="mb-2 flex items-center gap-2"><Clock size={18} /><h2 className="mr-auto font-semibold text-slate-800">Recent Queries</h2>{history.length > 3 && <button className={link} onClick={() => setAll(!all)}>{all ? 'Show less' : 'View All'}</button>}</div>
            {history.slice(0, all ? 50 : 3).map((h) => <button key={h._id} className="flex w-full items-center gap-3 border-t border-slate-100 py-2.5 text-left text-sm" onClick={() => { setQ(h.question); show(h) }}><MessageCircle size={16} className="text-blue-600" /><span className="min-w-0 flex-1 truncate font-medium">{h.question}</span><span className="text-xs text-slate-500">{ago(h.createdAt)}</span></button>)}
            {!history.length && <p className="text-sm text-slate-500">Your questions will appear here.</p>}
          </div>
        </div>
        <div className="space-y-4">
          <div className={card}>
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-slate-800"><FileText size={18} className="text-blue-600" />Sources &amp; Citations</h2>
            {!reply?.sources.length && <p className="text-sm text-slate-500">{reply ? 'No source for this answer.' : 'Ask a question to see its sources.'}</p>}
            {reply?.sources.map((s) => <button key={s.n} disabled={s.kind !== 'live' && s.hasFile === false} title={s.hasFile === false ? 'No original file' : 'Open'} className="block w-full border-t border-slate-100 py-2 text-left text-sm enabled:hover:bg-indigo-50" onClick={() => open(s)}>
              <b className="break-words">[{s.n}] {s.title}</b><span className="block text-xs text-indigo-600">{s.page ? `Page ${s.page}` : s.kind}</span><span className="line-clamp-3 text-xs text-slate-500">{s.snippet}</span></button>)}
            <p className="mt-3 rounded-xl bg-indigo-50 p-3 text-xs text-indigo-800">Sources come only from approved documents and projects you can see. Page numbers are available for PDFs.</p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 p-5 text-white"><BrainIcon size={32} /><h2 className="mt-2 font-bold text-white">Smart Search, Smart Work</h2><p className="mt-1 text-xs text-indigo-100">Find answers, get insights, and work smarter with Company Brain.</p>
            <button className="mt-3 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-blue-700" onClick={() => ask('How does Company Brain work in TeamFlow?', true)}>Learn More →</button></div>
        </div>
      </div>
    </div>
  )
}
