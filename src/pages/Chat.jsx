import { useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Send } from 'lucide-react'
import { useMe, loadMessages, sendMessage } from '../store'
import { Avatar, clock, inputCls, card } from '../ui'

const EMPTY = []

export function ChatBox({ channel, height = 'h-96' }) {
  const dispatch = useDispatch(); const me = useMe()
  const msgs = useSelector((s) => s.chat[channel]) || EMPTY
  const [text, setText] = useState(''); const end = useRef(null)
  useEffect(() => { dispatch(loadMessages(channel)) }, [channel, dispatch])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs.length])
  const send = () => { const v = text.trim(); if (!v) return; dispatch(sendMessage({ channel, text: v })); setText('') }
  return (
    <div className="flex flex-col min-h-0">
      <div className={`${height} overflow-y-auto flex flex-col gap-2 pr-1`}>
        {msgs.length === 0 && <p className="text-xs text-slate-400 m-auto">No messages yet. Say hello!</p>}
        {msgs.map((m) => {
          const mine = m.sender.id === me.id
          return (
            <div key={m.id} className={`max-w-[85%] text-sm rounded-lg px-3 py-1.5 ${mine ? 'self-end bg-indigo-600 text-white' : 'self-start bg-slate-100'}`}>
              {!mine && <p className="text-xs font-semibold">{m.sender.name}</p>}<p>{m.text}</p>
              <p className={`text-[10px] text-right ${mine ? 'text-indigo-200' : 'text-slate-400'}`}>{clock(m.createdAt)}</p>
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

export default function Chat() {
  const me = useMe(); const team = useSelector((s) => s.team).filter((m) => m.id !== me.id)
  const [sel, setSel] = useState('general')
  const partner = team.find((m) => m.id === sel)
  const channel = partner ? [me.id, partner.id].sort().join('_') : 'general'
  return (
    <>
      <h1 className="text-2xl font-bold mb-4">Chat</h1>
      <div className="grid md:grid-cols-[220px_1fr] gap-4">
        <div className={`${card} flex md:flex-col gap-1 overflow-x-auto`}>
          <button onClick={() => setSel('general')} className={`text-left text-sm rounded-lg px-3 py-2 whitespace-nowrap ${sel === 'general' ? 'bg-indigo-50 text-indigo-700' : ''}`}># General</button>
          {team.map((m) => (
            <button key={m.id} onClick={() => setSel(m.id)} className={`flex items-center gap-2 text-sm rounded-lg px-3 py-2 whitespace-nowrap ${sel === m.id ? 'bg-indigo-50 text-indigo-700' : ''}`}><Avatar name={m.name} size={22} />{m.name}</button>))}
          {team.length === 0 && <p className="text-xs text-slate-400 px-3 py-2">No teammates yet. Ask them to register.</p>}
        </div>
        <div className={card}>
          <p className="font-semibold mb-3">{partner ? partner.name : '# General'}</p>
          <ChatBox key={channel} channel={channel} />
        </div>
      </div>
    </>
  )
}
