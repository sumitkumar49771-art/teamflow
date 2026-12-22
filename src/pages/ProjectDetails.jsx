import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Users,
  Plus,
  Calendar,
  CheckSquare,
  FileText,
  GitCommitHorizontal,
  Activity,
  Crown,
  ExternalLink,
  MessageSquare,
  Paperclip,
  Flag,
  CircleCheck,
  Rocket,
  FolderX,
  UserMinus,
} from 'lucide-react'
import { COLS, moveTask, removeProject, removeTask, updateProject, useMe } from '../store'
import { api } from '../api'
import { Avatar, Skeleton, PageLoader, ask, btn, fmt, progressOf, today } from '../ui'
import { TaskModal } from './Tasks'
import {
  ProjectModal,
  MembersModal,
  ProjectIcon,
  StatusPill,
  Meter,
  Empty,
  panelCls,
  btnDark,
  colorOf,
  fmtLong,
  canManage,
  isOverdue,
  ago,
  everyone,
} from './projectParts'

const prioTone = {
  High: 'bg-red-500/15 text-red-600 dark:text-red-400',
  Medium: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  Low: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
}
const colTone = {
  'To Do': 'text-pj-mute',
  'In Progress': 'text-sky-600 dark:text-sky-400',
  Review: 'text-purple-600 dark:text-purple-400',
  Done: 'text-emerald-600 dark:text-emerald-400',
}
const panel = panelCls
const TABS = [
  ['tasks', 'Tasks', CheckSquare],
  ['members', 'Members', Users],
  ['files', 'Files', FileText],
  ['timeline', 'Timeline', GitCommitHorizontal],
  ['activity', 'Activity', Activity],
]

// loads one GET endpoint when a tab opens
function useLoad(url, params) {
  const [state, setState] = useState({ data: null, error: false })
  const key = JSON.stringify(params || {})
  useEffect(() => {
    let live = true
    api
      .get(url, { params: JSON.parse(key) })
      .then((r) => live && setState({ data: r.data, error: false }))
      .catch(() => live && setState({ data: null, error: true }))
    return () => {
      live = false
    }
  }, [url, key])
  return state
}
const Loading = () => (
  <div className="flex flex-col gap-2">
    {[0, 1, 2].map((i) => (
      <Skeleton key={i} className="h-12" />
    ))}
  </div>
)
const Failed = () => <p className="py-8 text-center text-sm text-pj-dim">Could not load this. Please try again in a moment.</p>

