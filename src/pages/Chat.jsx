import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Ban, Bell, BellOff, Check, CheckCheck, ChevronDown, Download, FileText, Hash, Mic, Paperclip, Send, Smile, Sparkles, Trash2 } from 'lucide-react'
import { useMe, loadMessages, loadOlder, sendMessage, sendFile, addTask, deleteMessage, reactMessage, markRead } from '../store'
import { api } from '../api'
import { Avatar, Field, Modal, ask as confirmAsk, btn, clock, dayKey, inputCls, card } from '../ui'
import { Rich } from './AiPanel'
import { useApi } from './Performance'

const EMPTY = []

// the same six the server accepts (escapes, so the heart keeps its emoji form)
const REACTIONS = ['\u{1F44D}', '\u2764\uFE0F', '\u{1F602}', '\u{1F62E}', '\u{1F622}', '\u{1F64F}']
const EMOJIS = ['😀', '😂', '😊', '😍', '🥰', '😎', '🤔', '😮', '😢', '😡', '👍', '👎', '👏', '🙌', '🙏', '💪', '🔥', '🎉', '✅', '❌', '❤️', '💯', '🚀', '👀']

const kb = (n = 0) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const MAX_FILE = 5 * 1024 * 1024
const MAX_VOICE = 120 // seconds
const dur = (s = 0) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
// Safari cannot play webm/opus, so offer Cloudinary's mp3 version of the same recording as a fallback source
const mp3 = (url) => (url.includes('/video/upload/') ? url.replace(/\.[a-z0-9]+$/i, '.mp3') : null)

// one tick = sent, two grey = delivered to everyone, two blue = everyone has seen it (only on my own messages)
function Ticks({ m, others }) {
  if (m.pending) return <span className="opacity-60" title="Sending…">…</span>
  if (m.deleted || !m.seenBy) return null
  const seen = m.seenBy.length >= others; const got = m.deliveredTo.length >= others; const Icon = got ? CheckCheck : Check
  const label = seen ? (others > 1 ? `Seen by all ${others}` : 'Seen') : got ? (others > 1 ? `Delivered to all ${others} (seen by ${m.seenBy.length})` : 'Delivered') : m.deliveredTo.length ? `Delivered to ${m.deliveredTo.length} of ${others}` : 'Sent'
  return <Icon size={13} className={`inline ${seen ? 'text-sky-300' : 'text-indigo-200'}`} aria-label={label}><title>{label}</title></Icon>
}

