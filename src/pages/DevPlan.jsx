import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Avatar, card } from '../ui'
import { devPlan, BUCKETS } from './devPlan'

const days = (n) => `${n} day${n === 1 ? '' : 's'}`
const dueText = (n) => (n === null ? 'Set a date' : n < 0 ? `${days(-n)} late` : n === 0 ? 'Due today' : `${days(n)} left`)
const finishText = (p) => {
  const undated = p.noDate.length ? `, ${p.noDate.length} without a date` : ''
  if (p.last === null) return `No due dates set`
  return (p.last < 0 ? 'All dated work is overdue' : p.last === 0 ? 'Finish everything today' : `Finish everything in ${days(p.last)}`) + undated
}

export default function DevPlan() {
  // the store keeps tasks in a short form (col, due, ids), so names are looked up here
  const tasks = useSelector((s) => s.tasks),
    team = useSelector((s) => s.team),
    projects = useSelector((s) => s.projects)
  const person = new Map(team.map((u) => [u.id, u])),
    project = new Map(projects.map((p) => [p.id, p]))
  const people = devPlan(
    tasks.map((t) => ({
      _id: t.id,
      title: t.title,
      status: t.col,
      dueDate: t.due,
      project: project.get(t.project),
      assignee: t.assignee ? { _id: t.assignee, name: person.get(t.assignee)?.name || 'Unknown person' } : null,
    }))
  )
  return (
    <section aria-labelledby="devplan" className={card}>
      <div className="mb-3 flex flex-wrap items-baseline gap-2">
        <h2 id="devplan" className="font-semibold">
          Developer plan
        </h2>
        <p className="text-sm text-slate-500">Who has to do what, by due date</p>
        <Link to="/admin/tasks" className="ml-auto text-sm text-indigo-600 hover:underline">
          All tasks
        </Link>
      </div>
      {!people.length && <p className="text-sm text-slate-500">No open tasks. Create a task and assign it to a developer to see the plan.</p>}
      <div className="grid max-h-[32rem] gap-3 overflow-y-auto md:grid-cols-2 xl:grid-cols-3">
        {people.map((p) => (
          <article key={p.id || 'none'} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-center gap-2">
              <Avatar name={p.name} />
              <div className="min-w-0">
                <h3 className="truncate font-medium">{p.name}</h3>
                <p className="text-xs text-slate-500">
                  {p.total} open task{p.total === 1 ? '' : 's'}. {finishText(p)}
                </p>
              </div>
            </div>
            {BUCKETS.filter(([key]) => p[key].length).map(([key, label]) => (
              <div key={key} className="mt-3">
                <p className={`text-xs font-semibold ${key === 'late' ? 'text-red-600' : key === 'today' ? 'text-amber-700' : 'text-slate-500'}`}>{label}</p>
                <ul>
                  {p[key].map((t) => (
                    <li key={t._id} className="flex items-start gap-2 border-b border-slate-100 py-1.5 text-sm last:border-0">
                      <span className="min-w-0 flex-1">
                        <span className="block break-words">{t.title}</span>
                        <span className="block text-xs text-slate-400">
                          {t.project?.name || 'No project'}, {t.status}
                        </span>
                      </span>
                      <span className={`shrink-0 text-xs ${t.left < 0 && t.left !== null ? 'text-red-600' : 'text-slate-500'}`}>{dueText(t.left)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </article>
        ))}
      </div>
    </section>
  )
}
