import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Ban, ChevronDown, Hash, Send, Sparkles, Trash2 } from 'lucide-react'
import { useMe, loadMessages, sendMessage, deleteMessage, markRead } from '../store'
import { api } from '../api'
import { Avatar, clock, inputCls, card } from '../ui'
import { Rich } from './AiPanel'
import { useApi } from './Performance'

const EMPTY = []

export function ChatBox({ channel, height = 'h-96' }) {
  const dispatch = useDispatch(); const me = useMe()
  const msgs = useSelector((s) => s.chat[channel]) || EMPTY
  const [text, setText] = useState(''); const [menu, setMenu] = useState(null); const end = useRef(null)
  useEffect(() => { dispatch(loadMessages(channel)) }, [channel, dispatch])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs.length])
  const send = () => { const v = text.trim(); if (!v) return; dispatch(sendMessage({ channel, text: v })); setText('') }
  const del = (m, scope) => {
    setMenu(null)
    if (scope === 'all' && !window.confirm('Delete this message for everyone in this chat?')) return
    dispatch(deleteMessage({ id: m.id, channel, scope }))
  }
  return (
    <div className="flex flex-col min-h-0">
      <div className={`${height} overflow-y-auto flex flex-col gap-2 pr-1`}>
        {msgs.length === 0 && <p className="text-xs text-slate-400 m-auto">No messages yet. Say hello!</p>}
        {msgs.map((m) => {
          const mine = m.sender.id === me.id
          return (
            <div key={m.id} className={`group relative max-w-[85%] text-sm rounded-lg px-3 py-1.5 ${m.deleted ? `border border-dashed border-slate-300 text-slate-400 ${mine ? 'self-end' : 'self-start'}` : mine ? 'self-end bg-indigo-600 text-white' : 'self-start bg-slate-100'}`}>
              {!mine && <p className="text-xs font-semibold">{m.sender.name}</p>}
              {m.deleted
                ? <p className="flex items-center gap-1 text-xs italic"><Ban size={12} />This message was deleted</p>
                : <p className="whitespace-pre-wrap break-words">{m.text}</p>}
              <p className={`text-[10px] text-right ${m.deleted ? 'text-slate-300' : mine ? 'text-indigo-200' : 'text-slate-400'}`}>{clock(m.createdAt)}</p>
              <button onClick={() => setMenu(menu === m.id ? null : m.id)} aria-label="Message options" title="Delete"
                className={`absolute -top-2 ${mine ? '-left-2' : '-right-2'} grid h-5 w-5 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 ${menu === m.id ? 'md:opacity-100' : ''}`}><ChevronDown size={12} /></button>
              {menu === m.id && (
                <>
                  <button aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setMenu(null)} />
                  <div className={`absolute top-full z-20 mt-1 w-44 rounded-lg border border-slate-200 bg-white py-1 text-xs text-slate-700 shadow-lg ${mine ? 'right-0' : 'left-0'}`}>
                    <button onClick={() => del(m, 'me')} className="block w-full px-3 py-2 text-left hover:bg-slate-50">Delete for me</button>
                    {mine && !m.deleted && <button onClick={() => del(m, 'all')} className="block w-full px-3 py-2 text-left text-red-600 hover:bg-red-50">Delete for everyone</button>}
                  </div>
                </>)}
            </div>)
        })}
        <div ref={end} />
      </div>
      <div className="flex gap-2 mt-2">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Type a message..." className={inputCls} />
        <button onClick={send} className="bg-indigo-600 text-white rounded-lg px-3"><Send size={15} /></button>
      </div>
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
      <ChatBox key={p.id} channel={p.id} height="h-52" />
    </>
  )
}

