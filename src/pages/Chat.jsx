import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Bell, BellOff, ChevronLeft, FolderKanban, Hash, Info, Search, Settings, SquarePen, UserPlus, X } from 'lucide-react'
import { useMe, sendMessage, markRead } from '../store'
import { api } from '../api'
import { HelpChat } from './HelpChat'
import { firstName, dmKey, when, box, ghostBtn, actionBtn, gradBtn, Face, GroupIcon, AiIcon } from './chatShared'
import { ChatBox } from './ChatBox'
import { ChatModals } from './ChatModals'
import { SharedFiles, AiInfo, GroupInfo, PersonInfo } from './ChatPanels'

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

export { ChatBox, HelpChat }
