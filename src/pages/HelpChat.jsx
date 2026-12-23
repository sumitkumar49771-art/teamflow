import { useEffect, useRef, useState } from 'react'
import { Send, Sparkles, Trash2 } from 'lucide-react'
import { useMe } from '../store'
import { api } from '../api'
import { ask as confirmAsk, inputCls } from '../ui'
import { Rich } from './AiPanel'
import { useApi } from './Performance'

const gradBtn = 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30 hover:brightness-110 active:brightness-95'
const CHIPS = ['How do I add a task?', 'Task kaise move karu?', 'Chat kahan jaati hai?', 'Password kaise badlu?']

// small trash icon beside a message: always visible on touch screens, on hover on desktop
const DelBtn = ({ onClick, app }) => (
  <button
    onClick={onClick}
    title="Delete message"
    aria-label="Delete message"
    className={`shrink-0 self-center transition hover:text-red-500 focus:opacity-100 md:opacity-0 md:group-hover:opacity-100 ${app ? 'text-pj-dim' : 'text-slate-300'}`}
  >
    <Trash2 size={13} />
  </button>
)

export function HelpChat({ height = 'h-96', variant = 'plain' }) {
  const A = variant === 'app'
  const me = useMe()
  const status = useApi('/ai/status')
  const [msgs, setMsgs] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const end = useRef(null)
  const n = useRef(Date.now())
  useEffect(() => {
    let live = true
    api
      .get('/ai/help')
      .then(({ data }) => live && setMsgs(data.messages))
      .catch(() => {})
      .finally(() => live && setLoaded(true))
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [msgs.length, busy, loaded])

  const ask = async (text) => {
    const v = text.trim()
    if (!v || busy || !loaded) return
    const uid = `u${++n.current}`
    setMsgs((m) => [...m, { id: uid, role: 'user', text: v }])
    setQ('')
    setBusy(true)
    try {
      const { data } = await api.post('/ai/help', { question: v })
      // swap in the saved ids so these new messages can be deleted from the server too
      setMsgs((m) => [
        ...m.map((x) => (x.id === uid && data.userId ? { ...x, id: data.userId } : x)),
        { id: data.id || `a${++n.current}`, role: 'ai', text: data.text, mode: data.mode },
      ])
    } catch (e) {
      setMsgs((m) => [
        ...m,
        { id: `e${++n.current}`, role: 'ai', error: true, text: e.response?.data?.message || 'Could not reach the assistant. Please try again.' },
      ])
    } finally {
      setBusy(false)
    }
  }
  const del = async (m) => {
    if (/^[a-f\d]{24}$/i.test(String(m.id))) {
      try {
        await api.delete(`/ai/help/${m.id}`)
      } catch {
        return
      }
    } // saved on the server: delete there first
    setMsgs((x) => x.filter((y) => y.id !== m.id))
  }
  const clear = async () => {
    if (!(await confirmAsk('Your whole conversation with the assistant will be deleted.', { title: 'Delete conversation?', confirmLabel: 'Delete' }))) return
    try {
      await api.delete('/ai/help')
      setMsgs([])
    } catch {
      /* keep it visible if the server could not delete it */
    }
  }

  return (
    <div className={`flex min-h-0 flex-col ${A ? 'flex-1' : ''}`}>
      <div className={`${A ? 'min-h-0 flex-1 px-3 py-3 sm:px-5' : `${height} pr-1`} flex flex-col gap-3 overflow-y-auto`} aria-live="polite">
        {!loaded && <p className={`m-auto text-xs ${A ? 'text-pj-dim' : 'text-slate-400'}`}>Loading your conversation…</p>}
        {loaded && msgs.length === 0 && !busy && (
          <div className="m-auto max-w-sm py-4 text-center">
            <span className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white">
              <Sparkles size={18} />
            </span>
            <p className={`text-sm font-medium ${A ? 'text-pj-fg' : 'text-slate-700'}`}>Hi {me.name.split(' ')[0]}, how can I help?</p>
            <p className={`mt-1 text-xs ${A ? 'text-pj-dim' : 'text-slate-400'}`}>
              Ask me anything: how to use TeamFlow, or any other question. English ya Hinglish, dono chalega.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {CHIPS.map((c) => (
                <button
                  key={c}
                  onClick={() => ask(c)}
                  className={`rounded-full border px-2.5 py-1 text-xs ${A ? 'border-pj-line text-pj-fg2 hover:bg-pj-soft2' : 'border-slate-200 text-slate-600 hover:border-amber-300 hover:bg-amber-50'}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="anim-rise group flex max-w-[85%] items-center gap-1.5 self-end">
              <DelBtn app={A} onClick={() => del(m)} />
              <div
                className={`whitespace-pre-wrap px-3.5 py-2 text-sm text-white ${A ? 'rounded-2xl rounded-br-md bg-gradient-to-br from-indigo-600 to-violet-600 shadow-sm shadow-indigo-500/20' : 'rounded-2xl rounded-br-md bg-indigo-600'}`}
              >
                {m.text}
              </div>
            </div>
          ) : (
            <div key={m.id} className="anim-rise group flex max-w-[92%] gap-2 self-start">
              <span
                className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${A ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white' : 'bg-amber-100 text-amber-600'}`}
              >
                <Sparkles size={12} />
              </span>
              <div
                className={`min-w-0 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm leading-snug ${m.error ? (A ? 'bg-red-500/10 text-red-600 dark:text-red-300' : 'bg-red-50 text-red-700') : A ? 'border border-pj-line bg-pj-card text-pj-fg' : 'bg-slate-50 text-slate-700'}`}
              >
                {m.error ? <p>{m.text}</p> : <Rich text={m.text} />}
                {!m.error && (
                  <p className={`mt-1.5 text-[10px] ${A ? 'text-pj-dim' : 'text-slate-300'}`}>{m.mode === 'ai' ? 'Written by AI' : 'Built-in help'}</p>
                )}
              </div>
              <DelBtn app={A} onClick={() => del(m)} />
            </div>
          )
        )}
        {busy && (
          <div className={`self-start rounded-2xl rounded-tl-md px-3 py-1.5 ${A ? 'border border-pj-line bg-pj-card' : 'bg-slate-50'}`}>
            <div className="typing flex items-center gap-1 py-1.5" role="status" aria-label="Assistant is typing">
              <i />
              <i />
              <i />
            </div>
          </div>
        )}
        <div ref={end} />
      </div>
      <div className={A ? 'border-t border-pj-hair px-3 pb-3 pt-2 sm:px-5' : ''}>
        {status && !status.enabled && (
          <p className={`mt-2 rounded-lg px-3 py-2 text-xs ${A ? 'bg-amber-500/15 text-amber-700 dark:text-amber-200' : 'bg-amber-50 text-amber-800'}`}>
            AI is switched off, so I can only answer TeamFlow how-to questions. Ask your admin to turn AI on to get answers to anything.
          </p>
        )}
        <div className="mt-2 flex items-center gap-2">
          {msgs.length > 0 && (
            <button
              onClick={clear}
              title="Delete conversation"
              aria-label="Delete conversation"
              className={`grid shrink-0 place-items-center rounded-lg border hover:text-red-500 ${A ? 'h-10 w-10 border-pj-line text-pj-dim' : 'w-9 self-stretch border-slate-200 text-slate-400'}`}
            >
              <Trash2 size={15} />
            </button>
          )}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask(q)}
            maxLength={500}
            disabled={busy || !loaded}
            placeholder="Ask me anything..."
            aria-label="Ask TeamFlow Help"
            className={
              A
                ? 'w-full rounded-full border border-pj-line bg-pj-field px-4 py-2.5 text-sm text-pj-fg outline-none placeholder:text-pj-dim focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/15 disabled:opacity-60'
                : inputCls
            }
          />
          <button
            onClick={() => ask(q)}
            disabled={busy || !loaded || !q.trim()}
            aria-label="Send"
            className={
              A
                ? `grid h-10 w-10 shrink-0 place-items-center rounded-full disabled:opacity-40 ${gradBtn}`
                : 'bg-indigo-600 text-white rounded-lg px-3 py-2 disabled:opacity-40'
            }
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}