// ---------------- Tasks ----------------
function Tasks({ project, list, mayManage }) {
  const dispatch = useDispatch()
  const team = useSelector((s) => s.team)
  const [col, setCol] = useState('All')
  const [modal, setModal] = useState(null)
  const shown = list.filter((t) => col === 'All' || t.col === col)
  const who = (id) => team.find((u) => u.id === id)?.name
  return (
    <section className={panel}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {['All', ...COLS].map((c) => (
            <button
              key={c}
              onClick={() => setCol(c)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${col === c ? 'bg-indigo-600 text-white' : 'bg-pj-soft2 text-pj-mute hover:bg-pj-soft2'}`}
            >
              {c} ({c === 'All' ? list.length : list.filter((t) => t.col === c).length})
            </button>
          ))}
        </div>
        <button className={`${btn} ml-auto`} onClick={() => setModal({ project: project.id })}>
          <Plus size={15} /> Add Task
        </button>
      </div>
      {shown.length === 0 && (
        <Empty
          icon={CheckSquare}
          title={list.length ? `No ${col} tasks` : 'No tasks yet'}
          text={list.length ? 'Pick another status.' : 'Add the first task for this project.'}
        />
      )}
      <ul className="divide-y divide-pj-hair">
        {shown.map((t) => {
          const late = t.due && t.due < today() && t.col !== 'Done'
          return (
            <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
              {t.col === 'Done' ? (
                <CircleCheck size={18} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <span className="h-[18px] w-[18px] shrink-0 rounded-full border-2 border-slate-500" />
              )}
              <span className={`min-w-0 flex-1 basis-40 truncate text-sm font-medium ${t.col === 'Done' ? 'text-pj-dim line-through' : ''}`}>{t.title}</span>
              <span className={`rounded px-1.5 py-px text-[10px] font-medium ${prioTone[t.priority]}`}>{t.priority}</span>
              <span className="flex w-28 items-center gap-1.5 text-xs text-pj-dim">
                {t.assignee ? (
                  <>
                    <Avatar name={who(t.assignee) || '?'} size={20} />
                    <span className="truncate">{who(t.assignee) || 'Member'}</span>
                  </>
                ) : (
                  'Unassigned'
                )}
              </span>
              <span className={`flex w-16 items-center gap-1 text-xs ${late ? 'font-medium text-red-600 dark:text-red-400' : 'text-pj-dim'}`}>
                <Calendar size={11} />
                {t.due ? fmt(t.due) : '—'}
              </span>
              <select
                aria-label={`Status of ${t.title}`}
                value={t.col}
                onChange={(e) => dispatch(moveTask({ id: t.id, col: e.target.value }))}
                className={`rounded-lg border border-pj-hair bg-pj-field px-2 py-1 text-xs font-medium ${colTone[t.col]}`}
              >
                {COLS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <span className="flex gap-1 text-pj-dim">
                <button
                  onClick={() => setModal(t)}
                  aria-label={`Edit ${t.title}`}
                  className="grid h-7 w-7 place-items-center rounded-md hover:bg-indigo-500/20 hover:text-pj-link"
                >
                  <Pencil size={14} />
                </button>
                {mayManage && (
                  <button
                    onClick={async () =>
                      (await ask(`"${t.title}" will be permanently deleted.`, { title: 'Delete task?', confirmLabel: 'Delete task' })) &&
                      dispatch(removeTask(t.id))
                    }
                    aria-label={`Delete ${t.title}`}
                    className="grid h-7 w-7 place-items-center rounded-md hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      {modal && <TaskModal task={modal} onClose={() => setModal(null)} />}
    </section>
  )
}

// ---------------- Members ----------------
function Members({ project, list, mayManage, onManage }) {
  const dispatch = useDispatch()
  const team = useSelector((s) => s.team)
  const online = useSelector((s) => s.online)
  const people = everyone(project)
  const drop = async (m) =>
    (await ask(`${m.name} will lose access to "${project.name}" and its chat. Their tasks stay in the project.`, {
      title: 'Remove member?',
      confirmLabel: 'Remove',
    })) && dispatch(updateProject({ ...project, members: project.members.filter((x) => x.id !== m.id) }))
  return (
    <section className={panel}>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-pj-dim">
          {people.length} {people.length === 1 ? 'person' : 'people'} on this project
        </p>
        {mayManage && (
          <button className={btn} onClick={onManage}>
            <Users size={15} /> Manage Members
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {people.map((m) => {
          const u = team.find((x) => x.id === m.id)
          const mine = list.filter((t) => t.assignee === m.id)
          const done = mine.filter((t) => t.col === 'Done').length
          const owner = m.id === project.owner
          return (
            <div key={m.id} className="flex items-center gap-3 rounded-xl border border-pj-hair bg-pj-soft p-3">
              <span className="relative">
                <Avatar name={m.name} size={40} />
                {online[m.id] && <i title="Online" className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-pj-card" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                  {m.name}
                  {owner && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-px text-[10px] font-semibold text-amber-600">
                      <Crown size={10} /> Owner
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-pj-dim">{u?.role || 'Member'}</p>
                <p className="text-[11px] text-pj-dim">
                  {mine.length} {mine.length === 1 ? 'task' : 'tasks'} · {done} done
                </p>
              </div>
              {mayManage && !owner && (
                <button
                  onClick={() => drop(m)}
                  aria-label={`Remove ${m.name}`}
                  title="Remove from project"
                  className="grid h-8 w-8 place-items-center rounded-lg text-pj-dim hover:bg-red-500/15 hover:text-red-400"
                >
                  <UserMinus size={15} />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ---------------- Files ----------------
const size = (b) => (!b ? '' : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`)
function Files({ id }) {
  const { data, error } = useLoad(`/projects/${id}/files`)
  return (
    <section className={panel}>
      <p className="mb-3 text-sm text-pj-dim">Files attached to tasks and shared in the team chat.</p>
      {error ? (
        <Failed />
      ) : !data ? (
        <Loading />
      ) : data.files.length === 0 ? (
        <Empty icon={Paperclip} title="No files yet" text="Attach a file to a task or share one in the project chat and it will show up here." />
      ) : (
        <ul className="divide-y divide-pj-hair">
          {data.files.map((f, i) => (
            <li key={`${f.url}-${i}`} className="flex items-center gap-3 py-2.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-indigo-500/20 text-pj-link">
                {f.source === 'chat' ? <MessageSquare size={18} /> : <FileText size={18} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.name}</p>
                <p className="truncate text-xs text-pj-dim">
                  {f.source === 'task' ? `Task: ${f.where}` : 'Team chat'}
                  {f.by && ` · ${f.by}`}
                  {f.size ? ` · ${size(f.size)}` : ''} · {ago(f.at)}
                </p>
              </div>
              <a href={f.url} target="_blank" rel="noopener noreferrer" className={btnDark}>
                Open <ExternalLink size={13} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// ---------------- Timeline ----------------
function Timeline({ project, list }) {
  const t0 = today()
  const events = useMemo(() => {
    const ev = []
    if (project.created)
      ev.push({
        d: project.created.slice(0, 10),
        icon: Rocket,
        tone: 'bg-indigo-500',
        title: 'Project created',
        sub: project.ownerName && `by ${project.ownerName}`,
      })
    list.forEach((t) => {
      if (t.col === 'Done' && t.doneAt) ev.push({ d: t.doneAt, icon: CircleCheck, tone: 'bg-emerald-500', title: `Completed: ${t.title}` })
      else if (t.col !== 'Done' && t.due)
        ev.push({
          d: t.due,
          icon: CheckSquare,
          tone: t.due < t0 ? 'bg-red-500' : 'bg-sky-500',
          title: `${t.due < t0 ? 'Overdue' : 'Due'}: ${t.title}`,
          sub: t.col,
        })
    })
    if (project.due) ev.push({ d: project.due, icon: Flag, tone: isOverdue(project) ? 'bg-red-500' : 'bg-amber-500', title: 'Project deadline' })
    ev.push({ d: t0, now: true })
    return ev.sort((a, b) => a.d.localeCompare(b.d) || (a.now ? 1 : 0) - (b.now ? 1 : 0))
  }, [project, list, t0])
  return (
    <section className={panel}>
      <ol className="relative ml-3 border-l-2 border-pj-hair pl-6">
        {events.map((e, i) =>
          e.now ? (
            <li key="now" className="relative -ml-6 mb-4 flex items-center gap-2">
              <span className="h-px flex-1 bg-indigo-300" />
              <span className="rounded-full bg-indigo-600 px-3 py-0.5 text-[11px] font-semibold text-white">Today · {fmt(t0)}</span>
              <span className="h-px flex-1 bg-indigo-300" />
            </li>
          ) : (
            <li key={i} className="relative mb-4 last:mb-0">
              <span className={`absolute -left-[42px] grid h-7 w-7 place-items-center rounded-full text-white ring-4 ring-pj-card ${e.tone}`}>
                <e.icon size={14} />
              </span>
              <p className="text-sm font-medium">{e.title}</p>
              <p className="text-xs text-pj-dim">
                {fmt(e.d)}, {e.d.slice(0, 4)}
                {e.sub ? ` · ${e.sub}` : ''}
              </p>
            </li>
          )
        )}
      </ol>
    </section>
  )
}

// ---------------- Activity ----------------
function ActivityTab({ id }) {
  const { data, error } = useLoad('/audit', { project: id, days: 365, limit: 30 })
  return (
    <section className={panel}>
      {error ? (
        <Failed />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {data.scope?.level === 'employee' && (
            <p className="mb-3 rounded-lg bg-pj-soft px-3 py-2 text-xs text-pj-dim">
              You see your own actions here. The project owner and admins see everyone&apos;s.
            </p>
          )}
          {data.rows.length === 0 ? (
            <Empty icon={Activity} title="No activity yet" text="Changes to this project and its tasks will be listed here." />
          ) : (
            <ul className="flex flex-col gap-3.5">
              {data.rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3">
                  <Avatar name={r.user} size={32} />
                  <div className="min-w-0 flex-1 text-sm">
                    <p>
                      <b className="font-semibold">{r.user}</b> <span className="text-pj-mute">{r.action.toLowerCase()}</span>
                      {r.details && <span className="text-pj-dim"> · {r.details}</span>}
                    </p>
                    {r.changes.map((c) => (
                      <p key={c.field} className="text-xs text-pj-dim">
                        {c.field}: {c.from || '—'} → {c.to || '—'}
                      </p>
                    ))}
                  </div>
                  <span className="shrink-0 text-[11px] text-pj-dim">{ago(r.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

// ---------------- the page ----------------
export default function ProjectDetails() {
  const { id } = useParams()
  const nav = useNavigate()
  const dispatch = useDispatch()
  const me = useMe()
  const [sp, setSp] = useSearchParams()
  const project = useSelector((s) => s.projects.find((p) => p.id === id))
  const tasks = useSelector((s) => s.tasks)
  const [modal, setModal] = useState(null)
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    if (project) document.title = `${project.name} · TeamFlow`
  }, [project])

  if (!project)
    return waited ? (
      <Empty icon={FolderX} title="Project not found" text="It may have been deleted, or you do not have access to it.">
        <Link to="/projects" className={btn}>
          <ArrowLeft size={15} /> Back to projects
        </Link>
      </Empty>
    ) : (
      <PageLoader />
    )

  const list = tasks.filter((t) => t.project === project.id)
  const pr = progressOf(tasks, project.id)
  const mayManage = canManage(project, me)
  const over = isOverdue(project)
  const tab = TABS.some(([k]) => k === sp.get('tab')) ? sp.get('tab') : 'tasks'
  const lateTasks = list.filter((t) => t.due && t.due < today() && t.col !== 'Done').length
  const remove = async () => {
    if (
      await ask(`"${project.name}" with all of its tasks, automations and team chat will be permanently deleted.`, {
        title: 'Delete project?',
        confirmLabel: 'Delete project',
      })
    ) {
      await dispatch(removeProject(project.id))
      nav('/projects')
    }
  }
  const stats = [
    ['Tasks', list.length, 'text-pj-fg'],
    ['In progress', list.filter((t) => t.col === 'In Progress' || t.col === 'Review').length, 'text-sky-600 dark:text-sky-400'],
    ['Done', list.filter((t) => t.col === 'Done').length, 'text-emerald-600 dark:text-emerald-400'],
    ['Overdue', lateTasks, lateTasks ? 'text-red-600 dark:text-red-400' : 'text-pj-fg'],
    ['Members', everyone(project).length, 'text-pj-link'],
  ]

  return (
    <div className="pj-page">
      <Link to="/projects" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-pj-dim hover:text-pj-link">
        <ArrowLeft size={15} /> All projects
      </Link>

      <section className={`${panel} mb-4`}>
        <div className="flex flex-wrap items-start gap-4">
          <ProjectIcon p={project} size={56} />
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-bold text-pj-fg">{project.name}</h1>
              <StatusPill status={project.status} />
            </div>
            <p className="mt-1 text-sm text-pj-dim">{project.desc || 'No description'}</p>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-pj-dim">
              <span className="flex items-center gap-1.5">
                <Crown size={13} className="text-amber-500" />
                Owner: {project.ownerName || '—'}
              </span>
              <span className={`flex items-center gap-1.5 ${over ? 'font-medium text-red-600 dark:text-red-400' : ''}`}>
                <Calendar size={13} />
                Deadline: {project.due ? fmtLong(project.due) : 'not set'}
                {over && ' · overdue'}
              </span>
            </div>
          </div>
          {mayManage && (
            <div className="flex flex-wrap gap-2">
              <button className={btnDark} onClick={() => setModal('edit')}>
                <Pencil size={14} /> Edit
              </button>
              <button className={btnDark} onClick={() => setModal('members')}>
                <Users size={14} /> Members
              </button>
              <button className={`${btnDark} !text-red-600 dark:text-red-400 hover:!bg-red-500/15`} onClick={remove}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          )}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Meter
            value={pr}
            color={pr === 100 ? 'linear-gradient(90deg,#10b981,#34d399)' : `linear-gradient(90deg,${colorOf(project.id)[0]},${colorOf(project.id)[1]})`}
          />
          <span className="text-sm font-bold">{pr}%</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {stats.map(([l, v, c]) => (
            <div key={l} className="rounded-xl bg-pj-soft px-3 py-2 text-center">
              <b className={`block text-xl ${c}`}>{v}</b>
              <span className="text-[11px] text-pj-dim">{l}</span>
            </div>
          ))}
        </div>
      </section>

      <div role="tablist" aria-label="Project sections" className="mb-4 flex gap-1 overflow-x-auto border-b border-pj-hair">
        {TABS.map(([k, label, Icon]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setSp(k === 'tasks' ? {} : { tab: k }, { replace: true })}
            className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm font-medium ${tab === k ? 'border-violet-500 text-violet-600 dark:text-violet-300' : 'border-transparent text-pj-dim hover:text-pj-fg'}`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      <div key={tab} className="anim-rise">
        {tab === 'tasks' && <Tasks project={project} list={list} mayManage={mayManage} />}
        {tab === 'members' && <Members project={project} list={list} mayManage={mayManage} onManage={() => setModal('members')} />}
        {tab === 'files' && <Files id={project.id} />}
        {tab === 'timeline' && <Timeline project={project} list={list} />}
        {tab === 'activity' && <ActivityTab id={project.id} />}
      </div>

      {modal === 'edit' && <ProjectModal project={project} onClose={() => setModal(null)} />}
      {modal === 'members' && <MembersModal project={project} onClose={() => setModal(null)} />}
    </div>
  )
}