// others = how many other people are in this chat (1 for a DM), so we know when "everyone" has seen it
// chat -> work: turn a message into a task in this project (title from the message, you pick who and when)
function TaskFromMessage({ m, project, members, me, onClose }) {
  const dispatch = useDispatch()
  const base = (m.text || m.attachment?.name || 'Follow up').replace(/\s+/g, ' ').trim()
  const [f, setF] = useState({ title: base.slice(0, 100), assignee: members.some((x) => x.id === me.id) ? me.id : '', priority: 'Medium', due: dayKey(new Date(Date.now() + 3 * 864e5)) })
  const submit = async (e) => {
    e.preventDefault(); if (!f.title.trim()) return
    const r = await dispatch(addTask({ title: f.title.trim(), project, assignee: f.assignee || null, priority: f.priority, col: 'To Do', due: f.due, desc: `From chat, ${m.sender.name}: "${base.slice(0, 400)}"` }))
    if (r.meta.requestStatus === 'fulfilled') onClose()
  }
  return (
    <Modal title="Make a task from this message" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label="Task"><input autoFocus className={inputCls} value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Assign to"><select className={inputCls} value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })}><option value="">Nobody yet</option>{members.map((x) => <option key={x.id} value={x.id}>{x.name}{x.id === me.id ? ' (you)' : ''}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority"><select className={inputCls} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{['High', 'Medium', 'Low'].map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="Due"><input type="date" className={inputCls} value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
        </div>
        <button className={`${btn} w-full justify-center`}>Create task</button>
      </form>
    </Modal>
  )
}

// a bubble that is being sent, or just arrived from someone else, slides in from its own side;
// history, and the server's confirmation of my own message, do not replay it
const arrival = (m, mine) => (m.pending ? 'msg-in-r' : !mine && Date.now() - new Date(m.createdAt) < 10000 ? 'msg-in-l' : '')

export function ChatBox({ channel, height = 'h-96', others = 1, readOnly = false, members = [] }) {
  const dispatch = useDispatch(); const me = useMe()
  const msgs = useSelector((s) => s.chat[channel]) || EMPTY
  const [text, setText] = useState(''); const [menu, setMenu] = useState(null); const [pick, setPick] = useState(false); const [taskFor, setTaskFor] = useState(null); const [busy, setBusy] = useState(false); const [note, setNote] = useState(''); const end = useRef(null); const fileRef = useRef(null)
  const [rec, setRec] = useState(null); const recorder = useRef(null); const chunks = useRef([]); const timer = useRef(null); const startedAt = useRef(0); const cancelled = useRef(false)
  useEffect(() => { dispatch(loadMessages(channel)) }, [channel, dispatch])
  const [noMore, setNoMore] = useState(false); const [older, setOlder] = useState(false)
  useEffect(() => { setNoMore(false) }, [channel])
  const showOlder = async () => {
    setOlder(true)
    const r = await dispatch(loadOlder({ channel, before: msgs[0].createdAt }))
    if (r.meta.requestStatus === 'fulfilled' && r.payload.length < 100) setNoMore(true)
    setOlder(false)
  }
  // scroll down for a new message, but not when older ones were added at the top
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs[msgs.length - 1]?.id])
  // opening a chat (or a new message arriving while it is open and visible) marks it seen
  const last = msgs[msgs.length - 1]; const lastFromOther = !!last && last.sender.id !== me.id
  useEffect(() => {
    if (!lastFromOther) return undefined
    const ping = () => { if (document.visibilityState === 'visible') api.post('/chat/seen', { channel }).then(() => window.dispatchEvent(new Event('chat-read'))).catch(() => {}) }
    ping(); document.addEventListener('visibilitychange', ping)
    return () => document.removeEventListener('visibilitychange', ping)
  }, [channel, msgs.length, lastFromOther])
  // voice message: record with the microphone, then upload it like any other file
  const stopRec = () => { if (recorder.current?.state === 'recording') recorder.current.stop() }
  const cancelRec = () => { cancelled.current = true; stopRec() }
  const startRec = async () => {
    setNote('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setNote('Voice messages are not supported in this browser.'); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t))
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      chunks.current = []; cancelled.current = false
      mr.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop()); clearInterval(timer.current); setRec(null)
        if (cancelled.current || !chunks.current.length) return
        const type = (mr.mimeType || 'audio/webm').split(';')[0]
        const file = new File(chunks.current, `voice-message.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`, { type })
        if (file.size > MAX_FILE) { setNote('That recording is too long to send.'); return }
        setBusy(true); await dispatch(sendFile({ channel, file, duration: Math.round((Date.now() - startedAt.current) / 1000) })); setBusy(false)
      }
      mr.start(); recorder.current = mr; startedAt.current = Date.now(); setRec({ secs: 0 })
      timer.current = setInterval(() => { const secs = Math.round((Date.now() - startedAt.current) / 1000); setRec({ secs }); if (secs >= MAX_VOICE) stopRec() }, 250)
    } catch { setNote('Microphone access was blocked. Allow the microphone in your browser to record.') }
  }
  useEffect(() => () => { cancelled.current = true; clearInterval(timer.current); if (recorder.current?.state === 'recording') recorder.current.stop() }, []) // leaving the chat drops a recording
  const pickFile = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    if (file.size > MAX_FILE) { setNote('That file is over 5 MB. Please choose a smaller one.'); return }
    setNote(''); setBusy(true)
    const r = await dispatch(sendFile({ channel, file, text: text.trim() }))
    setBusy(false)
    if (r.meta.requestStatus === 'fulfilled') setText('')
  }
  const send = async () => {
    const v = text.trim(); if (!v) return
    setText(''); setPick(false)
    const r = await dispatch(sendMessage({ channel, text: v, tmpId: `tmp-${Date.now()}`, me: { id: me.id, name: me.name } }))
    if (r.meta.requestStatus === 'rejected') setText((now) => now || v) // not sent: give the words back
  }
  const del = async (m, scope) => {
    setMenu(null)
    if (scope === 'all' && !(await confirmAsk('This message will be removed for everyone in this chat.', { title: 'Delete message?', confirmLabel: 'Delete for everyone' }))) return
    dispatch(deleteMessage({ id: m.id, channel, scope }))
  }
  const react = (m, emoji) => { setMenu(null); dispatch(reactMessage({ id: m.id, emoji })) }
  return (
    <div className="flex flex-col min-h-0">
      {taskFor && <TaskFromMessage m={taskFor} project={channel.slice('project:'.length)} members={members} me={me} onClose={() => setTaskFor(null)} />}
      <div className={`${height} overflow-y-auto flex flex-col gap-2 pr-1`}>
        {msgs.length === 0 && <p className="text-xs text-slate-400 m-auto">No messages yet. Say hello!</p>}
        {msgs.length >= 100 && !noMore && <button type="button" onClick={showOlder} disabled={older} className="mx-auto shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-indigo-600 hover:bg-slate-200 disabled:opacity-60">{older ? 'Loading…' : 'Show earlier messages'}</button>}
        {msgs.map((m) => {
          const mine = m.sender.id === me.id
          return (
            <div key={m.id} className={`${arrival(m, mine)} group relative max-w-[85%] text-sm rounded-lg px-3 py-1.5 ${m.deleted ? `border border-dashed border-slate-300 text-slate-400 ${mine ? 'self-end' : 'self-start'}` : mine ? 'self-end bg-indigo-600 text-white' : 'self-start bg-slate-100'}`}>
              {!mine && <p className="text-xs font-semibold">{m.sender.name}</p>}
              {!m.deleted && m.attachment && (m.attachment.kind === 'audio'
                ? <div className="mb-1 flex items-center gap-2"><audio controls preload="none" className="h-9 max-w-[230px]"><source src={m.attachment.url} />{mp3(m.attachment.url) && <source src={mp3(m.attachment.url)} type="audio/mpeg" />}</audio><span className="text-[10px] opacity-70">{dur(m.attachment.duration)}</span></div>
                : m.attachment.kind === 'image'
                ? <a href={m.attachment.url} target="_blank" rel="noopener noreferrer"><img src={m.attachment.url} alt={m.attachment.name} loading="lazy" className="mb-1 max-h-56 max-w-full rounded-md object-cover" /></a>
                : <a href={m.attachment.url} target="_blank" rel="noopener noreferrer" className={`mb-1 flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs ${mine ? 'border-white/30 bg-white/10' : 'border-slate-200 bg-white text-slate-700'}`}>
                  <FileText size={16} className="shrink-0" /><span className="min-w-0"><span className="block max-w-[14rem] truncate font-medium">{m.attachment.name}</span><span className="opacity-70">{kb(m.attachment.size)}</span></span><Download size={14} className="shrink-0 opacity-70" /></a>)}
              {m.deleted
                ? <p className="flex items-center gap-1 text-xs italic"><Ban size={12} />This message was deleted</p>
                : m.text ? <p className="whitespace-pre-wrap break-words">{m.text}</p> : null}
              {!m.deleted && m.reactions?.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {m.reactions.map((r) => {
                    const on = r.users.includes(me.id)
                    return <button key={r.emoji} onClick={() => !readOnly && react(m, r.emoji)} aria-label={`${r.emoji} ${r.users.length}`}
                      className={`rounded-full border px-1.5 py-0.5 text-xs ${on ? 'border-indigo-300 bg-indigo-100 text-indigo-700' : mine ? 'border-white/30 bg-white/15 text-white' : 'border-slate-200 bg-white text-slate-600'}`}>{r.emoji} {r.users.length}</button>
                  })}
                </div>)}
              <p className={`text-[10px] text-right ${m.deleted ? 'text-slate-300' : mine ? 'text-indigo-200' : 'text-slate-400'}`}>{clock(m.createdAt)}{mine && <> <Ticks m={m} others={others} /></>}</p>
              {!readOnly && !m.pending && <button onClick={() => setMenu(menu === m.id ? null : m.id)} aria-label="Message options" title="React or delete"
                className={`absolute -top-2 ${mine ? '-left-2' : '-right-2'} grid h-5 w-5 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 ${menu === m.id ? 'md:opacity-100' : ''}`}><ChevronDown size={12} /></button>}
              {menu === m.id && (
                <>
                  <button aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setMenu(null)} />
                  <div className={`menu-pop ${mine ? '' : 'menu-pop-l'} absolute top-full z-20 mt-1 w-52 rounded-lg border border-slate-200 bg-white py-1 text-xs text-slate-700 shadow-lg ${mine ? 'right-0' : 'left-0'}`}>
                    {!m.deleted && (
                      <div className="flex justify-between border-b border-slate-100 px-2 pb-1.5 pt-1">
                        {REACTIONS.map((e) => <button key={e} onClick={() => react(m, e)} aria-label={`React ${e}`} className="rounded px-1 text-base hover:bg-slate-100">{e}</button>)}
                      </div>)}
                    {!m.deleted && channel.startsWith('project:') && members.length > 0 && <button onClick={() => { setMenu(null); setTaskFor(m) }} className="block w-full px-3 py-2 text-left hover:bg-slate-50">Make a task</button>}
                    <button onClick={() => del(m, 'me')} className="block w-full px-3 py-2 text-left hover:bg-slate-50">Delete for me</button>
                    {mine && !m.deleted && <button onClick={() => del(m, 'all')} className="block w-full px-3 py-2 text-left text-red-600 hover:bg-red-50">Delete for everyone</button>}
                  </div>
                </>)}
            </div>)
        })}
        <div ref={end} />
      </div>
      {readOnly ? <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">You are reading a private chat between other people (read-only).</p> : <>
      {note && <p className="mt-2 text-xs text-red-500">{note}</p>}
      {rec ? (
        <div className="mt-2 flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
          <span className="text-sm tabular-nums text-red-600">{dur(rec.secs)} / {dur(MAX_VOICE)}</span>
          <span className="flex-1 text-xs text-slate-500">Recording…</span>
          <button onClick={cancelRec} aria-label="Cancel recording" title="Cancel" className="text-slate-500 hover:text-red-500"><Trash2 size={16} /></button>
          <button onClick={stopRec} aria-label="Send voice message" title="Send" className="rounded-lg bg-indigo-600 px-3 py-1 text-white"><Send size={15} /></button>
        </div>
      ) : (
      <div className="relative flex gap-2 mt-2">
        <input ref={fileRef} type="file" hidden onChange={pickFile} accept="image/jpeg,image/png,image/gif,image/webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv" />
        {pick && (
          <>
            <button aria-label="Close emoji list" className="fixed inset-0 z-10 cursor-default" onClick={() => setPick(false)} />
            <div className="menu-pop menu-pop-l absolute bottom-full left-0 z-20 mb-2 grid grid-cols-8 gap-0.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
              {EMOJIS.map((e) => <button key={e} onClick={() => setText((t) => t + e)} className="rounded p-1 text-lg hover:bg-slate-100">{e}</button>)}
            </div>
          </>)}
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Send a photo or file" title="Photo or file (max 5 MB)" className="grid w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50">{busy ? <span className="text-[10px]">…</span> : <Paperclip size={16} />}</button>
        <button type="button" onClick={() => setPick((p) => !p)} aria-label="Add emoji" className="grid w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"><Smile size={16} /></button>
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && send()} maxLength={2000} placeholder="Type a message..." className={inputCls} />
        <button onClick={startRec} disabled={busy} aria-label="Record a voice message" title="Voice message" className="grid w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50"><Mic size={16} /></button>
        <button onClick={send} disabled={!text.trim()} aria-label="Send" title="Send" className="bg-indigo-600 text-white rounded-lg px-3 disabled:opacity-40"><Send size={15} /></button>
      </div>)}
      </>}
    </div>
  )
}

