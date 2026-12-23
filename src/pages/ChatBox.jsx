import { Fragment, useEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { AtSign, Ban, ChevronDown, Copy, Download, FileText, ListChecks, Megaphone, Mic, Paperclip, Reply, Send, Smile, Sparkles, Trash2, X } from 'lucide-react'
import { useMe, loadMessages, loadOlder, sendMessage, sendFile, deleteMessage, reactMessage } from '../store'
import { emitSocket } from '../socket'
import { api } from '../api'
import { ask as confirmAsk, clock, dayKey, inputCls, today } from '../ui'
import { EMPTY, REACTIONS, EMOJIS, kb, MAX_FILE, MAX_VOICE, dur, mp3, firstName, dayLabel, ghostBtn, chipBtn, gradBtn, Face, Linked, Ticks, TaskFromChat, arrival } from './chatShared'

// variant "plain": the small light chat used on the dashboard and in the admin area (unchanged).
// variant "app": the full Chat page, built on the theme colours so it follows the light / dark switch.
export function ChatBox({ channel, height = 'h-96', others = 1, readOnly = false, members = [], variant = 'plain', search = '', taskProjects = [], onAskAi }) {
  const A = variant === 'app'
  const dispatch = useDispatch()
  const me = useMe()
  const msgs = useSelector((s) => s.chat[channel]) || EMPTY
  const tasks = useSelector((s) => s.tasks)
  const team = useSelector((s) => s.team)
  const typers = useSelector((s) => s.typing[channel])
  const [text, setText] = useState('')
  const [menu, setMenu] = useState(null)
  const [pick, setPick] = useState(false)
  const [taskFor, setTaskFor] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [replying, setReplying] = useState(null)
  const end = useRef(null)
  const fileRef = useRef(null)
  const inputRef = useRef(null)
  const typedAt = useRef(0)
  const [rec, setRec] = useState(null)
  const recorder = useRef(null)
  const chunks = useRef([])
  const timer = useRef(null)
  const startedAt = useRef(0)
  const cancelled = useRef(false)
  useEffect(() => {
    dispatch(loadMessages(channel))
  }, [channel, dispatch])
  const [noMore, setNoMore] = useState(false)
  const [older, setOlder] = useState(false)
  useEffect(() => {
    setNoMore(false)
  }, [channel])
  const showOlder = async () => {
    setOlder(true)
    const r = await dispatch(loadOlder({ channel, before: msgs[0].createdAt }))
    if (r.meta.requestStatus === 'fulfilled' && r.payload.length < 100) setNoMore(true)
    setOlder(false)
  }
  // scroll down for a new message, but not when older ones were added at the top
  const newestId = msgs[msgs.length - 1]?.id
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [newestId])
  // opening a chat (or a new message arriving while it is open and visible) marks it seen
  const last = msgs[msgs.length - 1]
  const lastFromOther = !!last && last.sender.id !== me.id
  useEffect(() => {
    if (!lastFromOther) return undefined
    const ping = () => {
      if (document.visibilityState === 'visible')
        api
          .post('/chat/seen', { channel })
          .then(() => window.dispatchEvent(new Event('chat-read')))
          .catch(() => {})
    }
    ping()
    document.addEventListener('visibilitychange', ping)
    return () => document.removeEventListener('visibilitychange', ping)
  }, [channel, msgs.length, lastFromOther])
  // voice message: record with the microphone, then upload it like any other file
  const stopRec = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }
  const cancelRec = () => {
    cancelled.current = true
    stopRec()
  }
  const startRec = async () => {
    setNote('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setNote('Voice messages are not supported in this browser.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t))
      const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      chunks.current = []
      cancelled.current = false
      mr.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data)
      }
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        clearInterval(timer.current)
        setRec(null)
        if (cancelled.current || !chunks.current.length) return
        const type = (mr.mimeType || 'audio/webm').split(';')[0]
        const file = new File(chunks.current, `voice-message.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`, { type })
        if (file.size > MAX_FILE) {
          setNote('That recording is too long to send.')
          return
        }
        setBusy(true)
        await dispatch(sendFile({ channel, file, duration: Math.round((Date.now() - startedAt.current) / 1000) }))
        setBusy(false)
      }
      mr.start()
      recorder.current = mr
      startedAt.current = Date.now()
      setRec({ secs: 0 })
      timer.current = setInterval(() => {
        const secs = Math.round((Date.now() - startedAt.current) / 1000)
        setRec({ secs })
        if (secs >= MAX_VOICE) stopRec()
      }, 250)
    } catch {
      setNote('Microphone access was blocked. Allow the microphone in your browser to record.')
    }
  }
  useEffect(
    () => () => {
      cancelled.current = true
      clearInterval(timer.current)
      if (recorder.current?.state === 'recording') recorder.current.stop()
    },
    []
  ) // leaving the chat drops a recording
  const pickFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_FILE) {
      setNote('That file is over 5 MB. Please choose a smaller one.')
      return
    }
    setNote('')
    setBusy(true)
    const r = await dispatch(sendFile({ channel, file, text: text.trim() }))
    setBusy(false)
    if (r.meta.requestStatus === 'fulfilled') setText('')
  }
  // "is typing...": at most one hint every 2.5 seconds while the person keeps typing
  const stopTyping = () => {
    if (typedAt.current) {
      typedAt.current = 0
      emitSocket('typing', { channel, on: false })
    }
  }
  const onType = (v) => {
    setText(v)
    if (readOnly) return
    if (!v) {
      stopTyping()
      return
    }
    if (Date.now() - typedAt.current > 2500) {
      typedAt.current = Date.now()
      emitSocket('typing', { channel, on: true })
    }
  }
  const post = async (v, reply) => {
    const r = await dispatch(sendMessage({ channel, text: v, tmpId: `tmp-${Date.now()}`, me: { id: me.id, name: me.name }, replyTo: reply || undefined }))
    return r.meta.requestStatus !== 'rejected'
  }
  const send = async () => {
    const v = text.trim()
    if (!v) return
    const reply = replying
    setText('')
    setPick(false)
    setReplying(null)
    stopTyping()
    if (!(await post(v, reply))) {
      setText((now) => now || v)
      if (reply) setReplying((now) => now || reply)
    } // not sent: give the words back
  }
  const del = async (m, scope) => {
    setMenu(null)
    if (
      scope === 'all' &&
      !(await confirmAsk('This message will be removed for everyone in this chat.', { title: 'Delete message?', confirmLabel: 'Delete for everyone' }))
    )
      return
    dispatch(deleteMessage({ id: m.id, channel, scope }))
  }
  const react = (m, emoji) => {
    setMenu(null)
    dispatch(reactMessage({ id: m.id, emoji }))
  }
  const startReply = (m) => {
    setMenu(null)
    setReplying({
      id: m.id,
      name: m.sender.name,
      text: (m.text || m.attachment?.name || (m.attachment?.kind === 'audio' ? 'Voice message' : 'Photo')).slice(0, 140),
    })
    inputRef.current?.focus()
  }
  const jump = (id) => {
    const el = document.getElementById(`msg-${id}`)
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el.classList.add('ring-2', 'ring-violet-400')
    setTimeout(() => el.classList.remove('ring-2', 'ring-violet-400'), 1200)
  }

  // what the quick buttons may offer in this chat
  const isGroup = channel.startsWith('project:')
  const tProjects = taskProjects.length ? taskProjects : isGroup && members.length ? [{ id: channel.slice('project:'.length), name: '', members }] : []
  const canTag = isGroup ? members.filter((x) => x.id !== me.id) : []
  const names = isGroup ? members.map((x) => x.name) : [] // everyone is highlighted when tagged, me too
  const mention = /(^|\s)@([^\s@]*)$/.exec(text)
  const tagList = mention ? canTag.filter((x) => x.name.toLowerCase().includes(mention[2].toLowerCase())).slice(0, 6) : []
  const tag = (x) => {
    setText(text.slice(0, mention.index + mention[1].length) + `@${x.name} `)
    inputRef.current?.focus()
  }
  const startMention = () => {
    setText((t) => (t && !/\s$/.test(t) ? `${t} @` : `${t}@`))
    inputRef.current?.focus()
  }
  // a one-line progress report of this project (or of my own work in a private chat)
  const shareUpdate = async () => {
    const late = (t) => t.col !== 'Done' && !!t.due && t.due < today()
    let v
    if (isGroup) {
      const list = tasks.filter((t) => t.project === channel.slice('project:'.length))
      const done = list.filter((t) => t.col === 'Done').length
      v = list.length
        ? `📊 Project update${tProjects[0]?.name ? `: ${tProjects[0].name}` : ''}\n${done} of ${list.length} tasks done (${Math.round((100 * done) / list.length)}%) · ${list.filter((t) => t.col === 'In Progress').length} in progress · ${list.filter(late).length} overdue`
        : '📊 Project update: no tasks yet.'
    } else {
      const list = tasks.filter((t) => t.assignee === me.id)
      const done = list.filter((t) => t.col === 'Done').length
      v = `📋 My update\n${list.length - done} open · ${done} done · ${list.filter(late).length} overdue`
    }
    await post(v)
  }

  const typingNames = Object.entries(typers || {})
    .filter(([id]) => id !== me.id)
    .map(([, t]) => firstName(t.name))
  const typingLine = typingNames.length > 0 && (
    <p role="status" className={`mb-1 flex items-center gap-2 text-xs ${A ? 'text-pj-dim' : 'text-slate-400'}`}>
      <span className="typing flex items-center gap-1" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {typingNames.join(', ')} {typingNames.length > 1 ? 'are' : 'is'} typing…
    </p>
  )
  const replyBar = replying && (
    <div
      className={`mb-2 flex items-center gap-2 rounded-xl border-l-4 px-3 py-1.5 text-xs ${A ? 'border-violet-500 bg-pj-soft2 text-pj-fg2' : 'border-indigo-400 bg-slate-100 text-slate-600'}`}
    >
      <Reply size={14} className="shrink-0 opacity-70" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Replying to {replying.name}</span>
        <span className="block truncate opacity-80">{replying.text}</span>
      </span>
      <button onClick={() => setReplying(null)} aria-label="Cancel reply" className="shrink-0 opacity-70 hover:opacity-100">
        <X size={14} />
      </button>
    </div>
  )

  const shown = search ? msgs.filter((m) => !m.deleted && (m.text || '').toLowerCase().includes(search.toLowerCase())) : msgs
  const S = A
    ? {
        other: 'bg-pj-card border border-pj-line text-pj-fg',
        mine: `bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/20`,
        gone: 'border border-dashed border-pj-line text-pj-dim',
        time: 'text-pj-dim',
        timeMine: 'text-indigo-100',
        name: 'text-violet-600 dark:text-violet-300',
        file: 'border-pj-line bg-pj-soft text-pj-fg2',
        fileMine: 'border-white/30 bg-white/10',
        menuBtn: 'border-pj-line bg-pj-card text-pj-mute',
        menu: 'border-pj-line bg-pj-modal text-pj-fg2',
        rule: 'border-pj-hair',
        row: 'hover:bg-pj-soft2',
        danger: 'text-red-500 hover:bg-red-500/10',
        pop: 'border-pj-line bg-pj-modal',
        emoji: 'hover:bg-pj-soft2',
        rxOn: 'border-violet-400 bg-violet-500/20 text-pj-fg',
        rxOff: 'border-pj-line bg-pj-soft text-pj-fg2',
        rxMine: 'border-white/30 bg-white/15 text-white',
      }
    : {
        other: 'bg-slate-100',
        mine: 'bg-indigo-600 text-white',
        gone: 'border border-dashed border-slate-300 text-slate-400',
        time: 'text-slate-400',
        timeMine: 'text-indigo-200',
        name: '',
        file: 'border-slate-200 bg-white text-slate-700',
        fileMine: 'border-white/30 bg-white/10',
        menuBtn: 'border-slate-200 bg-white text-slate-500',
        menu: 'border-slate-200 bg-white text-slate-700',
        rule: 'border-slate-100',
        row: 'hover:bg-slate-50',
        danger: 'text-red-600 hover:bg-red-50',
        pop: 'border-slate-200 bg-white',
        emoji: 'hover:bg-slate-100',
        rxOn: 'border-indigo-300 bg-indigo-100 text-indigo-700',
        rxOff: 'border-slate-200 bg-white text-slate-600',
        rxMine: 'border-white/30 bg-white/15 text-white',
      }
  const emojiPop = pick && (
    <>
      <button aria-label="Close emoji list" className="fixed inset-0 z-10 cursor-default" onClick={() => setPick(false)} />
      <div className={`menu-pop menu-pop-l absolute bottom-full left-0 z-20 mb-2 grid grid-cols-8 gap-0.5 rounded-xl border p-2 shadow-lg ${S.pop}`}>
        {EMOJIS.map((e) => (
          <button key={e} onClick={() => setText((t) => t + e)} className={`rounded p-1 text-lg ${S.emoji}`}>
            {e}
          </button>
        ))}
      </div>
    </>
  )

  const bubble = (m, mine, head) => (
    <div
      id={`msg-${m.id}`}
      className={`${arrival(m, mine)} group relative text-sm transition-shadow ${A ? `max-w-[84%] rounded-2xl px-3 py-2 sm:max-w-[72%] ${m.deleted ? S.gone : mine ? `${S.mine} rounded-br-md` : `${S.other} rounded-bl-md`}` : `max-w-[85%] rounded-lg px-3 py-1.5 ${m.deleted ? `${S.gone} ${mine ? 'self-end' : 'self-start'}` : mine ? 'self-end bg-indigo-600 text-white' : 'self-start bg-slate-100'}`}`}
    >
      {!mine && (A ? head && isGroup : true) && <p className={`text-xs font-semibold ${S.name}`}>{m.sender.name}</p>}
      {!m.deleted && m.replyTo && (
        <button
          type="button"
          onClick={() => jump(m.replyTo.id)}
          className={`mb-1 block w-full rounded-md border-l-4 px-2 py-1 text-left text-xs ${mine ? 'border-white/60 bg-white/15' : A ? 'border-violet-500 bg-pj-soft2' : 'border-indigo-400 bg-white/70'}`}
        >
          <span className="block font-semibold">{m.replyTo.name}</span>
          <span className="line-clamp-2 opacity-80">{m.replyTo.text}</span>
        </button>
      )}
      {!m.deleted &&
        m.attachment &&
        (m.attachment.kind === 'audio' ? (
          <div className="mb-1 flex items-center gap-2">
            <audio controls preload="none" className="h-9 max-w-[230px]">
              <source src={m.attachment.url} />
              {mp3(m.attachment.url) && <source src={mp3(m.attachment.url)} type="audio/mpeg" />}
            </audio>
            <span className="text-[10px] opacity-70">{dur(m.attachment.duration)}</span>
          </div>
        ) : m.attachment.kind === 'image' ? (
          <a href={m.attachment.url} target="_blank" rel="noopener noreferrer">
            <img src={m.attachment.url} alt={m.attachment.name} loading="lazy" className="mb-1 max-h-56 max-w-full rounded-md object-cover" />
          </a>
        ) : (
          <a
            href={m.attachment.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`mb-1 flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs ${mine ? S.fileMine : S.file}`}
          >
            <FileText size={16} className="shrink-0" />
            <span className="min-w-0">
              <span className="block max-w-[14rem] truncate font-medium">{m.attachment.name}</span>
              <span className="opacity-70">{kb(m.attachment.size)}</span>
            </span>
            <Download size={14} className="shrink-0 opacity-70" />
          </a>
        ))}
      {m.deleted ? (
        <p className="flex items-center gap-1 text-xs italic">
          <Ban size={12} />
          This message was deleted
        </p>
      ) : m.text ? (
        <p className="whitespace-pre-wrap break-words">
          <Linked text={m.text} names={names} mine={mine} />
        </p>
      ) : null}
      {!m.deleted && m.reactions?.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {m.reactions.map((r) => {
            const on = r.users.includes(me.id)
            return (
              <button
                key={r.emoji}
                onClick={() => !readOnly && react(m, r.emoji)}
                aria-label={`${r.emoji} ${r.users.length}`}
                className={`rounded-full border px-1.5 py-0.5 text-xs ${on ? S.rxOn : mine ? S.rxMine : S.rxOff}`}
              >
                {r.emoji} {r.users.length}
              </button>
            )
          })}
        </div>
      )}
      <p className={`text-right text-[10px] ${m.deleted ? (A ? 'text-pj-dim' : 'text-slate-300') : mine ? S.timeMine : S.time}`}>
        {clock(m.createdAt)}
        {mine && (
          <>
            {' '}
            <Ticks m={m} others={others} />
          </>
        )}
      </p>
      {!readOnly && !m.pending && (
        <button
          onClick={() => setMenu(menu === m.id ? null : m.id)}
          aria-label="Message options"
          title="Reply, react or delete"
          className={`absolute -top-2 ${mine ? '-left-2' : '-right-2'} grid h-5 w-5 place-items-center rounded-full border shadow-sm md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 ${S.menuBtn} ${menu === m.id ? 'md:opacity-100' : ''}`}
        >
          <ChevronDown size={12} />
        </button>
      )}
      {menu === m.id && (
        <>
          <button aria-label="Close menu" className="fixed inset-0 z-10 cursor-default" onClick={() => setMenu(null)} />
          <div
            className={`menu-pop ${mine ? '' : 'menu-pop-l'} absolute top-full z-20 mt-1 w-52 rounded-lg border py-1 text-xs shadow-lg ${S.menu} ${mine ? 'right-0' : 'left-0'}`}
          >
            {!m.deleted && (
              <div className={`flex justify-between border-b px-2 pb-1.5 pt-1 ${S.rule}`}>
                {REACTIONS.map((e) => (
                  <button key={e} onClick={() => react(m, e)} aria-label={`React ${e}`} className={`rounded px-1 text-base ${S.emoji}`}>
                    {e}
                  </button>
                ))}
              </div>
            )}
            {!m.deleted && (
              <button onClick={() => startReply(m)} className={`flex w-full items-center gap-2 px-3 py-2 text-left ${S.row}`}>
                <Reply size={13} />
                Reply
              </button>
            )}
            {!m.deleted && m.text && (
              <button
                onClick={() => {
                  setMenu(null)
                  navigator.clipboard?.writeText(m.text).catch(() => {})
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left ${S.row}`}
              >
                <Copy size={13} />
                Copy text
              </button>
            )}
            {!m.deleted && tProjects.length > 0 && (
              <button
                onClick={() => {
                  setMenu(null)
                  setTaskFor(m)
                }}
                className={`block w-full px-3 py-2 text-left ${S.row}`}
              >
                Make a task
              </button>
            )}
            <button onClick={() => del(m, 'me')} className={`block w-full px-3 py-2 text-left ${S.row}`}>
              Delete for me
            </button>
            {mine && !m.deleted && (
              <button onClick={() => del(m, 'all')} className={`block w-full px-3 py-2 text-left ${S.danger}`}>
                Delete for everyone
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )

  const recBar = (
    <div className={`flex items-center gap-3 rounded-lg border px-3 py-2 ${A ? 'border-red-400/40 bg-red-500/10' : 'mt-2 border-red-200 bg-red-50'}`}>
      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
      <span className="text-sm tabular-nums text-red-600 dark:text-red-300">
        {dur(rec?.secs)} / {dur(MAX_VOICE)}
      </span>
      <span className={`flex-1 text-xs ${A ? 'text-pj-dim' : 'text-slate-500'}`}>Recording…</span>
      <button onClick={cancelRec} aria-label="Cancel recording" title="Cancel" className={`${A ? 'text-pj-dim' : 'text-slate-500'} hover:text-red-500`}>
        <Trash2 size={16} />
      </button>
      <button onClick={stopRec} aria-label="Send voice message" title="Send" className="rounded-lg bg-indigo-600 px-3 py-1 text-white">
        <Send size={15} />
      </button>
    </div>
  )
  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      hidden
      onChange={pickFile}
      accept="image/jpeg,image/png,image/gif,image/webp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
    />
  )

  return (
    <div className={`flex min-h-0 flex-col ${A ? 'flex-1' : ''}`}>
      {taskFor && <TaskFromChat m={taskFor} projects={tProjects} me={me} dark={A} onClose={() => setTaskFor(null)} />}
      <div className={`${A ? 'min-h-0 flex-1 px-3 py-3 sm:px-5' : `${height} pr-1`} flex flex-col ${A ? 'gap-1.5' : 'gap-2'} overflow-y-auto`}>
        {shown.length === 0 && (
          <p className={`m-auto text-xs ${A ? 'text-pj-dim' : 'text-slate-400'}`}>
            {search ? 'No message matches your search.' : 'No messages yet. Say hello!'}
          </p>
        )}
        {msgs.length >= 100 && !noMore && !search && (
          <button
            type="button"
            onClick={showOlder}
            disabled={older}
            className={`mx-auto shrink-0 rounded-full px-3 py-1 text-xs font-medium disabled:opacity-60 ${A ? 'bg-pj-soft2 text-pj-link hover:bg-pj-btnh' : 'bg-slate-100 text-indigo-600 hover:bg-slate-200'}`}
          >
            {older ? 'Loading…' : 'Show earlier messages'}
          </button>
        )}
        {shown.map((m, i) => {
          const mine = m.sender.id === me.id
          const prev = shown[i - 1]
          if (!A) return <Fragment key={m.id}>{bubble(m, mine, true)}</Fragment>
          const newDay = !prev || dayKey(new Date(prev.createdAt)) !== dayKey(new Date(m.createdAt))
          const head = newDay || prev.sender.id !== m.sender.id
          const who = team.find((u) => u.id === m.sender.id)
          return (
            <Fragment key={m.id}>
              {newDay && (
                <div className="my-2 flex justify-center">
                  <span className="rounded-full bg-pj-soft2 px-3 py-0.5 text-[11px] font-medium text-pj-mute">{dayLabel(m.createdAt)}</span>
                </div>
              )}
              <div className={`flex items-end gap-2 ${mine ? 'justify-end' : ''} ${head && !newDay ? 'mt-1.5' : ''}`}>
                {!mine && (head ? <Face name={m.sender.name} src={who?.avatar} size={32} /> : <span className="w-8 shrink-0" />)}
                {bubble(m, mine, head)}
              </div>
            </Fragment>
          )
        })}
        <div ref={end} />
      </div>
      {readOnly ? (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">You are reading a private chat between other people (read-only).</p>
      ) : A ? (
        <div className="border-t border-pj-hair px-3 pb-3 pt-2 sm:px-5">
          {note && <p className="mb-1 text-xs text-red-500">{note}</p>}
          {typingLine}
          {replyBar}
          {fileInput}
          {rec ? (
            recBar
          ) : (
            <>
              <div className="mb-2 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className={chipBtn}>
                  <FileText size={14} className="text-sky-500" />
                  Share File
                </button>
                <button
                  type="button"
                  onClick={() => setTaskFor({ text: text.trim(), blank: true, sender: me })}
                  disabled={!tProjects.length}
                  title={tProjects.length ? 'Make a task (uses what you typed)' : 'You need a project together to make a task'}
                  className={chipBtn}
                >
                  <ListChecks size={14} className="text-emerald-500" />
                  Create Task
                </button>
                <button type="button" onClick={shareUpdate} className={chipBtn}>
                  <Megaphone size={14} className="text-violet-500" />
                  Share Update
                </button>
                {isGroup && (
                  <button type="button" onClick={startMention} className={chipBtn}>
                    <AtSign size={14} className="text-rose-500" />
                    Mention
                  </button>
                )}
                {onAskAi && (
                  <button type="button" onClick={onAskAi} aria-label="Ask AI" title="Ask AI" className={chipBtn}>
                    <Sparkles size={14} className="text-amber-500" />
                  </button>
                )}
              </div>
              <div className="relative flex items-center gap-2">
                {emojiPop}
                {tagList.length > 0 && (
                  <div
                    className={`menu-pop menu-pop-l absolute bottom-full left-0 z-20 mb-2 w-60 rounded-xl border py-1 shadow-lg ${S.pop}`}
                    role="listbox"
                    aria-label="Mention a member"
                  >
                    {tagList.map((x) => (
                      <button
                        key={x.id}
                        role="option"
                        onClick={() => tag(x)}
                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-pj-fg ${S.row}`}
                      >
                        <Face name={x.name} src={team.find((u) => u.id === x.id)?.avatar} size={22} />
                        {x.name}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  aria-label="Send a photo or file"
                  title="Photo or file (max 5 MB)"
                  className={ghostBtn}
                >
                  {busy ? <span className="text-[10px]">…</span> : <Paperclip size={17} />}
                </button>
                <div className="flex min-w-0 flex-1 items-center rounded-full border border-pj-line bg-pj-field pr-1.5 focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-500/15">
                  <input
                    ref={inputRef}
                    value={text}
                    onChange={(e) => onType(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && send()}
                    maxLength={2000}
                    placeholder="Type a message..."
                    aria-label="Type a message"
                    className="min-w-0 flex-1 bg-transparent px-4 py-2.5 text-sm text-pj-fg outline-none placeholder:text-pj-dim"
                  />
                  <button
                    type="button"
                    onClick={() => setPick((p) => !p)}
                    aria-label="Add emoji"
                    className="grid h-8 w-8 place-items-center rounded-full text-pj-dim hover:text-pj-fg"
                  >
                    <Smile size={18} />
                  </button>
                </div>
                {text.trim() ? (
                  <button onClick={send} aria-label="Send" title="Send" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${gradBtn}`}>
                    <Send size={17} />
                  </button>
                ) : (
                  <button
                    onClick={startRec}
                    disabled={busy}
                    aria-label="Record a voice message"
                    title="Voice message"
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-full disabled:opacity-50 ${gradBtn}`}
                  >
                    <Mic size={17} />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          {note && <p className="mt-2 text-xs text-red-500">{note}</p>}
          {typingLine && <div className="mt-2">{typingLine}</div>}
          {replyBar && <div className="mt-2">{replyBar}</div>}
          {rec ? (
            recBar
          ) : (
            <div className="relative mt-2 flex gap-2">
              {fileInput}
              {emojiPop}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                aria-label="Send a photo or file"
                title="Photo or file (max 5 MB)"
                className="grid w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
              >
                {busy ? <span className="text-[10px]">…</span> : <Paperclip size={16} />}
              </button>
              <button
                type="button"
                onClick={() => setPick((p) => !p)}
                aria-label="Add emoji"
                className="grid w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
              >
                <Smile size={16} />
              </button>
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => onType(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && send()}
                maxLength={2000}
                placeholder="Type a message..."
                className={inputCls}
              />
              <button
                onClick={startRec}
                disabled={busy}
                aria-label="Record a voice message"
                title="Voice message"
                className="grid w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-50"
              >
                <Mic size={16} />
              </button>
              <button
                onClick={send}
                disabled={!text.trim()}
                aria-label="Send"
                title="Send"
                className="bg-indigo-600 text-white rounded-lg px-3 disabled:opacity-40"
              >
                <Send size={15} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
