import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Trash2, LogIn, UserPlus } from 'lucide-react'
import { ACCESS, COLS, useMe, setRole, removeMember, removeProject, removeTask, moveTask } from '../store'
import { Avatar, ask, inputCls, card, fmt, progressOf, statusTone, today, btn } from '../ui'
import { useApi } from './Performance'
import { TaskModal } from './Tasks'

const H = ({ title, sub }) => (
  <div className="mb-4">
    <h1 className="text-2xl font-bold">{title}</h1>
    <p className="text-sm text-slate-500">{sub}</p>
  </div>
)
const Del = ({ onClick }) => (
  <button
    aria-label="Delete"
    title="Delete"
    className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-500"
    onClick={onClick}
  >
    <Trash2 size={15} />
  </button>
)

export function AdminUsers() {
  const dispatch = useDispatch()
  const me = useMe()
  const team = useSelector((s) => s.team)
  const tasks = useSelector((s) => s.tasks)
  return (
    <>
      <H title="Users" sub={`${team.length} accounts. Members sign up on the User portal; admins use the Admin portal with the admin code.`} />
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500">
              <th className="pb-2">User</th>
              <th>Role</th>
              <th>Open tasks</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {team.map((m) => (
              <tr key={m.id} className="border-t border-slate-100">
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    <Avatar name={m.name} />
                    <div>
                      <p className="font-medium">
                        {m.name}
                        {m.id === me.id && ' (you)'}
                      </p>
                      <p className="text-xs text-slate-400">{m.email}</p>
                    </div>
                  </div>
                </td>
                <td>
                  <select
                    disabled={m.id === me.id}
                    className={`${inputCls} !w-auto !py-1 capitalize`}
                    value={m.access}
                    onChange={(e) => dispatch(setRole({ id: m.id, role: e.target.value }))}
                  >
                    {ACCESS.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </td>
                <td>{tasks.filter((t) => t.assignee === m.id && t.col !== 'Done').length}</td>
                <td>
                  {m.id !== me.id && (
                    <Del
                      onClick={async () =>
                        (await ask(`${m.name} will be removed. Their tasks become unassigned.`, { title: 'Remove user?', confirmLabel: 'Remove user' })) &&
                        dispatch(removeMember(m.id))
                      }
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function AdminProjects() {
  const dispatch = useDispatch()
  const projects = useSelector((s) => s.projects)
  const tasks = useSelector((s) => s.tasks)
  return (
    <>
      <H title="All projects" sub="Every project in the workspace." />
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500">
              <th className="pb-2">Project</th>
              <th>Owner</th>
              <th>Status</th>
              <th>Progress</th>
              <th>Due</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="py-2 font-medium">{p.name}</td>
                <td>{p.ownerName}</td>
                <td className={statusTone[p.status]}>{p.status}</td>
                <td>{progressOf(tasks, p.id)}%</td>
                <td>{fmt(p.due)}</td>
                <td>
                  <Del
                    onClick={async () =>
                      (await ask(`"${p.name}" with all of its tasks, automations and team chat will be permanently deleted.`, {
                        title: 'Delete project?',
                        confirmLabel: 'Delete project',
                      })) && dispatch(removeProject(p.id))
                    }
                  />
                </td>
              </tr>
            ))}
            {projects.length === 0 && (
              <tr>
                <td colSpan={6} className="py-3 text-slate-500">
                  No projects yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function AdminTasks() {
  const dispatch = useDispatch()
  const tasks = useSelector((s) => s.tasks)
  const projects = useSelector((s) => s.projects)
  const team = useSelector((s) => s.team)
  const [status, setStatus] = useState('All')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(100)
  const [modal, setModal] = useState(null)
  const list = tasks.filter((t) => (status === 'All' || t.col === status) && t.title.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <H title="All tasks" sub={`${list.length} of ${tasks.length} tasks`} />
      <div className="mb-3 flex flex-wrap gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="Search tasks…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${inputCls} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          {['All', ...COLS].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button type="button" className={`${btn} ml-auto`} onClick={() => setModal({})}>
          + New task
        </button>
      </div>
      <div className={`${card} overflow-x-auto`}>
        <table className="stack-table w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500">
              <th className="pb-2">Task</th>
              <th>Project</th>
              <th>Assignee</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Due</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((t) => (
              <tr key={t.id} className="border-t border-slate-100">
                <td data-label="Task" className="py-2 font-medium">
                  <button type="button" onClick={() => setModal(t)} className="text-left hover:text-indigo-600 hover:underline" title="Edit task">
                    {t.title}
                  </button>
                </td>
                <td data-label="Project">{projects.find((p) => p.id === t.project)?.name || '—'}</td>
                <td data-label="Assignee">{team.find((m) => m.id === t.assignee)?.name || '—'}</td>
                <td data-label="Priority">{t.priority}</td>
                <td data-label="Status">
                  <select className={`${inputCls} !w-auto !py-1`} value={t.col} onChange={(e) => dispatch(moveTask({ id: t.id, col: e.target.value }))}>
                    {COLS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </td>
                <td data-label="Due" className={t.col !== 'Done' && t.due && t.due < today() ? 'text-red-500' : ''}>
                  {fmt(t.due)}
                </td>
                <td data-label="Delete">
                  <Del
                    onClick={async () =>
                      (await ask(`"${t.title}" will be permanently deleted.`, { title: 'Delete task?', confirmLabel: 'Delete task' })) &&
                      dispatch(removeTask(t.id))
                    }
                  />
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr>
                <td colSpan={7} className="py-3 text-slate-500">
                  No tasks found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {list.length > limit && (
          <button type="button" onClick={() => setLimit(limit + 100)} className="mt-3 w-full rounded-lg py-2 text-sm text-indigo-600 hover:bg-slate-50">
            Show more ({list.length - limit})
          </button>
        )}
      </div>
      {modal && <TaskModal task={modal} onClose={() => setModal(null)} />}
    </>
  )
}

// who signed in, on which day, at what time, from which browser (newest first; the server keeps 90 days)
export function AdminLogins() {
  const team = useSelector((s) => s.team)
  const [user, setUser] = useState('')
  const data = useApi(`/users/logins${user ? `?user=${user}` : ''}`, [user], 20000)
  const rows = data?.logins
  const day = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const time = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const todays = (rows || []).filter((l) => new Date(l.at).toDateString() === new Date().toDateString())
  return (
    <>
      <H title="Login history" sub="Who signed in, on which day and at what time. Records are kept for 90 days." />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <select className={`${inputCls} !w-auto`} value={user} onChange={(e) => setUser(e.target.value)} aria-label="Filter by user">
          <option value="">All users</option>
          {team.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.email})
            </option>
          ))}
        </select>
        {rows && (
          <p className="text-xs text-slate-500">
            Today: <b className="text-slate-700">{todays.length}</b> sign-ins by <b className="text-slate-700">{new Set(todays.map((l) => l.user)).size}</b>{' '}
            {new Set(todays.map((l) => l.user)).size === 1 ? 'person' : 'people'}
          </p>
        )}
      </div>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-500">
              <th className="pb-2">User</th>
              <th>Role</th>
              <th>Event</th>
              <th>Date</th>
              <th>Time</th>
              <th>Device</th>
            </tr>
          </thead>
          <tbody>
            {rows?.map((l) => (
              <tr key={l.id} className="border-t border-slate-100">
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    <Avatar name={l.name || '?'} />
                    <div>
                      <p className="font-medium">{l.name}</p>
                      <p className="text-xs text-slate-400">{l.email}</p>
                    </div>
                  </div>
                </td>
                <td>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${l.role === 'admin' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {l.role}
                  </span>
                </td>
                <td>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                    {l.kind === 'signup' ? (
                      <>
                        <UserPlus size={13} className="text-emerald-500" /> Sign up
                      </>
                    ) : (
                      <>
                        <LogIn size={13} className="text-indigo-500" /> Login
                      </>
                    )}
                  </span>
                </td>
                <td className="whitespace-nowrap">{day(l.at)}</td>
                <td className="whitespace-nowrap font-medium">{time(l.at)}</td>
                <td className="text-xs text-slate-500">
                  <p>{l.device || 'Unknown'}</p>
                  {l.ip && <p className="text-slate-400">{l.ip}</p>}
                </td>
              </tr>
            ))}
            {!rows && (
              <tr>
                <td colSpan={6} className="py-3 text-slate-400">
                  Loading…
                </td>
              </tr>
            )}
            {rows?.length === 0 && (
              <tr>
                <td colSpan={6} className="py-3 text-slate-500">
                  No sign-ins recorded yet. New logins will show up here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