// The channels I may use: my project teams + people I share a project with. The server decides (admins get none).
const useChannels = () => {
  const [ch, setCh] = useState(null)
  useEffect(() => {
    let live = true
    api.get('/chat/channels').then(({ data }) => live && setCh(data)).catch(() => live && setCh({ projects: [], people: [] }))
    return () => { live = false }
  }, [])
  return ch
}

// small chat card for the dashboard: the first project team
export function DashChat() {
  const ch = useChannels()
  if (!ch) return <p className="py-6 text-center text-xs text-slate-400">Loading…</p>
  const p = ch.projects[0]
  if (!p) return <p className="py-6 text-center text-xs text-slate-400">Chat opens for a project once you own it or get a task in it.</p>
  return (
    <>
      <p className="mb-2 flex items-center gap-1.5 text-xs text-slate-500"><Hash size={12} />{p.name}{ch.projects.length > 1 && <Link to="/chat" className="ml-auto text-indigo-600">All chats</Link>}</p>
      <ChatBox key={p.id} channel={p.id} height="h-52" others={Math.max(1, p.members.length - 1)} members={p.members} />
    </>
  )
}

// ---- AI Help: any member can ask how to use TeamFlow (or anything else). Saved on the server, private to the person ----
const CHIPS = ['How do I add a task?', 'Task kaise move karu?', 'Chat kahan jaati hai?', 'Password kaise badlu?']

