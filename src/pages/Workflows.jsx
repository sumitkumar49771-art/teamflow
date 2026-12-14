import { useEffect, useState } from 'react'
import { AlertTriangle, Bell, CheckCircle2, ChevronDown, ClipboardPlus, Clock, CreditCard, Database, FileText, GitBranch, Globe, ListChecks, Mail, Repeat, Search, Send, SquarePen, Timer, UserPlus, Webhook, Workflow as FlowIcon } from 'lucide-react'
import { api } from '../api'

const blank = { name: 'New automation', titleHas: '', priority: '', taskTitle: '', assignee: '', dueDays: 3, notifyUser: '', message: '', enabled: false }
const norm = (r) => ({ ...blank, ...r, assignee: r.assignee || '', notifyUser: r.notifyUser || '' })
const KEYS = ['name', 'enabled', 'priority', 'titleHas', 'taskTitle', 'assignee', 'dueDays', 'notifyUser', 'message']
const view = (r) => Object.fromEntries(KEYS.map((k) => [k, r[k]]))

const TONE = {
  emerald: 'bg-emerald-500/15 text-emerald-400', amber: 'bg-amber-400/15 text-amber-300', rose: 'bg-rose-500/15 text-rose-400',
  blue: 'bg-blue-500/15 text-blue-400', sky: 'bg-sky-500/15 text-sky-400', violet: 'bg-violet-500/15 text-violet-400', slate: 'bg-slate-500/20 text-slate-300',
}
// [label, icon, tone, block it selects]. Tiles without a block are not built yet.
const PALETTE = [
  ['Triggers', [['Task done', CheckCircle2, 'emerald', 'trigger'], ['Schedule', Clock, 'emerald'], ['Form submit', FileText, 'emerald'], ['Webhook', Webhook, 'violet']]],
  ['Actions', [['Create task', ClipboardPlus, 'amber', 'task'], ['Notify', Bell, 'rose', 'notify'], ['Email', Mail, 'blue'], ['HTTP request', Globe, 'sky'], ['Database', Database, 'amber']]],
  ['Logic', [['If / else', GitBranch, 'blue', 'condition'], ['Loop', Repeat, 'emerald'], ['Wait', Timer, 'slate']]],
  ['Webhooks', [['Incoming', Webhook, 'violet'], ['Outgoing', Send, 'emerald']]],
  ['Events', [['User sign-up', UserPlus, 'emerald'], ['Payment failed', CreditCard, 'rose']]],
]
const NODES = {
  trigger: { title: 'Task done', Icon: CheckCircle2, tone: 'emerald', x: 210, y: 24 },
  task: { title: 'Assign next task', Icon: ClipboardPlus, tone: 'amber', x: 80, y: 300 },
  notify: { title: 'Send notification', Icon: Bell, tone: 'rose', x: 340, y: 300 },
  log: { title: 'Run log', Icon: ListChecks, tone: 'blue', x: 210, y: 440 },
}
const TITLES = { ...Object.fromEntries(Object.entries(NODES).map(([k, n]) => [k, n.title])), condition: 'If task matches' }
const LINES = ['M320 80 V122', 'M320 218 V240 Q320 252 308 252 H202 Q190 252 190 264 V300', 'M320 218 V240 Q320 252 332 252 H438 Q450 252 450 264 V300',
  'M190 356 V386 Q190 398 202 398 H308 Q320 398 320 410 V440', 'M450 356 V386 Q450 398 438 398 H332 Q320 398 320 410 V440']
const DOTS = [[320, 80], [320, 122], [320, 218], [190, 300], [450, 300], [190, 356], [450, 356], [320, 440]]

const fld = 'mt-1.5 w-full rounded-md border border-white/10 bg-[#0f1217] px-3 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none disabled:opacity-60'
const ring = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400'
const glow = 'border-blue-500 shadow-[0_0_0_1px_#3b82f6,0_0_22px_rgba(59,130,246,.45)]'

