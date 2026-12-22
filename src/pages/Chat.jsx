import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  AtSign,
  Ban,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  Copy,
  Crown,
  Download,
  FileText,
  FolderKanban,
  Hash,
  Info,
  ListChecks,
  LogOut,
  Megaphone,
  Mic,
  Paperclip,
  Pencil,
  Reply,
  Search,
  Send,
  Settings,
  Smile,
  Sparkles,
  SquarePen,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import {
  useMe,
  loadMessages,
  loadOlder,
  sendMessage,
  sendFile,
  addTask,
  addProject,
  updateProject,
  leaveProject,
  deleteMessage,
  reactMessage,
  markRead,
} from '../store'
import { emitSocket } from '../socket'
import { api } from '../api'
import { Field, Modal, ask as confirmAsk, btn, clock, dayKey, fmt, grad, inputCls, progressOf, today } from '../ui'
import { dkInput, fmtLong } from './projectParts'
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
const firstName = (n = '') => n.split(' ')[0]
const dmKey = (a, b) => [a, b].sort().join('_') // the same key the server uses for a private chat
const yesterday = () => dayKey(new Date(Date.now() - 864e5))
const when = (at) => {
  // time in the chat list: clock today, then "Yesterday", weekday, date
  if (!at) return ''
  const d = new Date(at)
  const k = dayKey(d)
  if (k === dayKey()) return clock(d)
  if (k === yesterday()) return 'Yesterday'
  return Date.now() - d < 6 * 864e5 ? d.toLocaleDateString('en-IN', { weekday: 'short' }) : fmt(d)
}
const dayLabel = (iso) =>
  dayKey(new Date(iso)) === dayKey()
    ? 'Today'
    : dayKey(new Date(iso)) === yesterday()
      ? 'Yesterday'
      : new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// colours that follow the light / dark switch (tokens live in index.css)
const box = 'rounded-2xl border border-pj-line bg-pj-panel shadow-sm shadow-slate-400/10 dark:shadow-none'
const ghostBtn = 'grid h-9 w-9 place-items-center rounded-lg bg-pj-btn text-pj-fg2 hover:bg-pj-btnh hover:text-pj-fg disabled:opacity-40'
const actionBtn =
  'flex w-full items-center justify-center gap-2 rounded-xl border border-pj-line bg-pj-btn px-3 py-2.5 text-sm font-medium text-pj-fg2 hover:bg-pj-btnh hover:text-pj-fg disabled:cursor-not-allowed disabled:opacity-50'
const chipBtn =
  'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-pj-line bg-pj-btn px-3 py-1.5 text-xs font-medium text-pj-fg2 hover:bg-pj-btnh hover:text-pj-fg disabled:cursor-not-allowed disabled:opacity-50'
const gradBtn = 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30 hover:brightness-110 active:brightness-95'