// small trash icon beside a message: always visible on touch screens, on hover on desktop
const DelBtn = ({ onClick }) => <button onClick={onClick} title="Delete message" aria-label="Delete message" className="shrink-0 self-center text-slate-300 transition hover:text-red-500 focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"><Trash2 size={13} /></button>

export function HelpChat({ height = 'h-96' }) {
  const me = useMe(); const status = useApi('/ai/status')
  const [msgs, setMsgs] = useState([]); const [loaded, setLoaded] = useState(false); const [busy, setBusy] = useState(false); const [q, setQ] = useState('')
  const end = useRef(null); const n = useRef(Date.now())
  useEffect(() => {
    let live = true
    api.get('/ai/help').then(({ data }) => live && setMsgs(data.messages)).catch(() => {}).finally(() => live && setLoaded(true))
    return () => { live = false }
  }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs.length, busy, loaded])

  const ask = async (text) => {
    const v = text.trim(); if (!v || busy || !loaded) return
    const uid = `u${++n.current}`
    setMsgs((m) => [...m, { id: uid, role: 'user', text: v }]); setQ(''); setBusy(true)
    try {
      const { data } = await api.post('/ai/help', { question: v })
      // swap in the saved ids so these new messages can be deleted from the server too
      setMsgs((m) => [...m.map((x) => (x.id === uid && data.userId ? { ...x, id: data.userId } : x)), { id: data.id || `a${++n.current}`, role: 'ai', text: data.text, mode: data.mode }])
    } catch (e) {
      setMsgs((m) => [...m, { id: `e${++n.current}`, role: 'ai', error: true, text: e.response?.data?.message || 'Could not reach the assistant. Please try again.' }])
    } finally { setBusy(false) }
  }
  const del = async (m) => {
    if (/^[a-f\d]{24}$/i.test(String(m.id))) { try { await api.delete(`/ai/help/${m.id}`) } catch { return } } // saved on the server: delete there first
    setMsgs((x) => x.filter((y) => y.id !== m.id))
  }
  const clear = async () => {
    if (!(await confirmAsk('Your whole conversation with the assistant will be deleted.', { title: 'Delete conversation?', confirmLabel: 'Delete' }))) return
    try { await api.delete('/ai/help'); setMsgs([]) } catch { /* keep it visible if the server could not delete it */ }
  }

  return (
    <div className="flex flex-col min-h-0">
      <div className={`${height} overflow-y-auto flex flex-col gap-3 pr-1`} aria-live="polite">
        {!loaded && <p className="text-xs text-slate-400 m-auto">Loading your conversation…</p>}
        {loaded && msgs.length === 0 && !busy && (
          <div className="m-auto max-w-sm text-center py-4">
            <span className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white"><Sparkles size={18} /></span>
            <p className="text-sm font-medium text-slate-700">Hi {me.name.split(' ')[0]}, how can I help?</p>
            <p className="mt-1 text-xs text-slate-400">Ask me anything: how to use TeamFlow, or any other question. English ya Hinglish, dono chalega.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {CHIPS.map((c) => <button key={c} onClick={() => ask(c)} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:border-amber-300 hover:bg-amber-50">{c}</button>)}
            </div>
          </div>)}
        {msgs.map((m) => m.role === 'user' ? (
          <div key={m.id} className="anim-rise group flex max-w-[85%] items-center gap-1.5 self-end">
            <DelBtn onClick={() => del(m)} />
            <div className="rounded-2xl rounded-br-md bg-indigo-600 px-3.5 py-2 text-sm text-white whitespace-pre-wrap">{m.text}</div>
          </div>
        ) : (
          <div key={m.id} className="anim-rise group flex max-w-[92%] gap-2 self-start">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-600"><Sparkles size={12} /></span>
            <div className={`min-w-0 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm leading-snug ${m.error ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-700'}`}>
              {m.error ? <p>{m.text}</p> : <Rich text={m.text} />}
              {!m.error && <p className="mt-1.5 text-[10px] text-slate-300">{m.mode === 'ai' ? 'Written by AI' : 'Built-in help'}</p>}
            </div>
            <DelBtn onClick={() => del(m)} />
          </div>))}
        {busy && <div className="self-start rounded-2xl rounded-tl-md bg-slate-50 px-3 py-1.5"><div className="typing flex items-center gap-1 py-1.5" role="status" aria-label="Assistant is typing"><i /><i /><i /></div></div>}
        <div ref={end} />
      </div>
      {status && !status.enabled && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">AI is switched off, so I can only answer TeamFlow how-to questions. Ask your admin to turn AI on to get answers to anything.</p>}
      <div className="flex gap-2 mt-2">
        {msgs.length > 0 && <button onClick={clear} title="Delete conversation" aria-label="Delete conversation" className="grid w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-400 hover:text-red-500"><Trash2 size={15} /></button>}
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask(q)} maxLength={500} disabled={busy || !loaded} placeholder="Ask me anything..." aria-label="Ask TeamFlow Help" className={inputCls} />
        <button onClick={() => ask(q)} disabled={busy || !loaded || !q.trim()} aria-label="Send" className="bg-indigo-600 text-white rounded-lg px-3 disabled:opacity-40"><Send size={15} /></button>
      </div>
    </div>
  )
}

export default function Chat() {
  const dispatch = useDispatch(); const [sp] = useSearchParams()
  const me = useMe(); const ch = useChannels()
  const notifs = useSelector((s) => s.notifications.items)
  const online = useSelector((s) => s.online)
  const [mutedOv, setMutedOv] = useState({})
  const [sel, setSel] = useState(sp.get('with') || sp.get('room') || '')
  useEffect(() => { const w = sp.get('with') || sp.get('room'); if (w) setSel(w) }, [sp]) // a notification click opens that DM or project chat
  const cur = sel || ch?.projects[0]?.id || 'ai' // open the first project team by default
  const project = ch?.projects.find((p) => p.id === cur)
  const partner = ch?.people.find((m) => m.id === cur)
  const channel = project ? project.id : partner ? [me.id, partner.id].sort().join('_') : null
  const unreadFrom = (id) => notifs.filter((n) => !n.read && n.link === `/chat?with=${id}`)
  const unreadRoom = (id) => notifs.filter((n) => !n.read && n.link === `/chat?room=${id}`)
  // reading a conversation clears its "new message" notification (also when a new one arrives while it is open)
  useEffect(() => { if (partner) unreadFrom(partner.id).forEach((n) => dispatch(markRead(n.id))); if (project) unreadRoom(project.id).forEach((n) => dispatch(markRead(n.id))) }) // eslint-disable-line react-hooks/exhaustive-deps
  // two people can share a name: show the email only then, so they can be told apart
  const dupe = (m) => (ch?.people || []).filter((x) => x.name.toLowerCase() === m.name.toLowerCase()).length > 1
  const muted = mutedOv[channel] ?? project?.muted ?? partner?.muted ?? false
  const toggleMute = () => api.post('/chat/mute', { channel, muted: !muted }).then(() => setMutedOv((o) => ({ ...o, [channel]: !muted }))).catch(() => {})
  const tab = (on) => `text-left text-sm rounded-lg px-3 py-2 whitespace-nowrap ${on ? 'bg-indigo-50 text-indigo-700' : ''}`
  const head = 'px-3 pt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400 whitespace-nowrap'
  return (
    <>
      <h1 className="text-2xl font-bold mb-4">Chat</h1>
      <div className="grid md:grid-cols-[220px_1fr] gap-4">
        <div className={`${card} flex md:flex-col gap-1 overflow-x-auto`}>
          <button onClick={() => setSel('ai')} className={`flex items-center gap-2 ${tab(cur === 'ai')}`}><Sparkles size={14} className="text-amber-500" />AI Help</button>
          {ch?.projects.length > 0 && <p className={`${head} hidden md:block`}>Project teams</p>}
          {ch?.projects.map((p) => (
            <button key={p.id} onClick={() => setSel(p.id)} className={`flex items-center gap-2 ${tab(cur === p.id)}`}><Hash size={14} className="shrink-0 text-slate-400" /><span className={`truncate ${unreadRoom(p.id).length && cur !== p.id ? 'font-semibold' : ''}`}>{p.name}</span>
              {unreadRoom(p.id).length > 0 && cur !== p.id && <span className="ml-auto rounded-full bg-red-500 px-1.5 text-[10px] text-white" aria-label="New messages">New</span>}</button>))}
          {ch?.people.length > 0 && <p className={`${head} hidden md:block`}>Direct messages</p>}
          {ch?.people.map((m) => {
            const u = unreadFrom(m.id).length
            return (
              <button key={m.id} onClick={() => setSel(m.id)} className={`flex items-center gap-2 ${tab(cur === m.id)}`}>
                <span className="relative shrink-0"><Avatar name={m.name} size={22} />{online[m.id] && <i title="Online" className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />}</span>
                <span className="min-w-0 flex-1"><span className={`block truncate ${u && cur !== m.id ? 'font-semibold' : ''}`}>{m.name}</span><span className="block truncate text-[10px] text-slate-400">{dupe(m) ? m.email : m.title}</span></span>
                {u > 0 && cur !== m.id && <span className="ml-auto rounded-full bg-red-500 px-1.5 text-[10px] text-white" aria-label="New message">New</span>}
              </button>)
          })}
          {ch && ch.projects.length === 0 && <p className="text-xs text-slate-400 px-3 py-2">No project teams yet. Create a project or get a task in one to chat with its team.</p>}
        </div>
        <div key={cur} className={`${card} pane-in`}>
          {cur === 'ai' ? (
            <>
              <p className="font-semibold">AI Help</p>
              <p className="text-xs text-slate-400 mb-3">Ask anything, from TeamFlow problems to general questions. Saved to your account, so you see it on any device. Other members and admins cannot read it here.</p>
              <HelpChat />
            </>
          ) : channel ? (
            <>
              <button onClick={toggleMute} title={muted ? 'Unmute notifications' : 'Mute notifications'} aria-label={muted ? 'Unmute notifications' : 'Mute notifications'} className="float-right grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50">{muted ? <BellOff size={15} /> : <Bell size={15} />}</button>
              <p className="flex items-center gap-1.5 font-semibold">{project ? <><Hash size={15} className="text-slate-400" />{project.name}</> : <>{partner.name}<span className={`flex items-center gap-1 text-xs font-normal ${online[partner.id] ? 'text-emerald-600' : 'text-slate-400'}`}><i className={`h-2 w-2 rounded-full ${online[partner.id] ? 'bg-emerald-500' : 'bg-slate-300'}`} />{online[partner.id] ? 'Online' : 'Offline'}</span></>}</p>
              <p className="text-xs text-slate-400 mb-3">{project
                ? `Project team chat · ${project.members.filter((m) => m.id === me.id || online[m.id]).length} of ${project.members.length} online. Only the people in this project can read it (${project.members.map((m) => (m.id === me.id ? 'you' : m.name)).join(', ')}). Workspace admins can also view chats.`
                : `Private chat with ${partner.name}. Workspace admins can also view chats.`}</p>
              <ChatBox key={channel} channel={channel} others={project ? Math.max(1, project.members.length - 1) : 1} members={project?.members || []} />
            </>
          ) : <p className="py-10 text-center text-sm text-slate-400">{ch ? 'This chat is not available to you.' : 'Loading…'}</p>}
        </div>
      </div>
    </>
  )
}
