import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Bell, BellOff, Download, FileText, Mic, Plus, Search, Trash2, X } from 'lucide-react'
import { api } from '../api'
import { useMe } from '../store'
import { Avatar, ask, btn, btn2, card, clock, fmt, inputCls } from '../ui'
import { ChatBox } from './Chat'

const dmKey = (a, b) => [a, b].sort().join('_')
const kb = (n = 0) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const isToday = (d) => new Date(d).toDateString() === new Date().toDateString()
const when = (d) => (d ? (isToday(d) ? clock(d) : fmt(d)) : '')
const Dot = ({ on }) => (
  <i
    title={on ? 'Online' : 'Offline'}
    className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}
  />
)

// one place for the admin to read every group and 1:1 chat, message people, manage teams and look through shared files
export default function AdminChat() {
  const me = useMe()
  const [sp] = useSearchParams()
  const online = useSelector((s) => s.online)
  const msgCount = useSelector((s) => Object.values(s.chat).reduce((n, l) => n + l.length, 0))
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('all')
  const [q, setQ] = useState('')
  const [hits, setHits] = useState([])
  const [sel, setSel] = useState(null)
  const [extra, setExtra] = useState(null) // extra = a 1:1 chat the admin just started
  const [view, setView] = useState('chats')
  const [panel, setPanel] = useState('members')
  const [files, setFiles] = useState([])
  const [kind, setKind] = useState('')
  const [picking, setPicking] = useState(false)
  const [err, setErr] = useState('')

  const load = useCallback(
    () =>
      api
        .get('/chat/admin/conversations')
        .then(({ data: d }) => setData(d))
        .catch(() => setData({ groups: [], direct: [], users: [] })),
    []
  )
  useEffect(() => {
    const t = setTimeout(load, 300)
    return () => clearTimeout(t)
  }, [load, msgCount])
  useEffect(() => {
    window.addEventListener('chat-read', load)
    return () => window.removeEventListener('chat-read', load)
  }, [load])

  const items = useMemo(() => {
    if (!data) return []
    const g = data.groups.map((x) => ({ key: `project:${x.id}`, kind: 'group', title: x.name, ...x }))
    const d = data.direct.map((x) => ({ key: x.channel, kind: 'direct', ...x }))
    return [...g, ...d].sort((a, b) => new Date(b.last?.at || 0) - new Date(a.last?.at || 0))
  }, [data])
  const nameOf = (key) => items.find((i) => i.key === key)?.title || 'Chat'
  const needle = q.trim().toLowerCase()
  const shown = items.filter(
    (i) =>
      (tab === 'all' || (tab === 'direct') === (i.kind === 'direct')) &&
      (!needle || i.title.toLowerCase().includes(needle) || (i.members || i.people || []).some((m) => m.name.toLowerCase().includes(needle)))
  )
  const unreadTotal = items.filter((i) => !i.muted).reduce((n, i) => n + i.unread, 0)
  const cur = items.find((i) => i.key === sel) || (extra?.key === sel ? extra : null)
  const readOnly = cur?.kind === 'direct' && !cur.mine

  const openUser = useCallback(
    (u) => {
      const key = dmKey(me.id, u.id)
      setExtra({
        key,
        kind: 'direct',
        title: u.name,
        mine: true,
        with: u.id,
        people: [
          { id: me.id, name: me.name },
          { id: u.id, name: u.name },
        ],
        last: null,
        unread: 0,
        muted: false,
      })
      setSel(key)
      setView('chats')
      setPicking(false)
      setQ('')
    },
    [me.id, me.name]
  )
  const withId = sp.get('with') // a notification from a member opens their chat with the admin
  const opened = useRef(null) // open it once, not again every time the list refreshes
  useEffect(() => {
    const u = withId && opened.current !== withId && data?.users.find((x) => x.id === withId)
    if (u) {
      opened.current = withId
      openUser(u)
    }
  }, [withId, data, openUser])

  // search messages (debounced); chats and people are filtered above as you type
  useEffect(() => {
    if (needle.length < 2) {
      setHits([])
      return undefined
    }
    const t = setTimeout(
      () =>
        api
          .get('/chat/admin/search', { params: { q: needle } })
          .then(({ data: d }) => setHits(d.results))
          .catch(() => setHits([])),
      300
    )
    return () => clearTimeout(t)
  }, [needle])
  // shared files: for the open chat, or across everything
  useEffect(() => {
    const scoped = view === 'chats' && panel === 'files' && cur
    if (!scoped && view !== 'files') return
    api
      .get('/chat/admin/files', { params: { channel: scoped ? cur.key : undefined, kind: view === 'files' ? kind || undefined : undefined } })
      .then(({ data: d }) => setFiles(d.files))
      .catch(() => setFiles([]))
  }, [view, panel, cur?.key, kind]) // eslint-disable-line react-hooks/exhaustive-deps

  const fail = (e) => setErr(e?.response?.data?.message || 'Something went wrong')
  const setMembers = (g, ids) => api.patch(`/projects/${g.id}`, { members: ids }).then(load).catch(fail)
  const mute = () => api.post('/chat/mute', { channel: cur.key, muted: !cur.muted }).then(load).catch(fail)
  const wipe = async () =>
    (await ask(`All messages and files in "${cur.title}" will be deleted. The project itself stays. This cannot be undone.`, {
      title: 'Clear this chat?',
      confirmLabel: 'Delete everything',
    })) &&
    api
      .delete(`/chat/admin/groups/${cur.id}`)
      .then(() => {
        setSel(null)
        load()
      })
      .catch(fail)

  const FileRow = ({ f, chat }) => (
    <a
      href={f.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 rounded-lg border border-slate-100 p-2 text-xs hover:bg-slate-50"
    >
      {f.kind === 'image' ? (
        <img src={f.url} alt="" loading="lazy" className="h-10 w-10 rounded object-cover" />
      ) : (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded bg-slate-100 text-slate-500">
          {f.kind === 'audio' ? <Mic size={16} /> : <FileText size={16} />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{f.kind === 'audio' ? 'Voice message' : f.name}</span>
        <span className="block truncate text-slate-400">
          {f.sender} · {fmt(f.createdAt)}
          {chat ? ` · ${nameOf(f.channel)}` : ''} · {kb(f.size)}
        </span>
      </span>
      <Download size={14} className="shrink-0 text-slate-400" />
    </a>
  )

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Chat</h1>
        {unreadTotal > 0 && <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs text-white">{unreadTotal} unread</span>}
        <div className="ml-auto flex gap-2">
          <button onClick={() => setView('chats')} className={view === 'chats' ? btn : btn2}>
            Chats
          </button>
          <button onClick={() => setView('files')} className={view === 'files' ? btn : btn2}>
            All files
          </button>
        </div>
      </div>
      {err && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {err}{' '}
          <button className="ml-2 underline" onClick={() => setErr('')}>
            OK
          </button>
        </p>
      )}

      {view === 'files' ? (
        <div className={card}>
          <div className="mb-3 flex flex-wrap gap-2">
            {[
              ['', 'All'],
              ['image', 'Photos'],
              ['file', 'Documents'],
              ['audio', 'Voice'],
            ].map(([k, l]) => (
              <button key={k} onClick={() => setKind(k)} className={kind === k ? btn : btn2}>
                {l}
              </button>
            ))}
          </div>
          {files.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">No shared files yet.</p>
          ) : (
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {files.map((f) => (
                <FileRow key={f.id} f={f} chat />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className={`${card} flex max-h-[40rem] flex-col`}>
            <div className="relative mb-2">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people, groups, messages" className={`${inputCls} pl-8`} />
            </div>
            <div className="mb-2 flex items-center gap-1">
              {[
                ['all', 'All'],
                ['direct', 'Direct'],
                ['groups', 'Groups'],
              ].map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => setTab(k)}
                  className={`rounded-full px-3 py-1 text-xs ${tab === k ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  {l}
                </button>
              ))}
              <button
                onClick={() => setPicking((p) => !p)}
                className="ml-auto inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-50"
              >
                <Plus size={12} />
                New message
              </button>
            </div>
            {picking && (
              <select
                autoFocus
                className={`${inputCls} mb-2`}
                value=""
                onChange={(e) => {
                  const u = data.users.find((x) => x.id === e.target.value)
                  if (u) openUser(u)
                }}
              >
                <option value="">Choose a member…</option>
                {data.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {!data && <p className="py-8 text-center text-xs text-slate-400">Loading…</p>}
              {data && shown.length === 0 && <p className="py-8 text-center text-xs text-slate-400">No chats match.</p>}
              {shown.map((i) => (
                <button
                  key={i.key}
                  onClick={() => {
                    setSel(i.key)
                    setPanel('members')
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left ${sel === i.key ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}
                >
                  <span className="relative shrink-0">
                    <Avatar name={i.kind === 'group' ? `# ${i.title}` : i.title} size={34} />
                    {i.kind === 'direct' && i.with && (
                      <span className="absolute -bottom-0.5 -right-0.5">
                        <Dot on={!!online[i.with]} />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1">
                      <span className={`truncate text-sm ${i.unread && !i.muted ? 'font-semibold' : ''}`}>{i.title}</span>
                      {i.muted && <BellOff size={11} className="shrink-0 text-slate-400" />}
                      <span className="ml-auto shrink-0 text-[10px] text-slate-400">{when(i.last?.at)}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="truncate text-xs text-slate-400">
                        {i.last ? `${i.last.sender.split(' ')[0]}: ${i.last.text}` : i.kind === 'group' ? `${i.members.length} members` : 'No messages yet'}
                      </span>
                      {i.unread > 0 && (
                        <span className={`ml-auto shrink-0 rounded-full px-1.5 text-[10px] text-white ${i.muted ? 'bg-slate-400' : 'bg-red-500'}`}>
                          {i.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              ))}
              {hits.length > 0 && (
                <>
                  <p className="px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Messages</p>
                  {hits.map((h) => (
                    <button
                      key={h.id}
                      onClick={() => {
                        setSel(h.channel)
                        setPanel('members')
                      }}
                      className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-slate-50"
                    >
                      <span className="block truncate text-xs text-slate-700">{h.text}</span>
                      <span className="block truncate text-[10px] text-slate-400">
                        {h.sender} · {nameOf(h.channel)} · {fmt(h.createdAt)}
                      </span>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>

          {!cur ? (
            <div className={`${card} grid min-h-[20rem] place-items-center text-sm text-slate-400`}>Pick a chat on the left, or start a new message.</div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
              <div key={cur.key} className={`${card} min-w-0 pane-in`}>
                <div className="mb-3 flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate font-semibold">
                      {cur.kind === 'group' ? `# ${cur.title}` : cur.title}
                      {cur.kind === 'direct' && cur.with && (
                        <span className={`text-xs font-normal ${online[cur.with] ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {online[cur.with] ? 'Online' : 'Offline'}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {cur.kind === 'group'
                        ? `Group chat · ${cur.members.filter((m) => online[m.id]).length} of ${cur.members.length} online`
                        : readOnly
                          ? 'Private chat between members (read-only)'
                          : 'Direct message'}
                    </p>
                  </div>
                  {cur.last !== null && (
                    <button
                      onClick={mute}
                      title={cur.muted ? 'Unmute' : 'Mute notifications'}
                      aria-label={cur.muted ? 'Unmute' : 'Mute notifications'}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                    >
                      {cur.muted ? <BellOff size={15} /> : <Bell size={15} />}
                    </button>
                  )}
                  <button onClick={() => setPanel(panel === 'files' ? 'members' : 'files')} className={panel === 'files' ? btn : btn2}>
                    <FileText size={14} />
                    Files
                  </button>
                  {cur.kind === 'group' && (
                    <button
                      onClick={wipe}
                      title="Delete this group's chat"
                      className="grid h-8 w-8 place-items-center rounded-lg border border-red-200 text-red-500 hover:bg-red-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <ChatBox
                  key={cur.key}
                  channel={cur.key}
                  height="h-[26rem]"
                  others={cur.kind === 'group' ? Math.max(1, cur.members.length) : 1}
                  readOnly={readOnly}
                  members={cur.kind === 'group' ? cur.members : []}
                />
              </div>

              <div className={`${card} max-h-[36rem] overflow-y-auto`}>
                {panel === 'files' ? (
                  <>
                    <p className="mb-2 font-semibold">Shared files</p>
                    {files.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">Nothing shared in this chat yet.</p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {files.map((f) => (
                          <FileRow key={f.id} f={f} />
                        ))}
                      </div>
                    )}
                  </>
                ) : cur.kind === 'group' ? (
                  <>
                    <p className="mb-2 font-semibold">Members ({cur.members.length})</p>
                    <div className="flex flex-col gap-1.5">
                      {cur.members.map((m) => {
                        const removable = cur.explicit.includes(m.id)
                        return (
                          <div key={m.id} className="flex items-center gap-2 text-sm">
                            <span className="relative">
                              <Avatar name={m.name} size={26} />
                              <span className="absolute -bottom-0.5 -right-0.5">
                                <Dot on={!!online[m.id]} />
                              </span>
                            </span>
                            <span className="min-w-0 flex-1 truncate">
                              {m.name}
                              <span className="block text-[10px] text-slate-400">
                                {m.id === cur.owner ? 'Owner' : removable ? 'Member' : 'Has a task here'}
                              </span>
                            </span>
                            <button onClick={() => openUser({ id: m.id, name: m.name })} className="text-[11px] text-indigo-600 hover:underline">
                              Message
                            </button>
                            {removable && (
                              <button
                                onClick={async () =>
                                  (await ask(`${m.name} will no longer see this chat.`, { title: `Remove ${m.name}?`, confirmLabel: 'Remove' })) &&
                                  setMembers(
                                    cur,
                                    cur.explicit.filter((x) => x !== m.id)
                                  )
                                }
                                aria-label={`Remove ${m.name}`}
                                className="text-slate-400 hover:text-red-500"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    <select className={`${inputCls} mt-3`} value="" onChange={(e) => e.target.value && setMembers(cur, [...cur.explicit, e.target.value])}>
                      <option value="">+ Add a member…</option>
                      {data.users
                        .filter((u) => !cur.members.some((m) => m.id === u.id))
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.email})
                          </option>
                        ))}
                    </select>
                    <p className="mt-2 text-[11px] text-slate-400">
                      Members added here can chat in this project. People who only have a task keep access until the task moves.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mb-2 font-semibold">People</p>
                    {cur.people.map((p) => (
                      <div key={p.id} className="flex items-center gap-2 py-1 text-sm">
                        <span className="relative">
                          <Avatar name={p.name} size={26} />
                          {p.id !== me.id && (
                            <span className="absolute -bottom-0.5 -right-0.5">
                              <Dot on={!!online[p.id]} />
                            </span>
                          )}
                        </span>
                        {p.name}
                        {p.id === me.id && <span className="text-xs text-slate-400">(you)</span>}
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}
