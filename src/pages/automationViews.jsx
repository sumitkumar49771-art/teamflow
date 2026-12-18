// The look of the "Workflow Automation" screen: banner, builder panel, rule rows, templates, execution history, settings, details.
// All state and API calls live in Workflows.jsx; these pieces only draw and report clicks.
import { useCallback, useEffect, useRef, useState } from 'react'
<<<<<<< HEAD
import { AlertTriangle, ArrowDown, Bell, Check, CheckCircle2, ClipboardPlus, Columns3, Copy, ExternalLink, Globe, Mail, MoreVertical, Pencil, Play, Plus, PlusSquare, RefreshCw, Share2, X, Zap } from 'lucide-react'
=======
import { AlertTriangle, ArrowDown, Bell, Check, CheckCircle2, ClipboardPlus, Columns3, Copy, ExternalLink, Eye, Globe, Mail, MoreVertical, Pencil, Play, Plus, PlusSquare, RefreshCw, Share2, Timer, X, Zap } from 'lucide-react'
>>>>>>> a348609 (Add preview, builder test run and wait action)
import { api, API_URL } from '../api'
import { Modal } from '../ui'
import { ROLES, SPEC, TASK_TRIGGERS, problemOf } from './flowParts'
import * as S from './simple'

export const control = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/15 disabled:bg-slate-50 disabled:text-slate-500'
export const field = `mt-1 ${control}`
export const card = 'rounded-2xl border border-slate-200/70 bg-white/85 p-4 shadow-sm'
export const primary = 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-blue-500/25 hover:bg-blue-700 disabled:opacity-60'
export const quiet = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60'

