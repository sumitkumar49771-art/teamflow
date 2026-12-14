import { useEffect, useState } from 'react'
import { Bell, CheckCircle2, ClipboardPlus, GitBranch } from 'lucide-react'
import { api } from '../api'

const field = 'mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-sm text-white'
const blank = { name: 'New automation', titleHas: '', priority: '', taskTitle: '', assignee: '', dueDays: 3, notifyUser: '', message: '', enabled: false }
const blocks = [['trigger', 'Task completed', CheckCircle2, 'text-emerald-400'], ['condition', 'Condition', GitBranch, 'text-blue-400'], ['task', 'Assign next task', ClipboardPlus, 'text-amber-300'], ['notify', 'Send notification', Bell, 'text-pink-400']]

export default function Workflows() {
  const [projects, setProjects] = useState([]); const [id, setId] = useState('')
  const [data, setData] = useState({ rules: [], people: [], canEdit: false })
  const [rule, setRule] = useState(blank); const [block, setBlock] = useState('trigger'); const [msg, setMsg] = useState('')
  const fail = (e) => setMsg(e.response?.data?.message || 'Something went wrong')
  const load = (pid) => api.get(`/projects/${pid}/workflows`).then((r) => setData(r.data)).catch(fail)
  useEffect(() => { api.get('/brain').then((r) => { setProjects(r.data.projects); setId(r.data.projects[0]?._id || '') }).catch(fail) }, [])
  useEffect(() => { if (id) { setRule(blank); setMsg(''); load(id) } }, [id])

  const name = (uid) => data.people.find((p) => p._id === uid)?.name || 'choose a person'
  const summary = { trigger: 'When a task is marked Done', condition: [rule.priority && `${rule.priority} priority`, rule.titleHas && `title has “${rule.titleHas}”`].filter(Boolean).join(', ') || 'Any task',
    task: rule.taskTitle ? `${rule.taskTitle} → ${name(rule.assignee)}` : 'Not set', notify: rule.message ? `${rule.message} → ${name(rule.notifyUser)}` : 'Not set' }
  const set = (k) => (e) => setRule({ ...rule, [k]: e.target.value })
  const save = async (enabled) => { try { const r = await api.post(`/projects/${id}/workflows`, { ...rule, enabled }); setRule({ ...blank, ...r.data, assignee: r.data.assignee || '', notifyUser: r.data.notifyUser || '' }); setMsg(enabled ? 'Published. It runs from now on.' : 'Draft saved.'); load(id) } catch (e) { fail(e) } }
  const remove = async () => { if (!window.confirm('Delete this automation?')) return; try { await api.delete(`/projects/${id}/workflows`, { params: { rule: rule._id } }); setRule(blank); load(id) } catch (e) { fail(e) } }
  const input = (label, k, props) => <label className="block text-xs text-slate-300">{label}<input className={field} value={rule[k]} onChange={set(k)} {...props} /></label>
  const select = (label, k, options) => <label className="block text-xs text-slate-300">{label}<select className={field} value={rule[k]} onChange={set(k)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  const people = [['', 'Choose a person'], ...data.people.map((p) => [p._id, p.name])]

  return (
    <div className="space-y-4 rounded-3xl bg-slate-950 p-4 text-slate-100">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold text-white">Workflow Automation</h1>
        <select aria-label="Project" className="rounded-lg bg-slate-800 px-3 py-2 text-sm" value={id} onChange={(e) => setId(e.target.value)}>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
        {data.canEdit && <><button onClick={() => save(false)} className="rounded-lg border border-white/10 px-3 py-2 text-sm">Save draft</button><button onClick={() => save(true)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white">Publish</button></>}
      </div>
      {msg && <p role="status" className="text-sm text-blue-300">{msg}</p>}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => { setRule(blank); setMsg('') }} className="rounded-full border border-dashed border-white/20 px-3 py-1 text-xs">+ New</button>
        {data.rules.map((r) => <button key={r._id} onClick={() => setRule({ ...blank, ...r, assignee: r.assignee || '', notifyUser: r.notifyUser || '' })} className={`rounded-full px-3 py-1 text-xs ${rule._id === r._id ? 'bg-blue-600 text-white' : 'bg-white/10'}`}>{r.name} · {r.enabled ? 'live' : 'draft'} · ran {r.runs}×</button>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-h-[420px] flex-col items-center rounded-2xl border border-white/10 p-6" style={{ backgroundImage: 'radial-gradient(#334155 1px, transparent 1px)', backgroundSize: '18px 18px' }}>
          {blocks.map(([key, title, Icon, tone], i) => (
            <div key={key} className="flex w-full max-w-xs flex-col items-center">
              {i > 0 && <span className="h-7 w-px bg-blue-500" />}
              <button onClick={() => setBlock(key)} className={`flex w-full items-center gap-3 rounded-xl border bg-slate-900 p-3 text-left ${block === key ? 'border-blue-500 shadow-lg shadow-blue-500/40' : 'border-white/10'}`}>
                <Icon size={20} className={tone} /><span className="min-w-0"><span className="block text-sm font-medium text-white">{title}</span><span className="block truncate text-xs text-slate-400">{summary[key]}</span></span></button>
            </div>))}
        </div>
        <fieldset disabled={!data.canEdit} className="space-y-3 rounded-2xl border border-white/10 bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Selected block</p><p className="font-semibold text-white">{blocks.find((b) => b[0] === block)[1]}</p>
          {block === 'trigger' && input('Automation name', 'name')}
          {block === 'condition' && <>{select('Priority', 'priority', [['', 'Any'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']])}{input('Task title contains', 'titleHas', { placeholder: 'Any' })}</>}
          {block === 'task' && <>{input('Next task title', 'taskTitle')}{select('Assign to', 'assignee', people)}{input('Due in (days)', 'dueDays', { type: 'number', min: 0 })}</>}
          {block === 'notify' && <>{input('Message', 'message')}{select('Notify', 'notifyUser', people)}</>}
          {!data.canEdit && <p className="text-xs text-amber-300">Only the project owner or an admin can change this.</p>}
          {rule._id && data.canEdit && <button onClick={remove} className="text-sm text-red-400">Delete automation</button>}
        </fieldset>
      </div>
    </div>
  )
}