// ---- AI Help: any member can ask how to use TeamFlow (or anything else). Saved on the server, private to the person ----
const CHIPS = ['How do I add a task?', 'Task kaise move karu?', 'Chat kahan jaati hai?', 'Password kaise badlu?']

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
    setMsgs((m) => [...m, { id: `u${++n.current}`, role: 'user', text: v }]); setQ(''); setBusy(true)
    try {
      const { data } = await api.post('/ai/help', { question: v })
      setMsgs((m) => [...m, { id: `a${++n.current}`, role: 'ai', text: data.text, mode: data.mode }])
    } catch (e) {
      setMsgs((m) => [...m, { id: `e${++n.current}`, role: 'ai', error: true, text: e.response?.data?.message || 'Could not reach the assistant. Please try again.' }])
    } finally { setBusy(false) }
  }
  const clear = async () => {
    if (!window.confirm('Delete this whole conversation?')) return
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
          <div key={m.id} className="anim-rise self-end max-w-[85%] rounded-2xl rounded-br-md bg-indigo-600 px-3.5 py-2 text-sm text-white whitespace-pre-wrap">{m.text}</div>
        ) : (
          <div key={m.id} className="anim-rise flex max-w-[92%] gap-2 self-start">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-600"><Sparkles size={12} /></span>
            <div className={`min-w-0 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm leading-snug ${m.error ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-700'}`}>
              {m.error ? <p>{m.text}</p> : <Rich text={m.text} />}
              {!m.error && <p className="mt-1.5 text-[10px] text-slate-300">{m.mode === 'ai' ? 'Written by AI' : 'Built-in help'}</p>}
            </div>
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
  const [sel, setSel] = useState(sp.get('with') || '')
  useEffect(() => { const w = sp.get('with'); if (w) setSel(w) }, [sp]) // a notification click opens that person's DM
  const cur = sel || ch?.projects[0]?.id || 'ai' // open the first project team by default
  const project = ch?.projects.find((p) => p.id === cur)
  const partner = ch?.people.find((m) => m.id === cur)
  const channel = project ? project.id : partner ? [me.id, partner.id].sort().join('_') : null
  const unreadFrom = (id) => notifs.filter((n) => !n.read && n.link === `/chat?with=${id}`)
  // reading a conversation clears its "new message" notification (also when a new one arrives while it is open)
  useEffect(() => { if (partner) unreadFrom(partner.id).forEach((n) => dispatch(markRead(n.id))) }) // eslint-disable-line react-hooks/exhaustive-deps
  // two people can share a name: show the email only then, so they can be told apart
  const dupe = (m) => (ch?.people || []).filter((x) => x.name.toLowerCase() === m.name.toLowerCase()).length > 1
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
            <button key={p.id} onClick={() => setSel(p.id)} className={`flex items-center gap-2 ${tab(cur === p.id)}`}><Hash size={14} className="shrink-0 text-slate-400" /><span className="truncate">{p.name}</span></button>))}
          {ch?.people.length > 0 && <p className={`${head} hidden md:block`}>Direct messages</p>}
          {ch?.people.map((m) => {
            const u = unreadFrom(m.id).length
            return (
              <button key={m.id} onClick={() => setSel(m.id)} className={`flex items-center gap-2 ${tab(cur === m.id)}`}>
                <Avatar name={m.name} size={22} />
                <span className="min-w-0 flex-1"><span className={`block truncate ${u && cur !== m.id ? 'font-semibold' : ''}`}>{m.name}</span><span className="block truncate text-[10px] text-slate-400">{dupe(m) ? m.email : m.title}</span></span>
                {u > 0 && cur !== m.id && <span className="ml-auto rounded-full bg-red-500 px-1.5 text-[10px] text-white" aria-label="New message">New</span>}
              </button>)
          })}
          {ch && ch.projects.length === 0 && <p className="text-xs text-slate-400 px-3 py-2">No project teams yet. Create a project or get a task in one to chat with its team.</p>}
        </div>
        <div className={card}>
          {cur === 'ai' ? (
            <>
              <p className="font-semibold">AI Help</p>
              <p className="text-xs text-slate-400 mb-3">Ask anything, from TeamFlow problems to general questions. Saved to your account, so you see it on any device. Other members and admins cannot read it here.</p>
              <HelpChat />
            </>
          ) : channel ? (
            <>
              <p className="flex items-center gap-1.5 font-semibold">{project ? <><Hash size={15} className="text-slate-400" />{project.name}</> : partner.name}</p>
              <p className="text-xs text-slate-400 mb-3">{project
                ? `Project team chat: only the ${project.members.length} people in this project can read it (${project.members.map((m) => (m.id === me.id ? 'you' : m.name)).join(', ')}). Admins cannot see it.`
                : `Private: only you and ${partner.name} can read this.`}</p>
              <ChatBox key={channel} channel={channel} />
            </>
          ) : <p className="py-10 text-center text-sm text-slate-400">{ch ? 'This chat is not available to you.' : 'Loading…'}</p>}
        </div>
      </div>
    </>
  )
}
