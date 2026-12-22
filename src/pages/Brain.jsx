import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  Brain as BrainIcon,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Gavel,
  Headphones,
  MessageCircle,
  Pencil,
  PenLine,
  Plus,
  Rocket,
  Send,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { api } from '../api'
import { ask as confirmAsk, Modal } from '../ui'
import { useMe } from '../store'

const card = 'rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5'
const field = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm'
const btn = 'rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'
const link = 'rounded-md px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 disabled:opacity-50'
const chips = [
  ['⭐', 'Project deadline policy?'],
  ['📊', 'Latest project status?'],
  ['📘', 'What features does TeamFlow have?', true],
  ['⚠️', 'Why is the project at risk?'],
  ['💡', 'Show meeting summary'],
]
const quick = [
  [
    CalendarDays,
    'bg-blue-100 text-blue-600',
    'Project Information',
    'Get details about any project, deadlines and status.',
    'What is the status and deadline of each project?',
  ],
  [
    Users,
    'bg-emerald-100 text-emerald-600',
    'Team & Roles',
    'Know who owns and works on your projects.',
    'Who is the owner and who are the team members of each project?',
  ],
  [BarChart3, 'bg-violet-100 text-violet-600', 'Reports & Analytics', 'View insights and reports from your workspace.', null],
  [
    Shield,
    'bg-amber-100 text-amber-600',
    'Policies & Guidelines',
    'Find company policies and best practices.',
    'What are our company policies and guidelines?',
  ],
  [
    Rocket,
    'bg-teal-100 text-teal-600',
    'Feature Help',
    'Learn how to use any feature in TeamFlow.',
    'How do I create a project and add tasks in TeamFlow?',
    true,
  ],
  [
    Headphones,
    'bg-pink-100 text-pink-600',
    'Support',
    'Get help and troubleshooting steps.',
    'My notifications are not showing. What should I check in TeamFlow?',
    true,
  ],
]
const tabs = ['Quick Answers', 'Documents', 'Ask from Projects', 'Knowledge Base']
const ago = (d) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000))
  return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
const clean = (t) => t.replace(/\*\*/g, '').replace(/^\s*\* /gm, '• ')

const OK = ['pdf', 'docx', 'txt']
const MAX = 5 * 1024 * 1024
const size = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
const isReady = (x) => !x.error && x.state !== 'done' && x.state !== 'duplicate' // still to be sent
const checkFile = (f) =>
  !OK.includes(f.name.split('.').pop().toLowerCase()) ? 'Only PDF, DOCX or TXT' : !f.size ? 'The file is empty' : f.size > MAX ? 'Larger than 5 MB' : ''