// ---- small pieces ----------------------------------------------------------
// a person's photo, or their initials when they have none; the green dot means online
function Face({ name = '?', src, size = 36, online = false }) {
  const [bad, setBad] = useState(false)
  const ini = name
    .split(' ')
    .map((x) => x[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {src && !bad ? (
        <img src={src} alt="" onError={() => setBad(true)} className="h-full w-full rounded-full object-cover" />
      ) : (
        <span
          style={{ fontSize: size / 2.7 }}
          className="grid h-full w-full place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 font-semibold text-white"
        >
          {ini}
        </span>
      )}
      {online && <i title="Online" className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0f1538]" />}
    </span>
  )
}
const GroupIcon = ({ id = '', size = 40 }) => (
  <span style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${grad(id)} text-white`}>
    <Users size={size * 0.46} />
  </span>
)
const AiIcon = ({ size = 40 }) => (
  <span
    style={{ width: size, height: size }}
    className="grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-fuchsia-500 text-white shadow-lg shadow-orange-500/25"
  >
    <Sparkles size={size * 0.5} />
  </span>
)

// text of a message: links become clickable and @names of the team are highlighted
function Linked({ text, names = [], mine = false }) {
  const list = [...names].filter(Boolean).sort((a, b) => b.length - a.length)
  const re = new RegExp(`(https?://[^\\s]+${list.length ? `|@(?:${list.map(rx).join('|')})` : ''})`, 'gi')
  return text.split(re).map((p, i) => {
    if (i % 2 === 0) return p
    return /^https?:/i.test(p) ? (
      <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
        {p}
      </a>
    ) : (
      <span key={i} className={`rounded px-0.5 font-medium ${mine ? 'bg-white/20 text-white' : 'bg-sky-500/15 text-sky-700 dark:text-sky-200'}`}>
        {p}
      </span>
    )
  })
}

// one tick = sent, two grey = delivered to everyone, two blue = everyone has seen it (only on my own messages)
function Ticks({ m, others }) {
  if (m.pending)
    return (
      <span className="opacity-60" title="Sending…">
        …
      </span>
    )
  if (m.deleted || !m.seenBy) return null
  const seen = m.seenBy.length >= others
  const got = m.deliveredTo.length >= others
  const Icon = got ? CheckCheck : Check
  const label = seen
    ? others > 1
      ? `Seen by all ${others}`
      : 'Seen'
    : got
      ? others > 1
        ? `Delivered to all ${others} (seen by ${m.seenBy.length})`
        : 'Delivered'
      : m.deliveredTo.length
        ? `Delivered to ${m.deliveredTo.length} of ${others}`
        : 'Sent'
  return (
    <Icon size={13} className={`inline ${seen ? 'text-sky-300' : 'text-indigo-200'}`} aria-label={label}>
      <title>{label}</title>
    </Icon>
  )
}

// chat -> work: turn a message (or what you typed) into a task. You pick the project (if more than one), who and when.
// projects: [{ id (plain project id), name, members: [{ id, name }] }]
function TaskFromChat({ m, projects, me, onClose, dark = false }) {
  const dispatch = useDispatch()
  const base = m.blank ? m.text : (m.text || m.attachment?.name || 'Follow up').replace(/\s+/g, ' ').trim()
  const mine = (list) => (list.some((x) => x.id === me.id) ? me.id : '')
  const [f, setF] = useState({
    title: base.slice(0, 100),
    project: projects[0].id,
    assignee: mine(projects[0].members),
    priority: 'Medium',
    due: dayKey(new Date(Date.now() + 3 * 864e5)),
  })
  const members = projects.find((p) => p.id === f.project)?.members || []
  const input = dark ? dkInput : inputCls
  const submit = async (e) => {
    e.preventDefault()
    if (!f.title.trim()) return
    const r = await dispatch(
      addTask({
        title: f.title.trim(),
        project: f.project,
        assignee: f.assignee || null,
        priority: f.priority,
        col: 'To Do',
        due: f.due,
        desc: m.blank ? 'Created from chat' : `From chat, ${m.sender.name}: "${base.slice(0, 400)}"`,
      })
    )
    if (r.meta.requestStatus === 'fulfilled') onClose()
  }
  return (
    <Modal title={m.blank ? 'Create a task' : 'Make a task from this message'} dark={dark} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label="Task">
          <input autoFocus className={input} value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        {projects.length > 1 && (
          <Field label="Project">
            <select
              className={input}
              value={f.project}
              onChange={(e) => {
                const p = projects.find((x) => x.id === e.target.value)
                setF({ ...f, project: p.id, assignee: mine(p.members) })
              }}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Assign to">
          <select className={input} value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })}>
            <option value="">Nobody yet</option>
            {members.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.id === me.id ? ' (you)' : ''}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priority">
            <select className={input} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
              {['High', 'Medium', 'Low'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
          <Field label="Due">
            <input type="date" className={input} value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} />
          </Field>
        </div>
        <button className={`${btn} w-full justify-center`}>Create task</button>
      </form>
    </Modal>
  )
}

// a bubble that is being sent, or just arrived from someone else, slides in from its own side;
// history, and the server's confirmation of my own message, do not replay it
const arrival = (m, mine) => (m.pending ? 'msg-in-r' : !mine && Date.now() - new Date(m.createdAt) < 10000 ? 'msg-in-l' : '')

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

// The channels I may use: my project teams + people I share a project with. The server decides (admins get none).
const useChannelsLive = () => {
  const [ch, setCh] = useState(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const reload = useCallback(
    () =>
      api
        .get('/chat/channels')
        .then(({ data }) => {
          if (alive.current) setCh(data)
          return data
        })
        .catch(() => {
          if (alive.current) setCh((c) => c || { projects: [], people: [] })
          return null
        }),
    []
  )
  useEffect(() => {
    reload()
  }, [reload])
  return [ch, reload]
}
const useChannels = () => useChannelsLive()[0]

// small chat card for the dashboard: the first project team
export function DashChat() {
  const ch = useChannels()
  if (!ch) return <p className="py-6 text-center text-xs text-slate-400">Loading…</p>
  const p = ch.projects[0]
  if (!p) return <p className="py-6 text-center text-xs text-slate-400">Chat opens for a project once you own it or get a task in it.</p>
  return (
    <>
      <p className="mb-2 flex items-center gap-1.5 text-xs text-slate-500">
        <Hash size={12} />
        {p.name}
        {ch.projects.length > 1 && (
          <Link to="/chat" className="ml-auto text-indigo-600">
            All chats
          </Link>
        )}
      </p>
      <ChatBox key={p.id} channel={p.id} height="h-52" others={Math.max(1, p.members.length - 1)} members={p.members} />
    </>
  )
}

// ---- AI Help: any member can ask how to use TeamFlow (or anything else). Saved on the server, private to the person ----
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

// ---- the right-hand column -------------------------------------------------
// photos and documents shared in this chat; refreshed when a new one arrives or one is deleted
function SharedFiles({ channel }) {
  const sig = useSelector((s) => (s.chat[channel] || EMPTY).filter((m) => m.attachment && !m.deleted && m.attachment.kind !== 'audio').length)
  const [files, setFiles] = useState(null)
  const [all, setAll] = useState(false)
  useEffect(() => {
    let live = true
    const t = setTimeout(
      () =>
        api
          .get('/chat/files', { params: { channel } })
          .then(({ data }) => live && setFiles(data.files))
          .catch(() => live && setFiles([])),
      300
    )
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [channel, sig])
  useEffect(() => {
    setAll(false)
  }, [channel])
  const list = files || []
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-sm font-semibold text-pj-fg">Shared Files</h4>
        {list.length > 4 && (
          <button onClick={() => setAll((a) => !a)} className="text-xs font-medium text-pj-link hover:underline">
            {all ? 'Show less' : `View all (${list.length})`}
          </button>
        )}
      </div>
      {files === null ? (
        <p className="text-xs text-pj-dim">Loading…</p>
      ) : list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-pj-line px-3 py-3 text-center text-xs text-pj-dim">No files shared yet.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {list.slice(0, all ? 50 : 4).map((f) => (
            <li key={f.id}>
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-pj-soft2">
                {f.kind === 'image' ? (
                  <img src={f.url} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300">
                    <FileText size={16} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-pj-fg">{f.name}</span>
                  <span className="block truncate text-[11px] text-pj-dim">
                    {kb(f.size)} · {firstName(f.sender)} · {fmt(f.createdAt)}
                  </span>
                </span>
                <Download size={14} className="shrink-0 text-pj-dim" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function AiInfo() {
  const tips = [
    'How to use TeamFlow: tasks, projects, chat, settings',
    'Any general question, not just about TeamFlow',
    'English or Hinglish, whichever you write',
  ]
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <AiIcon size={72} />
      <div>
        <p className="text-base font-semibold text-pj-fg">Ask anything</p>
        <p className="mt-0.5 text-xs text-pj-dim">Your private assistant inside TeamFlow</p>
      </div>
      <ul className="mt-1 flex w-full flex-col gap-2 text-left">
        {tips.map((t) => (
          <li key={t} className="flex gap-2 rounded-xl bg-pj-soft px-3 py-2 text-xs text-pj-fg2">
            <Sparkles size={13} className="mt-0.5 shrink-0 text-amber-500" />
            {t}
          </li>
        ))}
      </ul>
      <p className="rounded-xl border border-pj-line px-3 py-2 text-xs text-pj-dim">
        Saved to your account, so you see it on any device. Other members and admins cannot read it here.
      </p>
    </div>
  )
}

export default function Chat() {
  const dispatch = useDispatch()
  const [sp] = useSearchParams()
  const me = useMe()
  const [ch, reload] = useChannelsLive()
  const notifs = useSelector((s) => s.notifications.items)
  const online = useSelector((s) => s.online)
  const team = useSelector((s) => s.team)
  const projects = useSelector((s) => s.projects)
  const tasks = useSelector((s) => s.tasks)
  const typing = useSelector((s) => s.typing)
  const chatState = useSelector((s) => s.chat)
  const [mutedOv, setMutedOv] = useState({})
  const [sel, setSel] = useState(sp.get('with') || sp.get('room') || '')
  const [open, setOpen] = useState(!!(sp.get('with') || sp.get('room'))) // phones show the list or the chat, never both
  const [info, setInfo] = useState(false)
  const [modal, setModal] = useState(null)
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [find, setFind] = useState(false)
  const [findQ, setFindQ] = useState('')
  const [summary, setSummary] = useState({})
  useEffect(() => {
    const w = sp.get('with') || sp.get('room')
    if (w) {
      setSel(w)
      setOpen(true)
    }
  }, [sp]) // a notification click opens that DM or project chat

  // last message and unread count of every chat (one request), refreshed shortly after anything changes
  const refresh = useCallback(
    () =>
      api
        .get('/chat/summary')
        .then(({ data }) => setSummary(data.summary || {}))
        .catch(() => {}),
    []
  )
  useEffect(() => {
    if (!ch) return undefined
    const t = setTimeout(refresh, 350)
    return () => clearTimeout(t)
  }, [ch, chatState, refresh])
  useEffect(() => {
    window.addEventListener('chat-read', refresh)
    return () => window.removeEventListener('chat-read', refresh)
  }, [refresh])
  // someone added me to a group (a new "chat" notification): fetch the list again
  const chatNotes = notifs.filter((n) => !n.read && (n.link || '').startsWith('/chat')).length
  useEffect(() => {
    if (chatNotes) reload()
  }, [chatNotes, reload])

  const items = useMemo(() => {
    if (!ch) return []
    const groups = ch.projects.map((p) => ({ kind: 'group', id: p.id, key: p.id, name: p.name, members: p.members, muted: p.muted, sum: summary[p.id] }))
    const people = ch.people.map((m) => {
      const key = dmKey(me.id, m.id)
      return { kind: 'dm', id: m.id, key, name: m.name, sub: m.title, muted: m.muted, sum: summary[key] }
    })
    return [...groups, ...people].sort((a, b) => new Date(b.sum?.last?.at || 0) - new Date(a.sum?.last?.at || 0) || a.name.localeCompare(b.name))
  }, [ch, summary, me.id])
  const counts = {
    all: items.length,
    direct: items.filter((i) => i.kind === 'dm').length,
    groups: items.filter((i) => i.kind === 'group').length,
    unread: items.filter((i) => i.sum?.unread > 0).length,
  }
  const needle = q.trim().toLowerCase()
  const visible = items.filter(
    (i) =>
      (tab === 'all' || (tab === 'direct' && i.kind === 'dm') || (tab === 'groups' && i.kind === 'group') || (tab === 'unread' && i.sum?.unread > 0)) &&
      (!needle || `${i.name} ${i.sum?.last?.text || ''}`.toLowerCase().includes(needle))
  )

  const cur = sel || ch?.projects[0]?.id || 'ai' // open the first project team by default
  const project = ch?.projects.find((p) => p.id === cur)
  const partner = ch?.people.find((m) => m.id === cur)
  const channel = project ? project.id : partner ? dmKey(me.id, partner.id) : null
  const full = project ? projects.find((p) => `project:${p.id}` === project.id) : null
  const canManage = !!full && (full.owner === me.id || me.access === 'admin')
  const unreadFrom = (id) => notifs.filter((n) => !n.read && n.link === `/chat?with=${id}`)
  const unreadRoom = (id) => notifs.filter((n) => !n.read && n.link === `/chat?room=${id}`)
  // reading a conversation clears its "new message" notification (also when a new one arrives while it is open)
  useEffect(() => {
    if (partner) unreadFrom(partner.id).forEach((n) => dispatch(markRead(n.id)))
    if (project) unreadRoom(project.id).forEach((n) => dispatch(markRead(n.id)))
  })
  const muted = mutedOv[channel] ?? project?.muted ?? partner?.muted ?? false
  const toggleMute = () =>
    api
      .post('/chat/mute', { channel, muted: !muted })
      .then(() => setMutedOv((o) => ({ ...o, [channel]: !muted })))
      .catch(() => {})
  const pickChat = (id) => {
    setSel(id)
    setOpen(true)
    setFind(false)
    setFindQ('')
    setInfo(false)
  }
  const face = (id) => team.find((u) => u.id === id)
  const onlineIn = project ? project.members.filter((m) => m.id === me.id || online[m.id]).length : 0
  const shared = partner ? ch.projects.filter((p) => p.members.some((m) => m.id === partner.id)) : []
  const taskProjects = project
    ? [{ id: project.id.slice('project:'.length), name: project.name, members: project.members }]
    : shared.map((p) => ({ id: p.id.slice('project:'.length), name: p.name, members: p.members }))
  const sendText = (text) => dispatch(sendMessage({ channel, text, tmpId: `tmp-${Date.now()}`, me: { id: me.id, name: me.name } }))

  const rowText = (i) => {
    const t = typing[i.key]
    const who = t
      ? Object.entries(t)
          .filter(([id]) => id !== me.id)
          .map(([, x]) => firstName(x.name))
      : []
    if (who.length) return <span className="font-medium text-emerald-500">{i.kind === 'group' ? `${who.join(', ')} typing…` : 'typing…'}</span>
    const l = i.sum?.last
    if (!l) return <span className="italic opacity-70">No messages yet</span>
    return `${l.mine ? 'You: ' : i.kind === 'group' ? `${firstName(l.sender)}: ` : ''}${l.text}`
  }
  const tabBtn = (id, label) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium ${tab === id ? gradBtn : 'bg-pj-btn text-pj-fg2 hover:bg-pj-btnh'}`}
    >
      {label} ({counts[id]})
    </button>
  )
  const rowCls = (on) => `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${on ? `${gradBtn} text-white` : 'hover:bg-pj-soft2'}`

  const title = cur === 'ai' ? 'Ask anything' : project ? project.name : partner?.name
  const sub =
    cur === 'ai'
      ? 'Answers in English or Hinglish'
      : project
        ? `${project.members.length} members · ${onlineIn} online${full?.desc ? ` · ${full.desc}` : ''}`
        : partner
          ? online[partner.id]
            ? 'Online'
            : 'Offline'
          : ''

  return (
    <div className="pj-page mx-auto flex h-[calc(100dvh-11rem)] min-h-[460px] max-w-[1600px] gap-3 md:h-[calc(100dvh-7.5rem)]">
      {modal && (
        <ChatModals
          key={modal}
          kind={modal}
          onClose={() => setModal(null)}
          ctx={{ me, ch, reload, project, partner, full, canManage, team, projects, tasks, online, channel, sendText, pickChat, setModal }}
        />
      )}

      {/* 1. chat list */}
      <div className={`${open ? 'hidden' : 'flex'} w-full min-w-0 shrink-0 flex-col overflow-hidden lg:flex lg:w-[300px] xl:w-[330px] ${box}`}>
        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
          <h1 className="text-xl font-bold text-pj-fg">Chats</h1>
          <button onClick={() => setModal('new')} aria-label="New chat" title="New chat" className={`grid h-9 w-9 place-items-center rounded-xl ${gradBtn}`}>
            <SquarePen size={17} />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pb-2">
          {tabBtn('all', 'All')}
          {tabBtn('direct', 'Direct')}
          {tabBtn('groups', 'Groups')}
          {tabBtn('unread', 'Unread')}
        </div>
        <div className="px-4 pb-2">
          <label className="flex items-center gap-2 rounded-xl border border-pj-line bg-pj-field px-3 py-2 focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-500/15">
            <Search size={15} className="shrink-0 text-pj-dim" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search chat..."
              aria-label="Search chat"
              className="min-w-0 flex-1 bg-transparent text-sm text-pj-fg outline-none placeholder:text-pj-dim"
            />
            {q && (
              <button onClick={() => setQ('')} aria-label="Clear search" className="text-pj-dim hover:text-pj-fg">
                <X size={14} />
              </button>
            )}
          </label>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3">
          {(tab === 'all' || tab === 'direct') && (!needle || 'ask anything ai assistant'.includes(needle)) && (
            <button onClick={() => pickChat('ai')} className={rowCls(cur === 'ai')} aria-label="AI assistant">
              <AiIcon size={44} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-medium ${cur === 'ai' ? 'text-white' : 'text-pj-fg'}`}>Ask anything</span>
                <span className={`block truncate text-xs ${cur === 'ai' ? 'text-indigo-100' : 'text-pj-mute'}`}>Your AI assistant</span>
              </span>
            </button>
          )}
          {!ch && <p className="px-3 py-6 text-center text-xs text-pj-dim">Loading…</p>}
          {visible.map((i) => {
            const on = cur === i.id
            const u = i.sum?.unread || 0
            return (
              <button key={i.key} onClick={() => pickChat(i.id)} className={rowCls(on)}>
                {i.kind === 'group' ? <GroupIcon id={i.id} size={44} /> : <Face name={i.name} src={face(i.id)?.avatar} size={44} online={!!online[i.id]} />}
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-sm ${u && !on ? 'font-semibold' : 'font-medium'} ${on ? 'text-white' : 'text-pj-fg'}`}>{i.name}</span>
                    <span className={`shrink-0 text-[11px] ${on ? 'text-indigo-100' : u ? 'font-semibold text-violet-500' : 'text-pj-dim'}`}>
                      {when(i.sum?.last?.at)}
                    </span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={`truncate text-xs ${on ? 'text-indigo-100' : u ? 'text-pj-fg2' : 'text-pj-mute'}`}>{rowText(i)}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {i.muted && <BellOff size={12} className={on ? 'text-indigo-100' : 'text-pj-dim'} aria-label="Muted" />}
                      {u > 0 && !on && (
                        <span
                          className="grid h-5 min-w-5 place-items-center rounded-full bg-violet-600 px-1.5 text-[11px] font-semibold text-white"
                          aria-label={`${u} unread`}
                        >
                          {u}
                        </span>
                      )}
                    </span>
                  </span>
                </span>
              </button>
            )
          })}
          {ch && visible.length === 0 && (
            <p className="px-3 py-6 text-center text-xs text-pj-dim">
              {needle
                ? 'No chat matches your search.'
                : tab === 'unread'
                  ? 'Nothing unread. You are all caught up.'
                  : ch.projects.length === 0 && ch.people.length === 0
                    ? 'No project teams yet. Create a project or get a task in one to chat with its team.'
                    : 'Nothing here yet.'}
            </p>
          )}
        </div>
      </div>

      {/* 2. messages */}
      <div key={cur} className={`${open ? 'flex' : 'hidden'} pane-in min-w-0 flex-1 flex-col overflow-hidden lg:flex ${box}`}>
        <div className="flex items-center gap-3 border-b border-pj-hair px-3 py-3 sm:px-5">
          <button onClick={() => setOpen(false)} aria-label="Back to chats" className={`${ghostBtn} lg:hidden`}>
            <ChevronLeft size={18} />
          </button>
          {cur === 'ai' ? (
            <AiIcon size={42} />
          ) : project ? (
            <GroupIcon id={project.id} size={42} />
          ) : partner ? (
            <Face name={partner.name} src={face(partner.id)?.avatar} size={42} online={!!online[partner.id]} />
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold text-pj-fg">{title}</p>
            <p className={`truncate text-xs ${partner && online[partner.id] ? 'text-emerald-500' : 'text-pj-dim'}`}>{sub}</p>
          </div>
          {channel && (
            <button
              onClick={() => {
                setFind((f) => !f)
                setFindQ('')
              }}
              aria-label="Search in this chat"
              title="Search in this chat"
              className={ghostBtn}
            >
              <Search size={16} />
            </button>
          )}
          {channel && (
            <button
              onClick={toggleMute}
              title={muted ? 'Unmute notifications' : 'Mute notifications'}
              aria-label={muted ? 'Unmute notifications' : 'Mute notifications'}
              className={`${ghostBtn} max-sm:hidden`}
            >
              {muted ? <BellOff size={16} /> : <Bell size={16} />}
            </button>
          )}
          <button onClick={() => setInfo(true)} aria-label="Chat info" title="Chat info" className={`${ghostBtn} xl:hidden`}>
            <Info size={16} />
          </button>
        </div>
        {find && channel && (
          <div className="flex items-center gap-2 border-b border-pj-hair px-3 py-2 sm:px-5">
            <Search size={15} className="shrink-0 text-pj-dim" />
            <input
              autoFocus
              value={findQ}
              onChange={(e) => setFindQ(e.target.value)}
              placeholder="Search in this chat..."
              aria-label="Search in this chat"
              className="min-w-0 flex-1 bg-transparent text-sm text-pj-fg outline-none placeholder:text-pj-dim"
            />
            <button
              onClick={() => {
                setFind(false)
                setFindQ('')
              }}
              aria-label="Close search"
              className="text-pj-dim hover:text-pj-fg"
            >
              <X size={15} />
            </button>
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col">
          {cur === 'ai' ? (
            <HelpChat variant="app" />
          ) : channel ? (
            <ChatBox
              key={channel}
              variant="app"
              channel={channel}
              others={project ? Math.max(1, project.members.length - 1) : 1}
              members={project?.members || []}
              search={findQ.trim()}
              taskProjects={taskProjects}
              onAskAi={() => pickChat('ai')}
            />
          ) : (
            <p className="py-10 text-center text-sm text-pj-dim">{ch ? 'This chat is not available to you.' : 'Loading…'}</p>
          )}
        </div>
      </div>

      {/* 3. info */}
      {info && <button aria-label="Close info" className="fixed inset-0 z-30 bg-slate-900/45 xl:hidden" onClick={() => setInfo(false)} />}
      <div
        className={`${info ? 'fixed inset-y-0 right-0 z-40 flex w-[min(340px,92vw)] p-3 pt-[max(0.75rem,env(safe-area-inset-top))]' : 'hidden'} flex-col xl:static xl:z-auto xl:flex xl:w-[320px] xl:shrink-0 xl:p-0`}
      >
        <div className={`${box} flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 max-xl:bg-pj-modal`}>
          {info && (
            <button onClick={() => setInfo(false)} aria-label="Close info" className={`${ghostBtn} -mb-3 self-end xl:hidden`}>
              <X size={16} />
            </button>
          )}
          {cur === 'ai' ? (
            <AiInfo />
          ) : project ? (
            <GroupInfo project={project} full={full} canManage={canManage} online={online} me={me} face={face} onlineIn={onlineIn} setModal={setModal} />
          ) : partner ? (
            <PersonInfo partner={partner} u={face(partner.id)} isOnline={!!online[partner.id]} shared={shared} />
          ) : (
            <p className="py-6 text-center text-sm text-pj-dim">Pick a chat to see its details.</p>
          )}
          {channel && <SharedFiles channel={channel} />}
          {channel && (
            <section>
              <h4 className="mb-2 text-sm font-semibold text-pj-fg">Quick Actions</h4>
              <div className="flex flex-col gap-2">
                {project && canManage && (
                  <button onClick={() => setModal('add')} className={actionBtn}>
                    <UserPlus size={16} />
                    Add Members
                  </button>
                )}
                <button onClick={() => setModal('share')} className={actionBtn}>
                  <FolderKanban size={16} />
                  Share Project
                </button>
                {project && (
                  <button onClick={() => setModal('settings')} className={actionBtn}>
                    <Settings size={16} />
                    Group Settings
                  </button>
                )}
                {partner && (
                  <button onClick={toggleMute} className={actionBtn}>
                    {muted ? (
                      <>
                        <Bell size={16} />
                        Unmute chat
                      </>
                    ) : (
                      <>
                        <BellOff size={16} />
                        Mute chat
                      </>
                    )}
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

function GroupInfo({ project, full, canManage, online, me, face, onlineIn, setModal }) {
  const shownMembers = project.members.slice(0, 6)
  const more = project.members.length - shownMembers.length
  const onlineNames = project.members.filter((m) => m.id === me.id || online[m.id]).map((m) => (m.id === me.id ? 'You' : m.name.split(' ')[0]))
  return (
    <>
      <section className="flex flex-col items-center gap-2 text-center">
        <GroupIcon id={project.id} size={84} />
        <div>
          <p className="text-lg font-semibold text-pj-fg">{project.name}</p>
          <p className="mt-0.5 text-xs text-pj-dim">{full?.desc || 'No description yet'}</p>
        </div>
        {canManage && (
          <button
            onClick={() => setModal('edit')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-pj-line bg-pj-btn px-4 py-1.5 text-sm font-medium text-pj-link hover:bg-pj-btnh"
          >
            <Pencil size={13} />
            Edit Group
          </button>
        )}
      </section>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-pj-fg">Group Members ({project.members.length})</h4>
          <button onClick={() => setModal('members')} className="text-xs font-medium text-pj-link hover:underline">
            View All
          </button>
        </div>
        <div className="flex items-center">
          {shownMembers.map((m) => (
            <span key={m.id} className="-ml-2 first:ml-0" title={m.name}>
              <span className="block rounded-full ring-2 ring-white dark:ring-[#0f1538]">
                <Face name={m.name} src={face(m.id)?.avatar} size={34} online={m.id === me.id || !!online[m.id]} />
              </span>
            </span>
          ))}
          {more > 0 && (
            <span className="-ml-2 grid h-[34px] w-[34px] place-items-center rounded-full bg-pj-soft2 text-xs font-semibold text-pj-fg2 ring-2 ring-white dark:ring-[#0f1538]">
              +{more}
            </span>
          )}
        </div>
      </section>
      <section>
        <h4 className="mb-2 text-sm font-semibold text-pj-fg">Group Info</h4>
        <dl className="flex flex-col gap-2.5 text-sm">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-pj-soft2 text-pj-link">
              <Info size={16} />
            </span>
            <div>
              <dt className="text-xs text-pj-dim">Created</dt>
              <dd className="font-medium text-pj-fg">{fmtLong(full?.created) || '-'}</dd>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-pj-soft2 text-pj-link">
              <Users size={16} />
            </span>
            <div>
              <dt className="text-xs text-pj-dim">Type</dt>
              <dd className="font-medium text-pj-fg">Group Chat</dd>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
            <i className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-500" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">Active Now</p>
              <p className="text-xs text-pj-mute">
                {onlineIn} {onlineIn === 1 ? 'member' : 'members'} online
              </p>
              {onlineNames.length > 0 && (
                <p className="mt-0.5 truncate text-xs text-pj-dim" title={onlineNames.join(', ')}>
                  {onlineNames.slice(0, 4).join(', ')}
                  {onlineNames.length > 4 ? ` +${onlineNames.length - 4}` : ''}
                </p>
              )}
            </div>
          </div>
        </dl>
      </section>
    </>
  )
}

function PersonInfo({ partner, u, isOnline, shared }) {
  return (
    <>
      <section className="flex flex-col items-center gap-2 text-center">
        <Face name={partner.name} src={u?.avatar} size={84} online={isOnline} />
        <div>
          <p className="text-lg font-semibold text-pj-fg">{partner.name}</p>
          <p className="mt-0.5 text-xs text-pj-dim">
            {partner.title || 'Member'}
            {partner.email ? ` · ${partner.email}` : ''}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${isOnline ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-pj-soft2 text-pj-mute'}`}
        >
          {isOnline ? 'Online now' : 'Offline'}
        </span>
      </section>
      <section>
        <h4 className="mb-2 text-sm font-semibold text-pj-fg">Projects together ({shared.length})</h4>
        {shared.length === 0 ? (
          <p className="text-xs text-pj-dim">No shared project.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {shared.map((p) => (
              <li key={p.id}>
                <Link
                  to={`/projects/${p.id.slice('project:'.length)}`}
                  className="flex items-center gap-2 rounded-xl p-1.5 text-sm text-pj-fg hover:bg-pj-soft2"
                >
                  <GroupIcon id={p.id} size={28} />
                  <span className="truncate">{p.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

// ---- dialogs (all share one component so the page stays readable) ----------
function ChatModals({ kind, onClose, ctx }) {
  const { me, ch, reload, project, partner, full, team, projects, tasks, online, channel, sendText, pickChat } = ctx
  const dispatch = useDispatch()
  const [name, setName] = useState(kind === 'edit' ? project?.name || '' : '')
  const [desc, setDesc] = useState(kind === 'edit' ? full?.desc || '' : '')
  const [picked, setPicked] = useState([])
  const [find, setFind] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState('direct')
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const low = find.trim().toLowerCase()
  const people = team.filter((u) => u.access !== 'admin' && u.id !== me.id && (!low || u.name.toLowerCase().includes(low)))
  const explicit = (full?.members || []).map((m) => m.id)
  const update = async (patch) => {
    // the server decides who may change a team; only the owner (or an admin) gets here
    setBusy(true)
    const r = await dispatch(updateProject({ ...full, ...patch }))
    setBusy(false)
    if (r.meta.requestStatus !== 'fulfilled') {
      setNote(r.payload || 'Could not save. Please try again.')
      return null
    }
    return reload()
  }
  const input = dkInput
  const personRow = (u, right) => (
    <li key={u.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-pj-soft2">
      <Face name={u.name} src={u.avatar} size={34} online={u.id === me.id || !!online[u.id]} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-pj-fg">
          {u.name}
          {u.id === me.id ? ' (you)' : ''}
        </span>
        <span className="block truncate text-xs text-pj-dim">{u.role || u.title || 'Member'}</span>
      </span>
      {right}
    </li>
  )
  const search = (
    <input className={`${input} mb-2`} placeholder="Search people..." value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search people" />
  )

  if (kind === 'new') {
    const start = async (e) => {
      e.preventDefault()
      if (name.trim().length < 1 || busy) return
      setBusy(true)
      const r = await dispatch(addProject({ name: name.trim(), desc: '', status: 'Planning', due: '', members: picked.map((id) => ({ id })) }))
      setBusy(false)
      if (r.meta.requestStatus !== 'fulfilled') {
        setNote(r.payload || 'Could not create the group.')
        return
      }
      await reload()
      pickChat(`project:${r.payload.id}`)
      onClose()
    }
    return (
      <Modal title="New chat" dark onClose={onClose}>
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-pj-soft p-1">
          {[
            ['direct', 'Direct message'],
            ['group', 'New group'],
          ].map(([id, l]) => (
            <button
              key={id}
              onClick={() => {
                setMode(id)
                setNote('')
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${mode === id ? gradBtn : 'text-pj-fg2 hover:bg-pj-soft2'}`}
            >
              {l}
            </button>
          ))}
        </div>
        {mode === 'direct' ? (
          <>
            {search}
            <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
              {(ch?.people || [])
                .filter((u) => !low || u.name.toLowerCase().includes(low))
                .map((u) => (
                  <li key={u.id}>
                    <button
                      onClick={() => {
                        pickChat(u.id)
                        onClose()
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-pj-soft2"
                    >
                      <Face name={u.name} src={team.find((t) => t.id === u.id)?.avatar} size={34} online={!!online[u.id]} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-pj-fg">{u.name}</span>
                        <span className="block truncate text-xs text-pj-dim">{u.title || 'Member'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              {ch && ch.people.length === 0 && (
                <li className="px-2 py-4 text-center text-xs text-pj-dim">
                  You can message people you share a project with. Add people to a project or group first.
                </li>
              )}
            </ul>
          </>
        ) : (
          <form onSubmit={start} className="flex flex-col gap-3">
            <Field label="Group name">
              <input autoFocus className={input} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Design Team" />
            </Field>
            <div>
              {search}
              <ul className="flex max-h-52 flex-col gap-0.5 overflow-y-auto">
                {people.map((u) =>
                  personRow(
                    u,
                    <input
                      type="checkbox"
                      checked={picked.includes(u.id)}
                      onChange={() => toggle(u.id)}
                      aria-label={`Add ${u.name}`}
                      className="h-4 w-4 accent-violet-600"
                    />
                  )
                )}
              </ul>
            </div>
            <p className="text-xs text-pj-dim">A group is a project team: it also appears in Projects, and members can see its tasks.</p>
            {note && <p className="text-xs text-red-500">{note}</p>}
            <button disabled={busy || !name.trim()} className={`${btn} w-full justify-center disabled:opacity-50`}>
              {busy ? 'Creating…' : `Create group${picked.length ? ` with ${picked.length}` : ''}`}
            </button>
          </form>
        )}
      </Modal>
    )
  }
  if (kind === 'members') {
    const remove = async (u) => {
      if (!(await confirmAsk(`${u.name} will no longer see this group chat.`, { title: 'Remove member?', confirmLabel: 'Remove' }))) return
      const next = await update({ members: (full.members || []).filter((m) => m.id !== u.id) })
      if (next?.projects.find((p) => p.id === project.id)?.members.some((m) => m.id === u.id))
        setNote(`${u.name} has tasks in this project, so they stay in the chat until those tasks are moved.`)
      else if (next) setNote(`${u.name} was removed.`)
    }
    const list = ch?.projects.find((p) => p.id === project.id)?.members || project.members
    return (
      <Modal title={`Group members (${list.length})`} dark onClose={onClose}>
        <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
          {list.map((m) => {
            const u = team.find((t) => t.id === m.id) || m
            const owner = full?.owner === m.id
            return personRow(
              u,
              owner ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-violet-500/15 px-2 py-0.5 text-xs font-medium text-violet-700 dark:text-violet-200">
                  <Crown size={12} />
                  Owner
                </span>
              ) : ctx.canManage && explicit.includes(m.id) ? (
                <button
                  onClick={() => remove(u)}
                  disabled={busy}
                  aria-label={`Remove ${m.name}`}
                  title="Remove"
                  className="grid h-8 w-8 place-items-center rounded-lg text-pj-dim hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50"
                >
                  <UserMinus size={15} />
                </button>
              ) : null
            )
          })}
        </ul>
        {note && <p className="mt-3 text-xs text-pj-mute">{note}</p>}
      </Modal>
    )
  }
  if (kind === 'add') {
    const have = new Set(project.members.map((m) => m.id))
    const add = async () => {
      if (!picked.length) return
      const next = await update({ members: [...(full.members || []), ...picked.map((id) => ({ id }))] })
      if (next) onClose()
    }
    return (
      <Modal title="Add members" dark onClose={onClose}>
        {search}
        <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
          {people
            .filter((u) => !have.has(u.id))
            .map((u) =>
              personRow(
                u,
                <input
                  type="checkbox"
                  checked={picked.includes(u.id)}
                  onChange={() => toggle(u.id)}
                  aria-label={`Add ${u.name}`}
                  className="h-4 w-4 accent-violet-600"
                />
              )
            )}
          {people.filter((u) => !have.has(u.id)).length === 0 && (
            <li className="px-2 py-4 text-center text-xs text-pj-dim">Everyone is already in this group.</li>
          )}
        </ul>
        {note && <p className="mt-2 text-xs text-red-500">{note}</p>}
        <button onClick={add} disabled={busy || !picked.length} className={`${btn} mt-3 w-full justify-center disabled:opacity-50`}>
          {busy ? 'Adding…' : `Add ${picked.length || ''} ${picked.length === 1 ? 'member' : 'members'}`}
        </button>
      </Modal>
    )
  }
  if (kind === 'edit') {
    const save = async (e) => {
      e.preventDefault()
      if (!name.trim() || busy) return
      const next = await update({ name: name.trim(), desc: desc.trim() })
      if (next) onClose()
    }
    return (
      <Modal title="Edit group" dark onClose={onClose}>
        <form onSubmit={save} className="flex flex-col gap-3">
          <Field label="Group name">
            <input autoFocus className={input} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Description">
            <textarea
              className={`${input} min-h-20 resize-y`}
              value={desc}
              maxLength={500}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="What is this group for?"
            />
          </Field>
          {note && <p className="text-xs text-red-500">{note}</p>}
          <button disabled={busy || !name.trim()} className={`${btn} w-full justify-center disabled:opacity-50`}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </form>
      </Modal>
    )
  }
  if (kind === 'settings') {
    const owner = full?.owner === me.id
    const leave = async () => {
      if (!(await confirmAsk('You will no longer see this group or its messages.', { title: 'Leave group?', confirmLabel: 'Leave' }))) return
      setBusy(true)
      const r = await dispatch(leaveProject({ id: project.id.slice('project:'.length), me: me.id }))
      setBusy(false)
      if (r.meta.requestStatus !== 'fulfilled') {
        setNote(r.payload || 'Could not leave the group.')
        return
      }
      await reload()
      pickChat('')
      onClose()
    }
    return (
      <Modal title="Group settings" dark onClose={onClose}>
        <div className="flex flex-col gap-2">
          {ctx.canManage && (
            <button onClick={() => ctx.setModal('edit')} className={actionBtn}>
              <Pencil size={15} />
              Edit name and description
            </button>
          )}
          <button
            onClick={() =>
              api
                .post('/chat/mute', { channel, muted: !project.muted })
                .then(() => {
                  setNote(project.muted ? 'Notifications on.' : 'Notifications muted.')
                  reload()
                })
                .catch(() => {})
            }
            className={actionBtn}
          >
            {project.muted ? (
              <>
                <Bell size={15} />
                Turn notifications on
              </>
            ) : (
              <>
                <BellOff size={15} />
                Mute notifications
              </>
            )}
          </button>
          {owner ? (
            <p className="rounded-xl bg-pj-soft px-3 py-2 text-xs text-pj-dim">
              You own this project, so you cannot leave it. Delete or hand it over from Projects.
            </p>
          ) : (
            <button onClick={leave} disabled={busy} className={`${actionBtn} !border-red-500/40 !text-red-500`}>
              <LogOut size={15} />
              Leave group
            </button>
          )}
          {note && <p className="text-xs text-pj-mute">{note}</p>}
        </div>
      </Modal>
    )
  }
  if (kind === 'share') {
    const send = async (p) => {
      const t = tasks.filter((x) => x.project === p.id)
      const done = t.filter((x) => x.col === 'Done').length
      await sendText(
        `📁 Shared project: ${p.name}\nStatus: ${p.status} · ${progressOf(tasks, p.id)}% done (${done}/${t.length} tasks)\n${window.location.origin}/projects/${p.id}`
      )
      onClose()
    }
    return (
      <Modal title="Share a project" dark onClose={onClose}>
        <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto">
          {projects.map((p) => (
            <li key={p.id}>
              <button onClick={() => send(p)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-pj-soft2">
                <GroupIcon id={`project:${p.id}`} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-pj-fg">{p.name}</span>
                  <span className="block text-xs text-pj-dim">
                    {p.status} · {progressOf(tasks, p.id)}% done
                  </span>
                </span>
                <Send size={14} className="shrink-0 text-pj-dim" />
              </button>
            </li>
          ))}
          {projects.length === 0 && <li className="px-2 py-4 text-center text-xs text-pj-dim">You have no projects to share yet.</li>}
        </ul>
        <p className="mt-3 text-xs text-pj-dim">
          A card with the project's status and a link is sent to {project ? 'the group' : partner?.name}. Only people in that project can open it.
        </p>
      </Modal>
    )
  }
  return null
}
