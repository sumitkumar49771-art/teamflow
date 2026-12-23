import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Download, FileText, Info, Pencil, Sparkles, Users } from 'lucide-react'
import { api } from '../api'
import { fmt } from '../ui'
import { fmtLong } from './projectParts'
import { EMPTY, kb, firstName, Face, GroupIcon, AiIcon } from './chatShared'

// ---- AI Help: any member can ask how to use TeamFlow (or anything else). Saved on the server, private to the person ----
export function SharedFiles({ channel }) {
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

export function AiInfo() {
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

export function GroupInfo({ project, full, canManage, online, me, face, onlineIn, setModal }) {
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

export function PersonInfo({ partner, u, isOnline, shared }) {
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
