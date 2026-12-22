import { useEffect, useRef, useState } from 'react'
import { Sparkles, Send, Copy, Check, Loader2, KeyRound, FileText, Trash2 } from 'lucide-react'
import { api } from '../api'
import { ask as confirmAsk } from '../ui'
import { useApi } from './Performance'

const CHIPS = ['Who needs help right now?', 'Who is the most reliable?', 'What should I focus on this week?']

// model replies are plain text with "- " bullets; render them without trusting any markup
export function Rich({ text }) {
  const out = []
  let list = []
  const flush = () => {
    if (list.length) {
      out.push(
        <ul key={`u${out.length}`} className="flex flex-col gap-1">
          {list.map((l, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
      )
      list = []
    }
  }
  text
    .replace(/\*\*/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((l) => {
      const m = l.match(/^[-*•]\s+(.*)/)
      if (m) list.push(m[1])
      else {
        flush()
        out.push(<p key={`p${out.length}`}>{l}</p>)
      }
    })
  flush()
  return <div className="flex flex-col gap-1.5">{out}</div>
}

const DelBtn = ({ onClick }) => (
  <button
    onClick={onClick}
    title="Delete message"
    aria-label="Delete message"
    className="shrink-0 self-center text-slate-300 transition hover:text-red-500 focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
  >
    <Trash2 size={13} />
  </button>
)

const Typing = () => (
  <div className="typing flex items-center gap-1 px-1 py-1.5" role="status" aria-label="AI is thinking">
    <i />
    <i />
    <i />
  </div>
)

function CopyBtn({ text }) {
  const [ok, setOk] = useState(false)
  const copy = () => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setOk(true)
        setTimeout(() => setOk(false), 1500)
      })
      .catch(() => {})
  }
  return (
    <button onClick={copy} className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-400 transition hover:text-slate-600">
      {ok ? (
        <>
          <Check size={12} className="text-emerald-500" /> Copied
        </>
      ) : (
        <>
          <Copy size={12} /> Copy
        </>
      )}
    </button>
  )
}

export default function AiAssistant() {
  const status = useApi('/ai/status')
  const live = status?.enabled
  const [msgs, setMsgs] = useState([])
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const [lang, setLang] = useState('en')
  const box = useRef(null)
  const n = useRef(0)
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' })
  }, [msgs, busy])

  const send = async (label, call) => {
    if (busy) return
    setMsgs((m) => [...m, { id: ++n.current, role: 'user', text: label }])
    setBusy(true)
    try {
      const { data } = await call()
      setMsgs((m) => [...m, { id: ++n.current, role: 'ai', text: data.text, mode: data.mode }])
    } catch (e) {
      setMsgs((m) => [...m, { id: ++n.current, role: 'ai', error: true, text: e.response?.data?.message || 'Something went wrong. Please try again.' }])
    } finally {
      setBusy(false)
    }
  }
  const del = (id) => setMsgs((m) => m.filter((x) => x.id !== id))
  const clear = async () => {
    if (!busy && (await confirmAsk('The whole conversation will be deleted.', { title: 'Delete conversation?', confirmLabel: 'Delete' }))) setMsgs([])
  }
  const report = () => send(lang === 'en' ? 'Generate the team report' : 'Team report banao', () => api.post('/ai/team-report', { lang }))
  const ask = (text) => {
    const v = text.trim()
    if (v.length < 3 || busy || !live) return
    setQ('')
    send(v, () => api.post('/ai/ask', { question: v }))
  }

  return (
    <section className="flex min-h-[26rem] flex-col rounded-2xl border border-slate-100 bg-white shadow-sm">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4 pb-3 md:px-5">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/30">
            <Sparkles size={18} />
          </span>
          <div>
            <h2 className="text-sm font-semibold leading-tight">AI assistant</h2>
            <p className="flex items-center gap-1.5 text-xs text-slate-400">
              <i className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-emerald-500' : 'bg-amber-400'}`} />
              {status ? (live ? 'Connected' : 'Built-in analysis mode') : 'Checking…'}
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs" role="group" aria-label="Report language">
          {[
            ['en', 'English'],
            ['hinglish', 'Hinglish'],
          ].map(([k, l]) => (
            <button
              key={k}
              onClick={() => setLang(k)}
              disabled={k === 'hinglish' && !!status && !live}
              title={k === 'hinglish' && status && !live ? 'Hinglish reports need the AI key' : undefined}
              aria-pressed={lang === k}
              className={`rounded-md px-2.5 py-1 font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${lang === k ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div ref={box} className="flex max-h-[22rem] min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 md:px-5" aria-live="polite">
        {msgs.length === 0 && !busy && (
          <div className="m-auto max-w-xs py-4 text-center">
            <p className="text-sm font-medium text-slate-700">Get a plain-language read on your team</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">The report covers who is ahead, what is at risk and what to do this week.</p>
            <button
              onClick={report}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
            >
              <FileText size={15} /> Generate team report
            </button>
            {!live && status && (
              <p className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-left text-xs leading-relaxed text-amber-800">
                <KeyRound size={14} className="mt-0.5 shrink-0" />
                <span>
                  Questions need an AI key. Add <code className="rounded bg-amber-100 px-1">GEMINI_API_KEY</code> to{' '}
                  <code className="rounded bg-amber-100 px-1">backend/.env</code> and restart the backend. Reports work without it.
                </span>
              </p>
            )}
          </div>
        )}
        {msgs.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="anim-rise group ml-auto flex max-w-[85%] items-center gap-1.5">
              <DelBtn onClick={() => del(m.id)} />
              <div className="rounded-2xl rounded-br-md bg-slate-900 px-3.5 py-2 text-sm text-white">{m.text}</div>
            </div>
          ) : (
            <div key={m.id} className="anim-rise group flex max-w-[92%] gap-2">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-600">
                <Sparkles size={12} />
              </span>
              <div
                className={`min-w-0 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm leading-snug ${m.error ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-700'}`}
              >
                {m.error ? <p>{m.text}</p> : <Rich text={m.text} />}
                {!m.error && (
                  <div className="flex items-center gap-3">
                    <CopyBtn text={m.text} />
                    <span className="mt-2 text-[11px] text-slate-300">{m.mode === 'ai' ? 'Written by AI' : 'Built-in analysis'}</span>
                  </div>
                )}
              </div>
              <DelBtn onClick={() => del(m.id)} />
            </div>
          )
        )}
        {busy && (
          <div className="flex gap-2">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-600">
              <Loader2 size={12} className="animate-spin" />
            </span>
            <div className="rounded-2xl rounded-tl-md bg-slate-50 px-3 py-1.5">
              <Typing />
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-slate-100 p-3 md:px-4">
        {live && msgs.length < 4 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {CHIPS.map((c) => (
              <button
                key={c}
                onClick={() => ask(c)}
                disabled={busy}
                className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 disabled:opacity-50"
              >
                {c}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          {msgs.length > 0 && (
            <button
              onClick={clear}
              disabled={busy}
              title="Delete conversation"
              aria-label="Delete conversation"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-400 transition hover:text-red-500 disabled:opacity-50"
            >
              <Trash2 size={16} />
            </button>
          )}
          {msgs.length > 0 && (
            <button
              onClick={report}
              disabled={busy}
              title="Generate team report"
              aria-label="Generate team report"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <FileText size={16} />
            </button>
          )}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask(q)}
            maxLength={300}
            disabled={!live || busy}
            placeholder={live ? 'Ask about your team…' : 'Add an AI key to ask questions'}
            aria-label="Ask the AI assistant"
            className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-amber-400 disabled:bg-slate-50 disabled:text-slate-400"
          />
          <button
            onClick={() => ask(q)}
            disabled={!live || busy || q.trim().length < 3}
            aria-label="Send question"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-500 text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}