// Edit a document or a decision: title, project and (for typed ones) the text
function EditItem({ item, projects, admin, onClose, onSaved }) {
  const [title, setTitle] = useState(item.title)
  const [project, setProject] = useState(item.project || '')
  const [text, setText] = useState(item.text || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const canText = !item.hasFile && item.text !== undefined
  const submit = async (e, close) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const r = await api.patch(`/brain/${item._id}`, { title, project, ...(canText && { text }) })
      onSaved(r.data.status)
      close()
    } catch (x) {
      setErr(x.response?.data?.message || 'Could not save')
      setBusy(false)
    }
  }
  return (
    <Modal title={item.kind === 'decision' ? 'Edit decision' : 'Edit document'} onClose={onClose} wide>
      {(close) => (
        <form onSubmit={(e) => submit(e, close)} className="space-y-3 text-sm">
          <label className="block">
            <span className="mb-1 block font-medium text-slate-700">Title</span>
            <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium text-slate-700">Belongs to</span>
            <select className={field} value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">Whole company</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {canText ? (
            <label className="block">
              <span className="mb-1 block font-medium text-slate-700">Text</span>
              <textarea className={field} rows={7} value={text} onChange={(e) => setText(e.target.value)} required />
            </label>
          ) : (
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              The text comes from the uploaded file, so it cannot be edited here. To change it, upload a new version and delete this one.
            </p>
          )}
          {!admin && (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">After you save, an admin has to approve it again before answers use it.</p>
          )}
          {err && (
            <p role="alert" className="text-xs text-red-600">
              {err}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={close} className="rounded-xl border border-slate-200 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50">
              Cancel
            </button>
            <button className={btn} disabled={busy || !title.trim()}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export default function Brain() {
  const me = useMe()
  const admin = me.access === 'admin'
  const nav = useNavigate()
  const [data, setData] = useState({ items: [], projects: [], gaps: [] })
  const [chats, setChats] = useState([])
  const [all, setAll] = useState(false)
  const [thread, setThread] = useState([])
  const [conv, setConv] = useState(null)
  const [sel, setSel] = useState(null)
  const [pending, setPending] = useState('')
  const [tab, setTab] = useState(tabs[0])
  const [project, setProject] = useState('')
  const [q, setQ] = useState('')
  const [find, setFind] = useState('')
  const [findProject, setFindProject] = useState('')
  const [found, setFound] = useState(null)
  const [upProject, setUpProject] = useState('')
  const [queue, setQueue] = useState([])
  const [upTitle, setUpTitle] = useState('')
  const [drag, setDrag] = useState(false)
  const [writing, setWriting] = useState(false)
  const [wTitle, setWTitle] = useState('')
  const [wText, setWText] = useState('')
  const [kbTitle, setKbTitle] = useState('')
  const [kbText, setKbText] = useState('')
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const threadRef = useRef(null)
  const tabsRef = useRef(null)
  const [onlyPending, setOnlyPending] = useState(false)
  const loadChats = async () => setChats((await api.get('/brain/history')).data.conversations || [])
  const load = async () => {
    setData((await api.get('/brain')).data)
    setFound(null)
    await loadChats()
  }
  const run = async (fn) => {
    setBusy(true)
    setMsg('')
    try {
      await fn()
    } catch (e) {
      setMsg(e.response?.data?.message || 'Something went wrong')
    }
    setBusy(false)
  }
  useEffect(() => {
    run(load)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const curIdx = sel ?? thread.length - 1
  const cur = thread[curIdx]
  const add = (turn) => {
    setThread((t) => [...t, turn])
    setSel(null)
    setTimeout(() => threadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }
  const newChat = () => {
    setThread([])
    setConv(null)
    setSel(null)
    setQ('')
  }
  // every question goes into the open chat, so a follow-up is understood together with what came before it
  const ask = (question, help) =>
    !busy &&
    question.trim() &&
    run(async () => {
      setQ('')
      setPending(question)
      try {
        if (help) add({ question, answer: (await api.post('/ai/help', { question })).data.text, sources: [], help: true })
        else {
          const r = (await api.post('/brain/ask', { question, project, conversation: conv })).data
          setConv(r.conversation)
          add({ question, answer: r.answer, sources: r.sources })
          await loadChats()
        }
      } catch (e) {
        setQ(question)
        throw e
      } finally {
        setPending('')
      }
    })
  const summary = (body, label) =>
    run(async () => {
      const r = (await api.post('/brain/summary', body)).data
      add({ question: label, answer: r.answer, sources: r.sources })
    })
  const openChat = (id) =>
    run(async () => {
      const r = (await api.get(`/brain/history/${id}`)).data
      setThread(r.turns)
      setConv(id)
      setSel(null)
      setTimeout(() => threadRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    })
  const delChat = async (id) => {
    if (
      !(await confirmAsk('This removes the chat from your history. Documents and projects are not touched.', {
        title: 'Delete this chat?',
        confirmLabel: 'Delete',
      }))
    )
      return
    run(async () => {
      await api.delete(`/brain/history/${id}`)
      if (conv === id) newChat()
      await loadChats()
    })
  }

  // opens the original upload; a PDF jumps to the cited page
  const open = async (s) => {
    const id = s.id || s._id
    if (s.kind === 'live') return nav(`${admin ? '/admin' : ''}/projects`)
    const tabWin = window.open('', '_blank')
    try {
      const r = await api.get(`/brain/${id}/file`, { responseType: 'blob' })
      const url = URL.createObjectURL(r.data)
      if (/pdf|text/.test(r.data.type) && tabWin) tabWin.location = url + (s.page ? `#page=${s.page}` : '')
      else {
        tabWin?.close()
        const a = document.createElement('a')
        a.href = url
        a.download = s.title.endsWith('.docx') ? s.title : `${s.title}.docx`
        a.click()
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      tabWin?.close()
      setMsg('The original file is not available. Upload it again to open it from here.')
    }
  }

  // ---- upload: several files at once, each one checked, with its own progress
  const patch = (key, p) => setQueue((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)))
  const addFiles = (list) => {
    const picked = [...list]
    setQueue((l) =>
      [
        ...l,
        ...picked.map((file, idx) => ({
          file,
          key: `${file.name}-${file.size}-${Math.random()}`,
          error:
            checkFile(file) ||
            (l.some((x) => x.state !== 'done' && x.file.name === file.name && x.file.size === file.size) ||
            picked.slice(0, idx).some((o) => o.name === file.name && o.size === file.size)
              ? 'Already in this list'
              : ''),
          state: 'ready',
          pct: 0,
        })),
      ].slice(0, 10)
    )
  } // copied first: the input is emptied right after the pick
  // sends one file; `force` adds it even though it looks like a copy of something already there
  const sendOne = async (it, title, force) => {
    patch(it.key, { state: 'uploading', pct: 0, dup: null })
    try {
      const body = new FormData()
      if (title) body.append('title', title)
      body.append('project', upProject)
      body.append('file', it.file)
      if (force) body.append('force', '1')
      const r = await api.post('/brain', body, { onUploadProgress: (e) => patch(it.key, { pct: e.total ? Math.round((e.loaded / e.total) * 100) : 0 }) })
      patch(it.key, { state: 'done', pct: 100, msg: r.data.status === 'pending' ? 'Waiting for admin approval' : 'Added' })
      return 'ok'
    } catch (e) {
      const d = e.response?.status === 409 && e.response.data.duplicate
      if (d) {
        patch(it.key, { state: 'duplicate', dup: d.title })
        return 'dup'
      }
      patch(it.key, { state: 'failed', error: e.response?.data?.message || 'Upload failed' })
      return 'bad'
    }
  }
  const upload = () =>
    run(async () => {
      const ready = queue.filter(isReady)
      const res = []
      for (const it of ready) res.push(await sendOne(it, ready.length === 1 && upTitle.trim(), false))
      const n = (k) => res.filter((x) => x === k).length
      setUpTitle('')
      await load()
      setMsg(
        `${n('ok')} file${n('ok') === 1 ? '' : 's'} added${!admin && n('ok') ? '. An admin has to approve them before answers use them' : ''}${n('dup') ? `, ${n('dup')} already in Company Brain (choose Upload anyway to add it again)` : ''}${n('bad') ? `, ${n('bad')} failed` : ''}`
      )
    })
  const again = (it) =>
    run(async () => {
      await sendOne(it, '', true)
      await load()
    })
  // a typed document or decision with the name of an existing one: ask before adding it
  const postItem = async (body) => {
    try {
      return await api.post('/brain', body)
    } catch (e) {
      const d = e.response?.status === 409 && e.response.data.duplicate
      if (!d) throw e
      if (!(await confirmAsk(`“${d.title}” is already in Company Brain. Add this one anyway?`, { title: 'Looks like a copy', confirmLabel: 'Add anyway' })))
        return null
      body.append('force', '1')
      return api.post('/brain', body)
    }
  }
  const writeDoc = () =>
    run(async () => {
      const body = new FormData()
      body.append('title', wTitle)
      body.append('text', wText)
      body.append('kind', 'document')
      body.append('project', upProject)
      const r = await postItem(body)
      if (!r) return
      setWTitle('')
      setWText('')
      setWriting(false)
      await load()
      setMsg(r.data.status === 'pending' ? 'Sent for admin approval' : 'Saved')
    })
  const saveDecision = () =>
    run(async () => {
      const body = new FormData()
      body.append('title', kbTitle)
      body.append('text', kbText)
      body.append('project', upProject)
      const r = await postItem(body)
      if (!r) return
      setKbTitle('')
      setKbText('')
      await load()
      setMsg(r.data.status === 'pending' ? 'Sent for admin approval' : 'Saved')
    })
  const search = () =>
    run(async () => setFound(find.trim() || findProject ? (await api.get('/brain', { params: { q: find, project: findProject } })).data.items : null))
  const del = async (i) => {
    if (!(await confirmAsk(`“${i.title}” and its original file will be removed for everyone.`, { title: 'Delete this item?', confirmLabel: 'Delete' }))) return
    run(async () => {
      await api.delete(`/brain/${i._id}`)
      await load()
    })
  }
  const projName = (id) => data.projects.find((p) => p._id === id)?.name

  // the Knowledge Base card: what the answers can use, and what is still waiting for an admin
  const approved = data.items.filter((i) => i.status === 'approved')
  const waiting = data.items.filter((i) => i.status === 'pending')
  const stats = [
    [approved.filter((i) => i.kind === 'document').length, 'Documents'],
    [approved.filter((i) => i.kind === 'decision').length, 'Decisions'],
    [waiting.length, admin ? 'To review' : 'Waiting'],
  ]
  const goTo = (t, pendingOnly = false) => {
    setTab(t)
    setOnlyPending(pendingOnly)
    setTimeout(() => tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }
  const row = (i) => {
    const mine = i.createdBy?._id === me.id
    return (
      <div key={i._id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 py-3 text-sm first:border-0">
        {i.kind === 'decision' ? <Gavel size={18} className="text-violet-600" /> : <FileText size={18} className="text-red-500" />}
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-800">
            {i.title} {i.status === 'pending' && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">pending</span>}{' '}
            {i.project && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">{projName(i.project) || 'Project'}</span>}
          </p>
          <p className="truncate text-xs text-slate-500">
            {i.createdBy?.name} · {i.hasFile ? 'uploaded file' : 'written here'} · {i.preview}
          </p>
          {i.history?.length > 0 && (
            <details className="text-xs text-slate-500">
              <summary>History ({i.history.length})</summary>
              {i.history.map((v, n) => (
                <p key={n}>
                  {new Date(v.at).toLocaleDateString()}: {v.text} (changed by {v.by})
                </p>
              ))}
            </details>
          )}
        </div>
        {i.hasFile && (
          <button className={link} onClick={() => open(i)}>
            Open
          </button>
        )}
        {i.status === 'approved' && (
          <button className={link} disabled={busy} onClick={() => summary({ id: i._id }, `Summary of “${i.title}”`)}>
            Summary
          </button>
        )}
        {(admin || mine) && (
          <button aria-label="Edit" title="Edit" className={link} onClick={() => setEditing(i)}>
            <Pencil size={14} />
          </button>
        )}
        {admin && i.status === 'pending' && (
          <button
            aria-label="Approve"
            title="Approve"
            className={link}
            onClick={() =>
              run(async () => {
                await api.patch(`/brain/${i._id}/approve`)
                await load()
              })
            }
          >
            <Check size={15} />
          </button>
        )}
        {(admin || (i.status === 'pending' && mine)) && (
          <button aria-label="Delete" title="Delete" className="p-1 text-red-600" onClick={() => del(i)}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-5 overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b1550] via-[#1c2fc0] to-[#3b6cf0] px-6 py-5 text-white">
        <span className="hidden h-24 w-24 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 shadow-lg sm:grid">
          <BrainIcon size={52} />
        </span>
        <div className="mr-auto">
          <h1 className="text-2xl font-bold text-white sm:text-4xl">
            Company Brain <span className="rounded-full bg-white/15 px-3 py-1 align-middle text-xs">Beta</span>
          </h1>
          <p className="mt-1 text-indigo-100 sm:text-lg">Your AI-powered company knowledge assistant</p>
          <p className="mt-2 flex flex-wrap gap-4 text-xs">
            {['Search across all documents', 'Get instant answers', 'With real sources'].map((t) => (
              <span key={t} className="flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-cyan-300" />
                {t}
              </span>
            ))}
          </p>
        </div>
        <p className="hidden -rotate-6 text-2xl italic text-indigo-100 lg:block">Ask anything…</p>
        <svg aria-hidden viewBox="0 0 100 100" className="-mb-5 hidden h-32 w-32 md:block">
          <path d="M50 8v12" stroke="#a5b4fc" strokeWidth="3" />
          <circle cx="50" cy="8" r="4" fill="#22d3ee" />
          <rect x="18" y="20" width="64" height="46" rx="22" fill="#eef2ff" />
          <rect x="27" y="30" width="46" height="27" rx="13" fill="#0f172a" />
          <circle cx="40" cy="43" r="5" fill="#22d3ee" />
          <circle cx="60" cy="43" r="5" fill="#22d3ee" />
          <path d="M28 100c0-20 8-30 22-30s22 10 22 30z" fill="#c7d2fe" />
        </svg>
      </div>

      <div className={card}>
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2 pl-4">
          <Sparkles size={20} className="text-indigo-600" />
          <input
            aria-label="Ask"
            className="min-w-0 flex-1 bg-transparent outline-none"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask(q)}
            placeholder={thread.length ? 'Ask a follow-up question…' : 'Ask anything about your projects, company docs, or workflows…'}
          />
          {thread.length > 0 && (
            <button className={link} onClick={newChat}>
              New chat
            </button>
          )}
          <button aria-label="Send" className={btn} disabled={busy || !q.trim()} onClick={() => ask(q)}>
            <Send size={18} />
          </button>
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {chips.map(([icon, c, help]) => (
            <button
              key={c}
              className="rounded-full border border-indigo-100 bg-indigo-50/60 px-4 py-1.5 text-sm text-slate-700 hover:border-indigo-300"
              onClick={() => ask(c, help)}
            >
              {icon} {c}
            </button>
          ))}
        </div>
      </div>
      {msg && (
        <p role="status" className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm text-indigo-700">
          {msg}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-4">
        <div className="space-y-4 xl:col-span-3">
          {(thread.length > 0 || pending) && (
            <div ref={threadRef} className={`${card} space-y-4 scroll-mt-4`}>
              <div className="flex items-center gap-2">
                <MessageCircle size={18} className="text-blue-600" />
                <h2 className="mr-auto font-semibold text-slate-800">{thread.length > 1 ? 'Conversation' : 'Answer'}</h2>
                <button className={link} onClick={newChat}>
                  <Plus size={13} className="mr-0.5 inline" />
                  New chat
                </button>
              </div>
              {thread.map((t, i) => (
                <div key={i} onClick={() => setSel(i)} className={`cursor-pointer border-l-4 pl-4 ${i === curIdx ? 'border-indigo-500' : 'border-slate-200'}`}>
                  <p className="mb-1 text-sm font-semibold text-indigo-700">{t.question}</p>
                  <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-800">{clean(t.answer)}</p>
                  {t.help && <p className="mt-2 text-xs text-slate-500">From TeamFlow help, not from your documents.</p>}
                  {!t.help && (
                    <p className="mt-1 text-xs text-slate-500">
                      {t.sources.length
                        ? `${t.sources.length} source${t.sources.length === 1 ? '' : 's'}, shown under Sources & Citations`
                        : 'No source for this answer.'}
                    </p>
                  )}
                </div>
              ))}
              {pending && (
                <div className="border-l-4 border-indigo-300 pl-4">
                  <p className="mb-1 text-sm font-semibold text-indigo-700">{pending}</p>
                  <p className="text-sm text-slate-500">Searching your company knowledge…</p>
                </div>
              )}
            </div>
          )}
          <div ref={tabsRef} className={`${card} scroll-mt-4`}>
            <div role="tablist" className="mb-4 flex gap-6 overflow-x-auto border-b border-slate-100">
              {tabs.map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={tab === t}
                  className={`whitespace-nowrap border-b-2 pb-2 text-sm font-semibold ${tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600'}`}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === tabs[0] && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {quick.map(([Icon, tone, name, about, question, help]) => (
                  <button
                    key={name}
                    className="flex gap-3 rounded-xl border border-indigo-100 p-4 text-left hover:border-indigo-400 hover:shadow"
                    onClick={() => (question ? ask(question, help) : nav(`${admin ? '/admin' : ''}/analytics`))}
                  >
                    <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${tone}`}>
                      <Icon size={22} />
                    </span>
                    <span className="flex-1">
                      <b className="block text-sm text-slate-800">{name}</b>
                      <span className="text-xs text-slate-500">{about}</span>
                    </span>
                    <ArrowRight size={16} className="self-end text-blue-600" />
                  </button>
                ))}
              </div>
            )}
            {tab === tabs[1] && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <input
                    aria-label="Search inside documents"
                    className={`${field} min-w-0 flex-1`}
                    value={find}
                    onChange={(e) => setFind(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && search()}
                    placeholder="Search inside documents"
                  />
                  <select aria-label="Search in project" className={`${field} sm:!w-52`} value={findProject} onChange={(e) => setFindProject(e.target.value)}>
                    <option value="">All projects</option>
                    {data.projects.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button className={btn} onClick={search}>
                    Search
                  </button>
                </div>
                <div className="rounded-2xl border border-indigo-100 bg-indigo-50/30 p-3">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDrag(true)
                    }}
                    onDragLeave={() => setDrag(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDrag(false)
                      addFiles(e.dataTransfer.files)
                    }}
                    className={`rounded-xl border-2 border-dashed px-4 py-5 text-center text-sm ${drag ? 'border-indigo-500 bg-indigo-50' : 'border-indigo-200'}`}
                  >
                    <Upload size={22} className="mx-auto text-indigo-500" />
                    <p className="mt-1 text-slate-700">
                      Drag PDF, DOCX or TXT files here, or{' '}
                      <label className="cursor-pointer font-semibold text-indigo-600 underline">
                        browse
                        <input
                          type="file"
                          multiple
                          accept=".pdf,.docx,.txt"
                          className="sr-only"
                          aria-label="Choose files"
                          onChange={(e) => {
                            addFiles(e.target.files)
                            e.target.value = ''
                          }}
                        />
                      </label>
                    </p>
                    <p className="text-xs text-slate-500">Up to 10 files, 5 MB each. Scanned PDFs without text cannot be read.</p>
                  </div>
                  {queue.length > 0 && (
                    <ul className="mt-2 space-y-1.5">
                      {queue.map((x) => (
                        <li key={x.key} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs">
                          <FileText size={15} className="shrink-0 text-red-500" />
                          <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{x.file.name}</span>
                          <span className="text-slate-500">{size(x.file.size)}</span>
                          {x.state === 'uploading' && (
                            <span className="w-24">
                              <span className="block h-1.5 overflow-hidden rounded-full bg-slate-200">
                                <span className="block h-full bg-indigo-500" style={{ width: `${x.pct}%` }} />
                              </span>
                            </span>
                          )}
                          {x.state === 'done' && <span className="font-semibold text-emerald-700">{x.msg}</span>}
                          {x.state === 'duplicate' && (
                            <>
                              <span className="font-semibold text-amber-700">Already added as “{x.dup}”</span>
                              <button className="font-semibold text-indigo-600 underline" onClick={() => again(x)}>
                                Upload anyway
                              </button>
                            </>
                          )}
                          {x.error && (
                            <span role="alert" className="font-semibold text-red-600">
                              {x.error}
                            </span>
                          )}
                          {x.state !== 'uploading' && (
                            <button
                              aria-label={`Remove ${x.file.name}`}
                              className="text-slate-400 hover:text-slate-700"
                              onClick={() => setQueue((l) => l.filter((y) => y.key !== x.key))}
                            >
                              <X size={14} />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select aria-label="Belongs to" className={`${field} sm:!w-64`} value={upProject} onChange={(e) => setUpProject(e.target.value)}>
                      <option value="">Belongs to: whole company</option>
                      {data.projects.map((p) => (
                        <option key={p._id} value={p._id}>
                          Belongs to: {p.name}
                        </option>
                      ))}
                    </select>
                    {queue.filter(isReady).length === 1 && (
                      <input className={`${field} sm:!w-64`} value={upTitle} onChange={(e) => setUpTitle(e.target.value)} placeholder="Title (optional)" />
                    )}
                    <button className={`${btn} ml-auto`} disabled={busy || !queue.some(isReady)} onClick={upload}>
                      Upload{queue.filter(isReady).length > 1 ? ` ${queue.filter(isReady).length} files` : ''}
                    </button>
                    {queue.some((x) => x.state === 'done') && (
                      <button className={link} onClick={() => setQueue((l) => l.filter((x) => x.state !== 'done'))}>
                        Clear finished
                      </button>
                    )}
                  </div>
                  {!admin && <p className="mt-2 text-xs text-slate-500">What you add is checked by an admin before answers use it.</p>}
                </div>
                <div>
                  {!writing ? (
                    <button className={link} onClick={() => setWriting(true)}>
                      <PenLine size={13} className="mr-1 inline" />
                      Write a document instead
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-slate-200 p-3">
                      <input className={field} value={wTitle} onChange={(e) => setWTitle(e.target.value)} placeholder="Document title" maxLength={200} />
                      <textarea
                        className={field}
                        rows={5}
                        value={wText}
                        onChange={(e) => setWText(e.target.value)}
                        placeholder="Write or paste the document text"
                      />
                      <div className="flex justify-end gap-2">
                        <button className={link} onClick={() => setWriting(false)}>
                          Cancel
                        </button>
                        <button className={btn} disabled={busy || !wTitle.trim() || !wText.trim()} onClick={writeDoc}>
                          Save document
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div>
                  {onlyPending && (
                    <p className="mb-1 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      Showing only what is waiting for approval.
                      <button className="ml-auto font-semibold text-amber-900 underline" onClick={() => setOnlyPending(false)}>
                        Show all
                      </button>
                    </p>
                  )}
                  {(found || data.items).filter((i) => i.kind === 'document' && (!onlyPending || i.status === 'pending')).map(row)}
                  {!(found || data.items).some((i) => i.kind === 'document' && (!onlyPending || i.status === 'pending')) && (
                    <p className="text-sm text-slate-500">{onlyPending ? 'Nothing is waiting for approval.' : 'No documents found.'}</p>
                  )}
                </div>
              </div>
            )}
            {tab === tabs[2] && (
              <div className="space-y-2">
                <select aria-label="Ask about" className={field} value={project} onChange={(e) => setProject(e.target.value)}>
                  <option value="">Questions use: whole company</option>
                  {data.projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      Questions use: {p.name}
                    </option>
                  ))}
                </select>
                {data.projects.map((p) => (
                  <div key={p._id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 py-2 text-sm">
                    <b className="mr-auto">{p.name}</b>
                    <button className={link} disabled={busy} onClick={() => ask(`Why is the deadline of ${p.name} delayed?`)}>
                      Why delayed?
                    </button>
                    <button className={link} disabled={busy} onClick={() => ask(`What is the status of ${p.name}?`)}>
                      Status
                    </button>
                    <button className={link} disabled={busy} onClick={() => summary({ project: p._id }, `Summary of ${p.name}`)}>
                      Summarise
                    </button>
                  </div>
                ))}
                {!data.projects.length && <p className="text-sm text-slate-500">You are not in any project yet.</p>}
              </div>
            )}
            {tab === tabs[3] && (
              <div className="space-y-3">
                <input className={field} value={kbTitle} onChange={(e) => setKbTitle(e.target.value)} placeholder="Decision title" />
                <textarea className={field} rows={3} value={kbText} onChange={(e) => setKbText(e.target.value)} placeholder="What was decided and why" />
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label="Decision belongs to" className={`${field} sm:!w-64`} value={upProject} onChange={(e) => setUpProject(e.target.value)}>
                    <option value="">Belongs to: whole company</option>
                    {data.projects.map((p) => (
                      <option key={p._id} value={p._id}>
                        Belongs to: {p.name}
                      </option>
                    ))}
                  </select>
                  <button className={`${btn} ml-auto`} disabled={busy || !kbTitle.trim() || !kbText.trim()} onClick={saveDecision}>
                    Save decision
                  </button>
                </div>
                {data.gaps.length > 0 && (
                  <ul className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                    {data.gaps.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                )}
                <div>
                  {onlyPending && (
                    <p className="mb-1 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      Showing only what is waiting for approval.
                      <button className="ml-auto font-semibold text-amber-900 underline" onClick={() => setOnlyPending(false)}>
                        Show all
                      </button>
                    </p>
                  )}
                  {[...data.items]
                    .filter((i) => !onlyPending || i.status === 'pending')
                    .sort((a, b) => (b.status === 'pending') - (a.status === 'pending'))
                    .map(row)}
                </div>
              </div>
            )}
          </div>
          <div className={card}>
            <div className="mb-2 flex items-center gap-2">
              <Clock size={18} />
              <h2 className="mr-auto font-semibold text-slate-800">Chat History</h2>
              {thread.length > 0 && (
                <button className={link} onClick={newChat}>
                  New chat
                </button>
              )}
              {chats.length > 3 && (
                <button className={link} onClick={() => setAll(!all)}>
                  {all ? 'Show less' : 'View All'}
                </button>
              )}
            </div>
            {chats.slice(0, all ? 40 : 3).map((c) => (
              <div key={c.id} className={`flex items-center gap-1 border-t border-slate-100 ${conv === c.id ? 'bg-indigo-50/60' : ''}`}>
                <button className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left text-sm" onClick={() => openChat(c.id)}>
                  <MessageCircle size={16} className="shrink-0 text-blue-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.title}</span>
                    <span className="text-xs text-slate-500">
                      {c.count} {c.count === 1 ? 'question' : 'questions'} · {ago(c.at)}
                    </span>
                  </span>
                </button>
                <button
                  aria-label={`Delete chat ${c.title}`}
                  title="Delete chat"
                  className="rounded-md p-2 text-red-600 hover:bg-red-50"
                  onClick={() => delChat(c.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {!chats.length && <p className="text-sm text-slate-500">Your chats will appear here. Open one to continue it.</p>}
          </div>
        </div>
        <div className="space-y-4">
          <div className={card}>
            <h2 className="mb-2 flex items-center gap-2 font-semibold text-slate-800">
              <FileText size={18} className="text-blue-600" />
              Sources &amp; Citations
            </h2>
            {!cur?.sources.length && <p className="text-sm text-slate-500">{cur ? 'No source for this answer.' : 'Ask a question to see its sources.'}</p>}
            {cur?.sources.map((s) => (
              <button
                key={s.n}
                disabled={s.kind !== 'live' && s.hasFile === false}
                title={s.hasFile === false ? 'No original file' : 'Open'}
                className="block w-full border-t border-slate-100 py-2 text-left text-sm enabled:hover:bg-indigo-50"
                onClick={() => open(s)}
              >
                <b className="break-words">
                  [{s.n}] {s.title}
                </b>
                <span className="block text-xs text-indigo-600">{s.page ? `Page ${s.page}` : s.kind}</span>
                <span className="line-clamp-3 text-xs text-slate-500">{s.snippet}</span>
              </button>
            ))}
            <p className="mt-3 rounded-xl bg-indigo-50 p-3 text-xs text-indigo-800">
              Sources come only from approved documents and projects you can see. Page numbers are available for PDFs.
            </p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 p-5 text-white">
            <div className="flex items-center gap-2">
              <BrainIcon size={26} />
              <h2 className="font-bold text-white">Knowledge Base</h2>
            </div>
            <p className="mt-1 text-xs text-indigo-100">What Company Brain answers from. Only approved items are used.</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {stats.map(([n, l]) => (
                <div key={l} className="rounded-xl bg-white/15 px-1 py-2">
                  <p className="text-xl font-bold leading-none text-white">{n}</p>
                  <p className="mt-1 text-[11px] text-indigo-100">{l}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-blue-700" onClick={() => goTo(tabs[1])}>
                Add knowledge
              </button>
              {waiting.length > 0 && (
                <button
                  className="rounded-full border border-white/50 px-4 py-1.5 text-sm font-semibold text-white hover:bg-white/10"
                  onClick={() => goTo(waiting.some((i) => i.kind === 'document') ? tabs[1] : tabs[3], true)}
                >
                  {admin ? `Review ${waiting.length}` : `See ${waiting.length} waiting`}
                </button>
              )}
            </div>
            <button className="mt-3 text-xs text-indigo-100 underline hover:text-white" onClick={() => ask('How does Company Brain work in TeamFlow?', true)}>
              How does it work?
            </button>
          </div>
        </div>
      </div>
      {editing && (
        <EditItem
          item={editing}
          projects={data.projects}
          admin={admin}
          onClose={() => setEditing(null)}
          onSaved={(st) => {
            setMsg(st === 'pending' && !admin ? 'Saved. An admin has to approve it again before answers use it.' : 'Saved')
            load()
          }}
        />
      )}
    </div>
  )
}