export const when = (d) => (d ? new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
export function ago(d) {
  if (!d) return 'Never'
  const s = Math.max(0, (Date.now() - new Date(d)) / 1000)
  if (s < 60) return 'Just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`
  if (s < 172800) return 'Yesterday'
  return `${Math.floor(s / 86400)} days ago`
}
const took = (r) => { if (!r.finishedAt) return '—'; const ms = new Date(r.finishedAt) - new Date(r.startedAt); return ms < 1000 ? `${ms} ms` : ms < 60000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 60000)} min` }
export const apiBase = () => (API_URL.startsWith('/') ? window.location.origin + API_URL : API_URL)
export const addressOf = (type, token) => `${apiBase()}/${type === 'form' ? 'forms' : 'hooks'}/${token}`

const BADGE = { success: 'bg-emerald-100 text-emerald-700', failed: 'bg-red-100 text-red-700', waiting: 'bg-amber-100 text-amber-700', running: 'bg-blue-100 text-blue-700' }
const ACTION_ICON = {
  assign: [PlusSquare, 'bg-emerald-100 text-emerald-600'], notify: [Bell, 'bg-orange-100 text-orange-500'], project_status: [Columns3, 'bg-emerald-100 text-emerald-600'],
<<<<<<< HEAD
  task_status: [Check, 'bg-violet-100 text-violet-600'], task: [ClipboardPlus, 'bg-blue-100 text-blue-600'], email: [Mail, 'bg-sky-100 text-sky-600'], http: [Globe, 'bg-sky-100 text-sky-600'],
=======
  task_status: [Check, 'bg-violet-100 text-violet-600'], wait: [Timer, 'bg-slate-100 text-slate-600'], task: [ClipboardPlus, 'bg-blue-100 text-blue-600'], email: [Mail, 'bg-sky-100 text-sky-600'], http: [Globe, 'bg-sky-100 text-sky-600'],
>>>>>>> a348609 (Add preview, builder test run and wait action)
}
export const iconFor = (type) => ACTION_ICON[type] || [Zap, 'bg-blue-100 text-blue-600']
const TONES = {
  blue: ['border-blue-100 bg-blue-50/80', 'bg-blue-100 text-blue-600'], green: ['border-emerald-100 bg-emerald-50/80', 'bg-emerald-100 text-emerald-600'],
  orange: ['border-orange-100 bg-orange-50/80', 'bg-orange-100 text-orange-500'], purple: ['border-violet-100 bg-violet-50/80', 'bg-violet-100 text-violet-600'],
}

// ---- banner --------------------------------------------------------------------------------------------------------------
function Robot() {
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="rb-body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#c7d2fe" /></linearGradient>
        <linearGradient id="rb-visor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1e3a8a" /><stop offset="1" stopColor="#0f172a" /></linearGradient>
      </defs>
      <line x1="60" y1="8" x2="60" y2="22" stroke="#a5b4fc" strokeWidth="3" strokeLinecap="round" /><circle cx="60" cy="8" r="4.5" fill="#22d3ee" />
      <rect x="14" y="48" width="10" height="24" rx="5" fill="#22d3ee" /><rect x="96" y="48" width="10" height="24" rx="5" fill="#22d3ee" />
      <rect x="22" y="22" width="76" height="62" rx="26" fill="url(#rb-body)" />
      <rect x="31" y="35" width="58" height="36" rx="16" fill="url(#rb-visor)" />
      <circle cx="48" cy="53" r="6" fill="#38bdf8" /><circle cx="72" cy="53" r="6" fill="#38bdf8" />
      <circle cx="48" cy="53" r="2.4" fill="#e0f2fe" /><circle cx="72" cy="53" r="2.4" fill="#e0f2fe" />
      <path d="M26 112c0-17 14-26 34-26s34 9 34 26z" fill="url(#rb-body)" /><rect x="50" y="84" width="20" height="8" rx="4" fill="#a5b4fc" />
    </svg>
  )
}
export function Banner() {
  const points = ['Automate Task Management', 'Send Smart Notifications', 'Update Project Status']
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0f1d5c] via-[#1b2a8c] to-[#4a3fd0] p-4 text-white shadow-lg shadow-indigo-900/20 sm:p-6">
      <div className="flex flex-wrap items-center gap-4 sm:gap-6">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-950/40 sm:h-20 sm:w-20"><Share2 size={34} /></span>
        <div className="min-w-[14rem] flex-1">
          <h1 className="text-2xl font-bold sm:text-3xl">Workflow Automation</h1>
          <p className="mt-1 text-sm text-blue-100 sm:text-base">Automate repetitive tasks, save time and keep your projects on track</p>
        </div>
        <ul className="hidden space-y-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-sm backdrop-blur md:block">
          {points.map((p) => <li key={p} className="flex items-center gap-2"><CheckCircle2 size={18} className="text-emerald-400" />{p}</li>)}
        </ul>
        <div className="hidden lg:block"><Robot /></div>
      </div>
    </section>
  )
}

// ---- small controls --------------------------------------------------------------------------------------------------------
export function Switch({ on, onClick, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  )
}
export function RowMenu({ items, label }) {
  const [open, setOpen] = useState(false); const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }, esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><MoreVertical size={17} /></button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {items.filter(Boolean).map(({ label: l, Icon, onClick, danger, disabled }) => (
            <button key={l} type="button" role="menuitem" disabled={disabled} onClick={() => { setOpen(false); onClick() }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50 ${danger ? 'text-red-600' : 'text-slate-700'}`}><Icon size={15} />{l}</button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---- templates -------------------------------------------------------------------------------------------------------------
export function TemplateCard({ t, onUse, disabled }) {
  const [box, icon] = TONES[t.tone]; const [Icon] = iconFor(t.rule.actions[0]?.type)
  return (
    <button type="button" onClick={() => onUse(t)} disabled={disabled} title={disabled ? 'Only the project owner or an admin can create automations' : `Use “${t.name}”`}
      className={`flex flex-col items-start rounded-xl border p-3 text-left hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 ${box}`}>
      <span className={`grid h-11 w-11 place-items-center rounded-full ${icon}`}><Icon size={20} /></span>
      <span className="mt-3 text-sm font-semibold text-slate-900">{t.name}</span>
      <span className="mt-0.5 text-xs leading-snug text-slate-600">{t.blurb}</span>
    </button>
  )
}

