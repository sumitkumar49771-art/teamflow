import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { Check } from 'lucide-react'
import { moveTask } from '../store'
import { devPlan } from './devPlan'

const columns = [
  ['late', 'Overdue', 'border-red-200 bg-red-50 text-red-700'],
  ['today', 'Today', 'border-amber-200 bg-amber-50 text-amber-800'],
  ['tomorrow', 'Tomorrow', 'border-indigo-200 bg-indigo-50 text-indigo-700'],
  ['dayAfter', 'Day after', 'border-slate-200 bg-slate-50 text-slate-700'],
]

// the signed-in person's next three days, with anything overdue first
export default function MyPlan({ meId }) {
  const dispatch = useDispatch(); const tasks = useSelector((s) => s.tasks); const projects = useSelector((s) => s.projects)
  const names = new Map(projects.map((p) => [p.id, p.name]))
  const [plan] = devPlan(tasks.filter((t) => t.assignee === meId).map((t) => ({ _id: t.id, title: t.title, status: t.col, dueDate: t.due, project: names.get(t.project), assignee: { _id: meId } })))
  return (
    <section aria-labelledby="myplan">
      <h2 id="myplan" className="mb-2 text-sm font-semibold">My plan</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {columns.map(([key, label, tone]) => { const list = plan?.[key] || []; return (
          <div key={key} className={`rounded-2xl border p-3 ${tone}`}>
            <p className="flex items-baseline justify-between text-sm font-semibold">{label}<span className="text-2xl font-bold">{list.length}</span></p>
            {!list.length && <p className="mt-2 text-xs opacity-70">Nothing here</p>}
            <ul className="mt-2 space-y-1.5">{list.slice(0, 3).map((t) => (
              <li key={t._id} className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-2 text-slate-800 shadow-sm">
                <span className="min-w-0 flex-1"><span className="block truncate text-sm">{t.title}</span><span className="block truncate text-xs text-slate-400">{t.project || 'No project'}</span></span>
                <button type="button" onClick={() => dispatch(moveTask({ id: t._id, col: 'Done' }))} aria-label={`Mark ${t.title} done`} title="Mark done" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-400 hover:border-emerald-500 hover:bg-emerald-500 hover:text-white"><Check size={15} /></button>
              </li>))}</ul>
            {list.length > 3 && <Link to="/tasks" className="mt-2 block text-xs font-medium hover:underline">+{list.length - 3} more</Link>}
          </div>) })}
      </div>
    </section>
  )
}