export default function Workflows() {
  const [projects, setProjects] = useState([]); const [id, setId] = useState('')
  const [data, setData] = useState({ rules: [], people: [], canEdit: false })
  const [rule, setRule] = useState(blank); const [base, setBase] = useState(blank)
  const [block, setBlock] = useState('trigger'); const [msg, setMsg] = useState('')
  const [q, setQ] = useState(''); const [shut, setShut] = useState({})
  const [json, setJson] = useState(''); const [jsonErr, setJsonErr] = useState(''); const [jsonOpen, setJsonOpen] = useState(true)
  const fail = (e) => setMsg(e.response?.data?.message || 'Something went wrong')
  const open = (r) => { setRule(norm(r)); setBase(norm(r)); setMsg('') }
  const load = (pid) => api.get(`/projects/${pid}/workflows`).then((r) => setData(r.data)).catch(fail)
  useEffect(() => { api.get('/brain').then((r) => { setProjects(r.data.projects); setId(r.data.projects[0]?._id || '') }).catch(fail) }, [])
  useEffect(() => { if (id) { open(blank); load(id) } }, [id])
  // keep the JSON editor in step with the rule, without reformatting while the person is typing valid JSON
  useEffect(() => {
    try { if (JSON.stringify(view(JSON.parse(json))) === JSON.stringify(view(rule))) return } catch { /* not valid yet */ }
    setJson(JSON.stringify(view(rule), null, 2)); setJsonErr('')
  }, [rule])

  const person = (uid) => data.people.find((p) => p._id === uid)?.name || 'choose a person'
  const taskOk = !!(rule.taskTitle && rule.assignee), noteOk = !!(rule.message && rule.notifyUser)
  const cond = [rule.priority && `${rule.priority} priority`, rule.titleHas && `title has “${rule.titleHas}”`].filter(Boolean).join(', ') || 'Any task'
  const ok = (t) => <span className="flex min-w-0 items-center gap-1 text-emerald-400"><CheckCircle2 size={11} className="shrink-0" /><span className="truncate text-slate-400">{t}</span></span>
  const warn = <span className="flex items-center gap-1 text-amber-300"><AlertTriangle size={11} />Not set</span>
  const status = { trigger: <span className={rule.enabled ? 'text-emerald-400' : 'text-slate-400'}>{rule.enabled ? '● Live' : '○ Draft'}</span>,
    task: taskOk ? ok(`${rule.taskTitle} → ${person(rule.assignee)}`) : warn, notify: noteOk ? ok(`${rule.message} → ${person(rule.notifyUser)}`) : warn,
    log: <span className="text-slate-400">{rule.runs ? `Ran ${rule.runs}×` : 'Not run yet'}</span> }

  const set = (k) => (e) => setRule({ ...rule, [k]: e.target.value })
  const save = async (enabled) => { try { const r = await api.post(`/projects/${id}/workflows`, { ...rule, enabled }); open(r.data); setMsg(enabled ? 'Published. It runs from now on.' : 'Draft saved.'); load(id) } catch (e) { fail(e) } }
  const remove = async () => { if (!window.confirm('Delete this automation?')) return; try { await api.delete(`/projects/${id}/workflows`, { params: { rule: rule._id } }); open(blank); load(id) } catch (e) { fail(e) } }
  const editJson = (v) => {
    setJson(v)
    try {
      const o = JSON.parse(v); if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error()
      const next = { ...rule }; for (const k of KEYS) if (k in o) next[k] = o[k] === null ? '' : o[k]
      setRule(next); setJsonErr('')
    } catch { setJsonErr('Not valid JSON yet. Changes apply once it is valid.') }
  }
  const input = (label, k, props) => <label className="block text-xs text-slate-300">{label}<input className={fld} value={rule[k]} onChange={set(k)} {...props} /></label>
  const select = (label, k, options) => <label className="block text-xs text-slate-300">{label}<select className={fld} value={rule[k]} onChange={set(k)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  const people = [['', 'Choose a person'], ...data.people.map((p) => [p._id, p.name])]
  const lines = Math.max(json.split('\n').length, 3)

  const node = (k) => {
    const { title, Icon, tone, x, y } = NODES[k]
    return (
      <button key={k} onClick={() => setBlock(k)} aria-pressed={block === k} style={{ left: x, top: y }}
        className={`absolute flex h-14 w-[220px] items-center gap-2.5 rounded-xl border bg-[#1a1d24] px-3 text-left ${ring} ${block === k ? glow : 'border-white/10 hover:border-white/25'}`}>
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${TONE[tone]}`}><Icon size={17} /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium text-slate-100">{title}</span><span className="block truncate text-[11px] leading-4">{status[k]}</span></span>
        <SquarePen size={13} className="shrink-0 self-start text-slate-500" style={{ marginTop: 10 }} />
      </button>)
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[.07] bg-[#12151a] text-slate-100">
      <header className="flex flex-wrap items-center gap-2 border-b border-white/[.07] px-4 py-3">
        <FlowIcon size={20} className="text-blue-400" /><h1 className="mr-auto text-[15px] font-semibold text-white">TeamFlow Automations</h1>
        <select aria-label="Project" className="max-w-[10rem] rounded-md border border-white/10 bg-[#1a1d24] px-2.5 py-1.5 text-[13px]" value={id} onChange={(e) => setId(e.target.value)}>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
        <select aria-label="Automation" className="max-w-[12rem] rounded-md border border-white/10 bg-[#1a1d24] px-2.5 py-1.5 text-[13px]" value={rule._id || ''} onChange={(e) => open(e.target.value ? data.rules.find((r) => r._id === e.target.value) : blank)}>
          <option value="">+ New automation</option>{data.rules.map((r) => <option key={r._id} value={r._id}>{r.name} ({r.enabled ? 'live' : 'draft'})</option>)}</select>
        {data.canEdit && <><button onClick={() => save(false)} className={`rounded-md border border-white/10 bg-[#1a1d24] px-3 py-1.5 text-[13px] hover:bg-[#222630] ${ring}`}>Save draft</button>
          <button onClick={() => save(true)} className={`rounded-md bg-blue-600 px-4 py-1.5 text-[13px] font-medium text-white hover:bg-blue-500 ${ring}`}>Publish</button></>}
      </header>
      {msg && <p role="status" className="border-b border-white/[.07] px-4 py-2 text-[13px] text-blue-300">{msg}</p>}

      <div className="grid gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_300px] xl:h-[640px] xl:grid-cols-[210px_minmax(0,1fr)_300px]">
        <aside className="rounded-xl border border-white/[.07] bg-[#16191f] p-3 lg:col-span-2 xl:col-span-1 xl:overflow-y-auto">
          <label className="relative block"><Search size={14} className="absolute left-2.5 top-2.5 text-slate-500" />
            <input aria-label="Search blocks" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="w-full rounded-md border border-white/10 bg-[#0f1217] py-2 pl-8 pr-2 text-[13px] placeholder:text-slate-500 focus:border-blue-500 focus:outline-none" /></label>
          {PALETTE.map(([cat, items]) => {
            const shown = items.filter(([l]) => l.toLowerCase().includes(q.trim().toLowerCase())); if (!shown.length) return null
            const closed = shut[cat] && !q
            return (
              <section key={cat} className="mt-4">
                <button onClick={() => setShut({ ...shut, [cat]: !shut[cat] })} aria-expanded={!closed} className={`flex w-full items-center justify-between text-xs font-medium text-slate-300 ${ring}`}>{cat}<ChevronDown size={14} className={`transition-transform ${closed ? '-rotate-90' : ''}`} /></button>
                {!closed && <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-3">
                  {shown.map(([label, Icon, tone, target]) => (
                    <button key={label} disabled={!target} title={target ? label : `${label} is coming soon`} onClick={() => setBlock(target)}
                      className={`flex flex-col items-center gap-1 rounded-lg border bg-[#1a1d24] px-1 py-2 ${ring} ${target && block === target ? 'border-blue-500' : 'border-white/[.07]'} ${target ? 'hover:border-white/25' : 'cursor-not-allowed opacity-40'}`}>
                      <span className={`grid h-8 w-8 place-items-center rounded-lg ${TONE[tone]}`}><Icon size={17} /></span><span className="text-center text-[10px] leading-tight text-slate-300">{label}</span></button>))}
                </div>}
              </section>)
          })}
          <p className="mt-4 text-[11px] leading-snug text-slate-500">Dimmed blocks are coming soon.</p>
        </aside>

        <div className="overflow-auto rounded-xl border border-white/[.07] bg-[#14171c]" style={{ backgroundImage: 'radial-gradient(#2b303a 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
          <div className="relative mx-auto h-[520px] w-[640px]">
            <svg className="absolute inset-0" width="640" height="520" fill="none" aria-hidden="true">
              {LINES.map((d) => <path key={d} d={d} stroke="#3b82f6" strokeOpacity=".85" strokeWidth="1.5" />)}
              {DOTS.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" fill="#14171c" stroke="#3b82f6" strokeWidth="1.5" />)}
            </svg>
            {node('trigger')}
            <button onClick={() => setBlock('condition')} aria-pressed={block === 'condition'} aria-label={`If task matches: ${cond}`} style={{ left: 225, top: 122 }} className={`absolute h-24 w-[190px] ${ring}`}>
              <svg viewBox="0 0 190 96" className={`absolute inset-0 ${block === 'condition' ? 'drop-shadow-[0_0_10px_rgba(59,130,246,.7)]' : ''}`}><polygon points="95,1 189,48 95,95 1,48" fill="#1a1d24" stroke={block === 'condition' ? '#3b82f6' : 'rgba(255,255,255,.14)'} strokeWidth="1.5" /></svg>
              <span className="relative flex h-full flex-col items-center justify-center px-12 text-center"><GitBranch size={14} className="text-blue-400" />
                <span className="mt-0.5 text-[11px] font-medium leading-tight text-slate-100">If task matches</span><span className="max-w-[100px] truncate text-[10px] text-slate-400">{cond}</span></span>
            </button>
            {node('task')}{node('notify')}{node('log')}
          </div>
        </div>

        <aside className="flex min-h-[420px] flex-col rounded-xl border border-white/[.07] bg-[#16191f] xl:min-h-0">
          <fieldset disabled={!data.canEdit} className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
            <div><p className="text-xs text-slate-400">Selected block</p><p className="text-[15px] font-semibold text-white">{TITLES[block]}</p></div>
            {block === 'trigger' && <>
              <div className="flex items-center justify-between border-t border-white/[.07] pt-3 text-xs text-slate-300"><span>Enable automation</span>
                <button type="button" role="switch" aria-checked={rule.enabled} aria-label="Enable automation" onClick={() => setRule({ ...rule, enabled: !rule.enabled })} className={`relative h-5 w-9 rounded-full transition-colors disabled:opacity-60 ${ring} ${rule.enabled ? 'bg-blue-600' : 'bg-slate-600'}`}>
                  <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${rule.enabled ? 'left-[18px]' : 'left-0.5'}`} /></button></div>
              {input('Automation name', 'name')}
              <p className="text-xs leading-snug text-slate-400">Runs when a task in this project is marked Done. Each automation fires once per task, even if the task is reopened.</p></>}
            {block === 'condition' && <>{select('Priority', 'priority', [['', 'Any'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']])}{input('Task title contains', 'titleHas', { placeholder: 'Any' })}</>}
            {block === 'task' && <>{input('Next task title', 'taskTitle', { placeholder: 'e.g. Review the finished work' })}{select('Assign to', 'assignee', people)}{input('Due in (days)', 'dueDays', { type: 'number', min: 0 })}</>}
            {block === 'notify' && <>{input('Message', 'message', { placeholder: 'e.g. A task is ready for review' })}{select('Notify', 'notifyUser', people)}</>}
            {block === 'log' && <p className="text-xs leading-snug text-slate-400">{rule._id ? `This automation has run ${rule.runs || 0} time${rule.runs === 1 ? '' : 's'}.` : 'Save the automation to start counting runs.'}</p>}
            <div className="border-t border-white/[.07] pt-3">
              <button type="button" onClick={() => setJsonOpen(!jsonOpen)} aria-expanded={jsonOpen} className={`flex w-full items-center justify-between text-xs font-medium text-slate-300 ${ring}`}>Rule JSON<ChevronDown size={14} className={`transition-transform ${jsonOpen ? '' : '-rotate-90'}`} /></button>
              {jsonOpen && <div className="mt-2 flex overflow-hidden rounded-md border border-white/10 bg-[#0f1217] font-mono text-[11px] leading-[18px]">
                <div aria-hidden="true" className="select-none border-r border-white/[.07] px-2 py-2 text-right text-slate-600">{Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}</div>
                <textarea aria-label="Rule JSON" spellCheck={false} wrap="off" rows={lines} value={json} onChange={(e) => editJson(e.target.value)} className="min-w-0 flex-1 resize-none overflow-x-auto bg-transparent px-2 py-2 text-slate-300 focus:outline-none" /></div>}
              {jsonErr && <p className="mt-1 text-[11px] text-amber-300">{jsonErr}</p>}
            </div>
            {!data.canEdit && <p className="text-xs text-amber-300">Only the project owner or an admin can change this.</p>}
            {rule._id && data.canEdit && <button type="button" onClick={remove} className={`text-[13px] text-red-400 hover:text-red-300 ${ring}`}>Delete automation</button>}
          </fieldset>
          {data.canEdit && <div className="flex gap-2 border-t border-white/[.07] p-3">
            <button onClick={() => save(rule.enabled)} className={`flex-1 rounded-md bg-blue-600 py-2 text-[13px] font-medium text-white hover:bg-blue-500 ${ring}`}>Save changes</button>
            <button onClick={() => { setRule(base); setMsg('') }} className={`flex-1 rounded-md border border-white/10 bg-[#1a1d24] py-2 text-[13px] hover:bg-[#222630] ${ring}`}>Cancel</button></div>}
        </aside>
      </div>
    </div>
  )
}