// ---- rule row ----------------------------------------------------------------------------------------------------------------
export function RuleRow({ r, people, canEdit, busy, onToggle, onEdit, menu, onOpen }) {
  const pills = S.pillsOf(r); const [Icon, tone] = iconFor(pills.first)
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-t border-slate-100 py-3 first:border-t-0 lg:grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1.5fr)_auto]">
      <span className={`grid h-11 w-11 place-items-center rounded-full ${tone}`}><Icon size={20} /></span>
      <div className="min-w-0">
        <button type="button" onClick={() => onOpen(r)} className="block max-w-full truncate text-left text-[15px] font-semibold text-slate-900 hover:text-blue-600">{r.name}</button>
        <p className="truncate text-xs text-slate-500" title={S.sentenceOf(r, people)}>{S.sentenceOf(r, people)}</p>
      </div>
      <div className="col-span-3 flex flex-wrap items-center gap-2 lg:col-span-1 lg:col-start-3 lg:row-start-1">
        <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">Trigger: {pills.trigger}</span>
        <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">Action: {pills.action}</span>
      </div>
      <div className="col-start-3 row-start-1 flex items-center gap-1 lg:col-start-4">
        <Switch on={r.enabled} disabled={!canEdit || busy} onClick={() => onToggle(r)} label={`${r.name} is ${r.enabled ? 'on' : 'off'}`} />
        {canEdit && <button type="button" aria-label={`Edit ${r.name}`} onClick={() => onEdit(r)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Pencil size={16} /></button>}
        <RowMenu label={`More for ${r.name}`} items={menu(r)} />
      </div>
    </li>
  )
}

// ---- builder -----------------------------------------------------------------------------------------------------------------
// one block's settings, drawn from the same field list the canvas editor uses
function SpecFields({ type, config, onChange, people, hasTask, disabled }) {
  const spec = SPEC[type]; if (!spec?.fields) return null
  return spec.fields.map((f) => {
    if (f.show && !f.show(config)) return null
    const kind = type === 'notify' && f.k === 'message' ? 'area' : f.kind
    const v = config[f.k] ?? ''; const on = (e) => onChange({ [f.k]: kind === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })
    const opts = f.kind === 'person' ? [...(v ? [] : [['', 'Choose a person']]), ...ROLES.filter(([r]) => r !== '@assignee' || hasTask), ...people.map((p) => [p._id, p.name])] : f.options
    const control = opts ? <select className={field} value={v} onChange={on} disabled={disabled}>{opts.map(([val, t]) => <option key={val} value={val}>{t}</option>)}</select>
      : kind === 'area' ? <textarea className={`${field} resize-y ${f.mono ? 'font-mono text-xs' : ''}`} rows={f.rows || 3} value={v} onChange={on} placeholder={f.placeholder} disabled={disabled} spellCheck={false} />
        : <input className={field} type={kind === 'number' ? 'number' : kind === 'time' ? 'time' : 'text'} min={f.min} value={v} onChange={on} placeholder={f.placeholder} disabled={disabled} />
    return <label key={f.k} className="mt-2.5 block text-xs font-medium text-slate-600">{f.label}{control}{f.hint && <span className="mt-1 block font-normal text-slate-400">{f.hint}</span>}</label>
  })
}
const Arrow = () => <div className="flex justify-center py-2 text-blue-500"><ArrowDown size={18} /></div>
const Select = ({ icon: Icon, children, ...p }) => (
  <div className="relative">{Icon && <Icon size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />}
    <select {...p} className={`${control} appearance-none ${Icon ? 'pl-9' : ''}`}>{children}</select></div>
)

