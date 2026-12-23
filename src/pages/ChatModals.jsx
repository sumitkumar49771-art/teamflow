import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { Bell, BellOff, Crown, LogOut, Pencil, Send, UserMinus } from 'lucide-react'
import { addProject, updateProject, leaveProject } from '../store'
import { api } from '../api'
import { Field, Modal, ask as confirmAsk, btn, progressOf } from '../ui'
import { dkInput } from './projectParts'
import { actionBtn, gradBtn, Face, GroupIcon } from './chatShared'

// ---- dialogs (all share one component so the page stays readable) ----------
export function ChatModals({ kind, onClose, ctx }) {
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