<<<<<<< HEAD
export function Builder({ draft, setDraft, people, canEdit, saving, tried, nameRef, onSave, onCancel, onAdvanced, onCopy }) {
=======
export function Builder({ draft, setDraft, people, canEdit, saving, tried, nameRef, onSave, onCancel, onAdvanced, onCopy, onPreview, onTest, acting, result, sample, onSample, onCloseResult }) {
>>>>>>> a348609 (Add preview, builder test run and wait action)
  const hasTask = TASK_TRIGGERS.includes(draft.trigger.type); const t = draft.trigger
  const patch = (p) => setDraft({ ...draft, ...p })
  // a trigger without a task cannot offer task blocks, task conditions or "the task assignee": drop or fix what no longer fits
  const setTrigger = (type) => {
    const task = TASK_TRIGGERS.includes(type)
    const fix = (c) => ({ ...c, ...(c.user === '@assignee' && { user: '@lead' }), ...(c.assignee === '@assignee' && { assignee: '@lead' }) })
    const actions = draft.actions.filter((a) => task || !S.ACTIONS.find(([x]) => x === a.type)?.[2]).map((a) => (task ? a : { ...a, config: fix(a.config) }))
    setDraft({ ...draft, trigger: { type, config: { ...S.TRIGGER_INIT[type] } }, conditions: task ? draft.conditions : draft.conditions.filter((c) => c.field === 'project.name'), actions: actions.length ? actions : [S.newAction('notify')] })
  }
  const setAction = (i, p) => patch({ actions: draft.actions.map((a, j) => (j === i ? { ...a, ...p } : a)) })
  const setCond = (i, p) => patch({ conditions: draft.conditions.map((c, j) => (j === i ? { ...c, ...p } : c)) })
  const availableActions = S.ACTIONS.filter(([, , needsTask]) => !needsTask || hasTask)
  const issues = [!draft.name.trim() && 'Give the rule a name', ...[draft.trigger, ...draft.actions].map((b) => problemOf(b)).filter(Boolean)].filter(Boolean)
  const off = !canEdit
  return (
    <section aria-label="Workflow Builder" className={`${card} xl:sticky xl:top-4`}>
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3"><Share2 size={20} className="text-blue-600" /><h2 className="text-lg font-bold text-slate-900">Workflow Builder</h2>
        {draft._id && <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">Editing</span>}</div>
      <div className="mt-3">
        <label className="block text-sm font-semibold text-slate-800">Rule Name <span className="text-red-500">*</span>
          <input ref={nameRef} className={`${field} font-normal`} value={draft.name} maxLength={100} disabled={off} placeholder="e.g. Send Review Notification" onChange={(e) => patch({ name: e.target.value })} /></label>
        <p className="mt-4 text-sm font-semibold text-slate-800">Trigger (When this happens) <span className="text-red-500">*</span></p>
        <div className="mt-1">
          <Select aria-label="Trigger" icon={SPEC[t.type].Icon} value={t.type} disabled={off} onChange={(e) => setTrigger(e.target.value)}>
            {S.TRIGGERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </div>
        <SpecFields type={t.type} config={t.config} onChange={(p) => patch({ trigger: { ...t, config: { ...t.config, ...p } } })} people={people} hasTask={hasTask} disabled={off} />
        {SPEC[t.type].note && <p className="mt-2 text-xs leading-snug text-slate-500">{SPEC[t.type].note}</p>}
        {(t.type === 'webhook' || t.type === 'form') && (draft.hookToken ? (
          <div className="mt-2 flex gap-1.5"><input readOnly aria-label="Address" className={`${control} font-mono text-[11px]`} value={addressOf(t.type, draft.hookToken)} onFocus={(e) => e.target.select()} />
            <button type="button" aria-label="Copy address" onClick={() => onCopy(addressOf(t.type, draft.hookToken))} className={`${quiet} px-2`}><Copy size={14} /></button></div>
        ) : <p className="mt-2 text-xs text-slate-500">Save the automation to get its address.</p>)}

        <Arrow />
        <p className="text-sm font-semibold text-slate-800">Conditions <span className="font-normal text-slate-500">(Optional)</span></p>
        {draft.conditions.map((c, i) => {
          const def = S.CONDITION_FIELDS[c.field]
          return (
            <div key={c.id} className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,.8fr)_minmax(0,1fr)_auto] items-center gap-1.5">
              <Select aria-label="Condition field" value={c.field} disabled={off} onChange={(e) => setCond(i, { field: e.target.value, value: S.CONDITION_FIELDS[e.target.value].options?.[0] || '' })}>
                {S.conditionFieldsFor(t.type).map((f) => <option key={f} value={f}>{S.CONDITION_FIELDS[f].label}</option>)}</Select>
              <Select aria-label="Condition" value={c.op} disabled={off} onChange={(e) => setCond(i, { op: e.target.value })}>{S.COND_OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
              {def.options ? <Select aria-label="Condition value" value={c.value} disabled={off} onChange={(e) => setCond(i, { value: e.target.value })}>{def.options.map((o) => <option key={o}>{o}</option>)}</Select>
                : <input aria-label="Condition value" className={control} value={c.value} disabled={off} onChange={(e) => setCond(i, { value: e.target.value })} />}
              <button type="button" aria-label="Remove condition" disabled={off} onClick={() => patch({ conditions: draft.conditions.filter((_x, j) => j !== i) })} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-500"><X size={15} /></button>
            </div>)
        })}
        <button type="button" disabled={off || draft.conditions.length >= 4} onClick={() => patch({ conditions: [...draft.conditions, S.newCondition(t.type)] })}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"><Plus size={14} />Add Condition</button>

        <Arrow />
        <p className="text-sm font-semibold text-slate-800">Action (Then do this) <span className="text-red-500">*</span></p>
        {draft.actions.map((a, i) => {
          const issue = tried && problemOf(a)
          return (
            <div key={a.id} className={`${i ? 'mt-3 border-t border-dashed border-slate-200 pt-3' : 'mt-1'}`}>
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1"><Select aria-label={`Action ${i + 1}`} icon={iconFor(a.type)[0]} value={a.type} disabled={off} onChange={(e) => setAction(i, { type: e.target.value, config: { ...S.ACTION_INIT[e.target.value] } })}>
                  {availableActions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
                {draft.actions.length > 1 && <button type="button" aria-label={`Remove action ${i + 1}`} disabled={off} onClick={() => patch({ actions: draft.actions.filter((_x, j) => j !== i) })} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-500"><X size={15} /></button>}
              </div>
              <SpecFields type={a.type} config={a.config} onChange={(p) => setAction(i, { config: { ...a.config, ...p } })} people={people} hasTask={hasTask} disabled={off} />
              {issue && <p className="mt-1.5 flex items-center gap-1 text-xs text-amber-600"><AlertTriangle size={12} />{issue}</p>}
            </div>)
        })}
        <button type="button" disabled={off || draft.actions.length >= 6} onClick={() => patch({ actions: [...draft.actions, S.newAction(availableActions[0][0])] })}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"><Plus size={14} />Add Another Action</button>
        {tried && issues[0] && !draft.actions.some((a) => problemOf(a)) && <p className="mt-2 flex items-center gap-1 text-xs text-amber-600"><AlertTriangle size={12} />{issues[0]}</p>}
      </div>

      {canEdit ? (<>
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm text-slate-700"><span>Turn on right away</span>
          <Switch on={draft.enabled} onClick={() => patch({ enabled: !draft.enabled })} label="Turn on right away" /></div>
        <div className="mt-3 grid grid-cols-2 gap-2">
<<<<<<< HEAD
=======
          <button type="button" onClick={onPreview} disabled={!!acting} title="See what it would do, without saving or changing anything" className={quiet}><Eye size={15} />{acting === 'preview' ? 'Checking…' : 'Preview'}</button>
          <button type="button" onClick={onTest} disabled={!!acting} title="Saves a draft, then really runs it once with sample data" className={quiet}><Play size={15} />{acting === 'test' ? 'Running…' : 'Test run'}</button>
        </div>
        {result && <ResultPanel r={result} sample={sample} onSample={onSample} onClose={onCloseResult} />}
        <div className="mt-3 grid grid-cols-2 gap-2">
>>>>>>> a348609 (Add preview, builder test run and wait action)
          <button type="button" onClick={onCancel} className={quiet}>Cancel</button>
          <button type="button" onClick={onSave} disabled={saving} className={primary}>{saving ? 'Saving…' : 'Save Automation'}</button>
        </div>
        <button type="button" onClick={onAdvanced} className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500 underline hover:text-slate-800"><ExternalLink size={12} />Need loops, waits, branches or a drawing board? Open the advanced editor</button>
      </>) : <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">Only the project owner or an admin can change automations.</p>}
    </section>
  )
}

<<<<<<< HEAD
=======
// ---- preview / test result ---------------------------------------------------------------------------------------------------------
const MARK = { ok: ['✓', 'text-emerald-600'], warn: ['!', 'text-amber-600'], failed: ['✗', 'text-red-600'] }
export function ResultPanel({ r, sample, onSample, onClose }) {
  const preview = r.kind === 'preview'
  const head = preview ? (r.ready ? ['Ready to turn on', 'bg-emerald-100 text-emerald-700'] : ['Not ready yet', 'bg-amber-100 text-amber-700']) : r.status === 'failed' ? ['Failed', 'bg-red-100 text-red-700'] : r.status === 'waiting' ? ['Waiting on a delay', 'bg-amber-100 text-amber-700'] : ['Successful', 'bg-emerald-100 text-emerald-700']
  return (
    <div role="region" aria-label={preview ? 'Preview result' : 'Test run result'} className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
      <div className="flex items-center gap-2"><b className="text-sm text-slate-900">{preview ? 'Preview' : 'Test run'}</b><span className={`rounded-full px-2 py-0.5 font-medium ${head[1]}`}>{head[0]}</span>
        <button type="button" aria-label="Close result" onClick={onClose} className="ml-auto grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-200"><X size={14} /></button></div>
      <p className="mt-1 text-slate-500">{preview ? 'Nothing was saved, sent or changed. This is what would happen with a sample task.' : 'This really ran once with sample data. Notifications, tasks and status changes are real.'}</p>
      {preview && <label className="mt-2 flex items-center gap-2 text-slate-600">Sample task priority
        <select aria-label="Sample task priority" className={`${control} w-auto py-1 text-xs`} value={sample} onChange={(e) => onSample(e.target.value)}><option>High</option><option>Medium</option><option>Low</option></select></label>}
      {preview && r.problem && <p className="mt-2 flex gap-1 text-amber-700"><AlertTriangle size={13} className="mt-px shrink-0" />{r.problem}</p>}
      <ol className="mt-2 space-y-1.5">{r.steps.map((s, i) => <li key={i} className="flex gap-2"><span className={`w-3 shrink-0 text-center font-bold ${MARK[s.status]?.[1] || ''}`}>{MARK[s.status]?.[0] || '·'}</span><span className="text-slate-600"><b className="font-medium text-slate-900">{s.label}</b> {s.message}</span></li>)}</ol>
      {!r.steps.length && <p className="mt-2 text-slate-400">No steps.</p>}
    </div>
  )
}

>>>>>>> a348609 (Add preview, builder test run and wait action)
// ---- details -------------------------------------------------------------------------------------------------------------------
export function DetailsModal({ r, people, projectId, canEdit, onClose, onEdit, onTest, onHistory }) {
  const [runs, setRuns] = useState(null)
  useEffect(() => { if (canEdit) api.get(`/projects/${projectId}/workflows/${r._id}/runs`).then((x) => setRuns(x.data.runs.slice(0, 4))).catch(() => setRuns([])) }, [r._id, projectId, canEdit])
  const pills = S.pillsOf(r); const trig = r.nodes.find((n) => SPEC[n.type]?.trigger); const simple = !!S.fromRule(r)
  const row = (k, v) => <div className="flex justify-between gap-4 border-b border-slate-100 py-2 text-sm last:border-0"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium text-slate-800">{v}</dd></div>
  return (
    <Modal title="Workflow details" onClose={onClose}>
      {(close) => (<>
        <h4 className="text-lg font-semibold text-slate-900">{r.name}</h4>
        <p className="mt-1 text-sm text-slate-600">{S.sentenceOf(r, people)}</p>
        <dl className="mt-3">
          {row('Status', <span className={`rounded-full px-2 py-0.5 text-xs ${r.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{r.enabled ? 'Live' : 'Paused (draft)'}</span>)}
          {row('Created by', r.createdBy?.name || 'Not recorded (older automation)')}
          {row('Created', when(r.createdAt))}
          {row('Last run', r.lastRunAt ? `${when(r.lastRunAt)} · ${ago(r.lastRunAt)}` : 'Never')}
          {row('Total runs', r.runs || 0)}
          {r.enabled && r.nextRunAt && trig?.type === 'schedule' && row('Next run', when(r.nextRunAt))}
          {row('Trigger', pills.trigger)}
          {row('Action', pills.action)}
          {row('Editor', simple ? 'Simple builder' : 'Advanced editor (branches, loops or waits)')}
        </dl>
        {canEdit && <div className="mt-3"><p className="text-xs font-medium text-slate-500">Latest runs</p>
          {runs === null ? <p className="mt-1 text-xs text-slate-400">Loading…</p> : !runs.length ? <p className="mt-1 text-xs text-slate-400">Nothing has run yet.</p> : (
            <ul className="mt-1 space-y-1">{runs.map((x) => <li key={x._id} className="flex items-center gap-2 text-xs"><span className={`rounded px-1.5 py-0.5 font-medium ${BADGE[x.status]}`}>{x.status}</span><span className="min-w-0 flex-1 truncate text-slate-600">{x.test ? 'Test · ' : ''}{x.summary}</span><span className="text-slate-400">{ago(x.startedAt)}</span></li>)}</ul>)}</div>}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {canEdit && <button type="button" className={quiet} onClick={() => { close(); onHistory(r) }}>All runs</button>}
          {canEdit && <button type="button" className={quiet} onClick={() => { close(); onTest(r) }}><Play size={14} />Test run</button>}
          {canEdit && <button type="button" className={primary} onClick={() => { close(); onEdit(r) }}><Pencil size={14} />Edit</button>}
          {!canEdit && <button type="button" className={quiet} onClick={close}>Close</button>}
        </div>
      </>)}
    </Modal>
  )
}

// ---- execution history -----------------------------------------------------------------------------------------------------------
export function HistoryTab({ projectId, rules, canEdit, refreshKey, preset }) {
  const [f, setF] = useState({ status: '', rule: preset || '' }); const [d, setD] = useState(null); const [err, setErr] = useState('')
  useEffect(() => { setF((x) => ({ ...x, rule: preset || '' })) }, [preset])
  const load = useCallback(() => {
    if (!canEdit) return
    const q = new URLSearchParams({ ...(f.status && { status: f.status }), ...(f.rule && { rule: f.rule }) }).toString()
    api.get(`/projects/${projectId}/workflow-runs${q ? `?${q}` : ''}`).then((r) => { setD(r.data); setErr('') }).catch((e) => setErr(e.response?.data?.message || 'Could not load the history'))
  }, [projectId, f, canEdit, refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  if (!canEdit) return <section className={card}><p className="text-sm text-slate-600">Only the project owner or an admin can see what ran and whether it worked.</p></section>
  const st = d?.stats || {}
  const chip = (k, label, cls) => <button type="button" key={k} onClick={() => setF({ ...f, status: f.status === k ? '' : k })} aria-pressed={f.status === k} className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${cls} ${f.status === k ? 'ring-2' : 'ring-transparent'}`}>{label}: {st[k] || 0}</button>
  return (
    <section className={card}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-bold text-slate-900">Execution History</h2>
        {chip('success', 'Successful', 'bg-emerald-50 text-emerald-700 ring-emerald-300')}{chip('failed', 'Failed', 'bg-red-50 text-red-700 ring-red-300')}{chip('waiting', 'Waiting', 'bg-amber-50 text-amber-700 ring-amber-300')}
        <select aria-label="Automation" className={`${control} w-auto max-w-[12rem]`} value={f.rule} onChange={(e) => setF({ ...f, rule: e.target.value })}><option value="">All automations</option>{rules.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}</select>
        <button type="button" aria-label="Refresh" onClick={load} className={`${quiet} px-2.5`}><RefreshCw size={15} /></button>
      </div>
      {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
      {!d ? <p className="mt-4 text-sm text-slate-500">Loading…</p> : !d.runs.length ? <p className="mt-4 text-sm text-slate-500">{f.status || f.rule ? 'No runs match these filters.' : 'Nothing has run yet. Turn an automation on, or use Test run from its menu.'}</p> : (
        <ul className="mt-3 divide-y divide-slate-100">
          {d.runs.map((r) => (
            <li key={r._id}><details className="group">
              <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2.5 text-sm sm:grid-cols-[6rem_minmax(0,1.1fr)_minmax(0,1.4fr)_9rem_4.5rem]">
                <span className={`w-fit rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[r.status]}`}>{r.status === 'success' ? 'Successful' : r.status[0].toUpperCase() + r.status.slice(1)}</span>
                <span className="truncate font-medium text-slate-900">{r.workflowName}{r.test && <span className="ml-1.5 rounded bg-slate-100 px-1 text-[10px] font-normal text-slate-500">test</span>}</span>
                <span className="col-span-3 truncate text-xs text-slate-500 sm:col-span-1">{r.summary || r.trigger}</span>
                <span className="col-start-3 row-start-1 text-right text-xs text-slate-500 sm:col-start-auto sm:row-start-auto sm:text-left">{when(r.startedAt)}</span>
                <span className="hidden text-right text-xs text-slate-400 sm:block">{took(r)}</span>
              </summary>
              <ol className="mb-2 ml-1 space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                {r.steps.length ? r.steps.map((s, i) => <li key={i} className="flex gap-2"><span className={s.status === 'ok' ? 'text-emerald-600' : 'text-red-600'}>{s.status === 'ok' ? '✓' : '✗'}</span><span className="text-slate-600"><b className="font-medium text-slate-900">{s.label}</b> {s.message}</span></li>) : <li className="text-slate-400">No steps yet.</li>}
              </ol>
            </details></li>))}
        </ul>)}
      {d && d.total > d.runs.length && <p className="mt-2 text-xs text-slate-400">Showing the latest {d.runs.length} of {d.total} runs. Runs are kept for 30 days.</p>}
    </section>
  )
}

// ---- settings --------------------------------------------------------------------------------------------------------------------
export function SettingsTab({ data, canEdit, busy, onPauseAll, onResumeAll, onResetToken, onCopy }) {
  const live = data.rules.filter((r) => r.enabled).length, paused = data.rules.length - live
  const hooks = data.rules.filter((r) => ['webhook', 'form'].includes(r.triggerType) && r.hookToken)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const Row = ({ k, v }) => <div className="flex justify-between gap-4 border-b border-slate-100 py-2 text-sm last:border-0"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium text-slate-800">{v}</dd></div>
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Automations in this project</h2>
        <dl className="mt-2"><Row k="Live" v={live} /><Row k="Paused or draft" v={paused} /></dl>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={quiet} disabled={!canEdit || busy || !live} onClick={onPauseAll}>Pause all</button>
          <button type="button" className={quiet} disabled={!canEdit || busy || !paused} onClick={onResumeAll}>Turn all on</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Turning on skips any automation that is not finished yet, and tells you which.</p>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Email and time</h2>
        <dl className="mt-2">
          <Row k="Email blocks" v={<span className={data.emailReady ? 'text-emerald-600' : 'text-amber-600'}>{data.emailReady ? 'Ready' : 'Not set up'}</span>} />
          <Row k="Schedules use your time zone" v={zone} />
        </dl>
        {!data.emailReady && <p className="mt-2 text-xs text-slate-500">Add SMTP_HOST (or RESEND_API_KEY) to backend/.env to send emails from automations.</p>}
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Limits</h2>
        <dl className="mt-2"><Row k="Blocks per automation" v="40" /><Row k="Emails per project per day" v="50 (up to 5 people each)" /><Row k="Longest wait" v="30 days" /><Row k="Run history kept" v="30 days" /><Row k="Runs per automation" v="60 a minute" /></dl>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Web addresses</h2>
        {!hooks.length ? <p className="mt-2 text-sm text-slate-500">Automations that start from a webhook or a form get a secret address. They will be listed here.</p> : (
          <ul className="mt-2 space-y-3">{hooks.map((r) => (
            <li key={r._id} className="text-sm"><p className="font-medium text-slate-800">{r.name} <span className="font-normal text-slate-400">· {r.triggerType === 'form' ? 'form page' : 'webhook'}</span></p>
              <div className="mt-1 flex gap-1.5"><input readOnly aria-label={`Address of ${r.name}`} className={`${control} font-mono text-[11px]`} value={addressOf(r.triggerType, r.hookToken)} onFocus={(e) => e.target.select()} />
                <button type="button" aria-label={`Copy address of ${r.name}`} onClick={() => onCopy(addressOf(r.triggerType, r.hookToken))} className={`${quiet} px-2`}><Copy size={14} /></button></div>
              {canEdit && <button type="button" onClick={() => onResetToken(r)} className="mt-1 text-xs text-slate-500 underline hover:text-slate-800">Make a new address</button>}</li>))}</ul>)}
      </section>
    </div>
  )
}

