// Pieces of the "Workflow Automation" screen: automation rows, templates, recent runs, execution history, settings, details.
// All state and API calls live in Workflows.jsx; these pieces only draw and report clicks.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  Clock,
  ClipboardPlus,
  Columns3,
  Copy,
  Globe,
  History,
  Mail,
  MoreVertical,
  Pencil,
  Play,
  PlusSquare,
  RefreshCw,
  Timer,
  X,
  Zap,
} from 'lucide-react'
import { api, API_URL } from '../api'
import { Modal } from '../ui'
import { SPEC } from './flowParts'
import * as S from './simple'

export const control =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-400 focus:ring-4 focus:ring-blue-500/15 disabled:bg-slate-50 disabled:text-slate-500'
export const field = `mt-1 ${control}`
export const card = 'rounded-2xl border border-slate-100 bg-white p-4 shadow-sm'
export const primary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-blue-500/25 hover:bg-blue-700 disabled:opacity-60'
export const quiet =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60'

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
const took = (r) => {
  if (!r.finishedAt) return '—'
  const ms = new Date(r.finishedAt) - new Date(r.startedAt)
  return ms < 1000 ? `${ms} ms` : ms < 60000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 60000)} min`
}
export const apiBase = () => (API_URL.startsWith('/') ? window.location.origin + API_URL : API_URL)
export const addressOf = (type, token) => `${apiBase()}/${type === 'form' ? 'forms' : 'hooks'}/${token}`

const BADGE = {
  success: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  waiting: 'bg-amber-100 text-amber-700',
  running: 'bg-blue-100 text-blue-700',
}
const ACTION_ICON = {
  assign: [PlusSquare, 'bg-emerald-100 text-emerald-600'],
  notify: [Bell, 'bg-orange-100 text-orange-500'],
  project_status: [Columns3, 'bg-emerald-100 text-emerald-600'],
  task_status: [Check, 'bg-violet-100 text-violet-600'],
  wait: [Timer, 'bg-slate-100 text-slate-600'],
  task: [ClipboardPlus, 'bg-blue-100 text-blue-600'],
  email: [Mail, 'bg-sky-100 text-sky-600'],
  http: [Globe, 'bg-sky-100 text-sky-600'],
}
export const iconFor = (type) => ACTION_ICON[type] || [Zap, 'bg-blue-100 text-blue-600']
const TONES = {
  blue: ['border-blue-100 bg-blue-50/80', 'bg-blue-100 text-blue-600'],
  green: ['border-emerald-100 bg-emerald-50/80', 'bg-emerald-100 text-emerald-600'],
  orange: ['border-orange-100 bg-orange-50/80', 'bg-orange-100 text-orange-500'],
  purple: ['border-violet-100 bg-violet-50/80', 'bg-violet-100 text-violet-600'],
}

export function Switch({ on, onClick, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  )
}
export function RowMenu({ items, label }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const out = (e) => {
        if (!box.current?.contains(e.target)) setOpen(false)
      },
      esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', out)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', out)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
      >
        <MoreVertical size={17} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {items.filter(Boolean).map(({ label: l, Icon, onClick, danger, disabled }) => (
            <button
              key={l}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => {
                setOpen(false)
                onClick()
              }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50 ${danger ? 'text-red-600' : 'text-slate-700'}`}
            >
              <Icon size={15} />
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---- templates -------------------------------------------------------------------------------------------------------------
export function TemplateCard({ t, onUse, disabled }) {
  const [, icon] = TONES[t.tone]
  const [Icon] = iconFor(t.rule.actions[0]?.type)
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 shadow-sm shadow-slate-200/60">
      <div className="flex items-start gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${icon}`}>
          <Icon size={22} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{t.name}</p>
          <p className="mt-0.5 text-xs leading-snug text-slate-500">{t.blurb}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onUse(t)}
        disabled={disabled}
        title={disabled ? 'Only the project owner or an admin can create automations' : `Use “${t.name}”`}
        className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Use Template
        <ArrowRight size={15} />
      </button>
    </div>
  )
}

// ---- one automation in the left list -------------------------------------------------------------------------------
const STATUS = {
  success: ['Success', 'bg-emerald-100 text-emerald-700'],
  failed: ['Failed', 'bg-red-100 text-red-700'],
  waiting: ['Waiting', 'bg-amber-100 text-amber-700'],
  running: ['Running', 'bg-blue-100 text-blue-700'],
}
export function AutomationRow({ r, people, active, canEdit, busy, last, onToggle, onOpen, menu }) {
  const [Icon, tone] = iconFor(S.pillsOf(r).first)
  const st = STATUS[last]
  return (
    <li
      className={`rounded-xl border p-3 transition ${active ? 'border-blue-400 bg-blue-50/70 shadow-sm shadow-blue-200/60' : 'border-slate-200 bg-white hover:border-slate-300'}`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={() => onOpen(r)}
          aria-current={active ? 'true' : undefined}
          className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
        >
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`}>
            <Icon size={19} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-900">{r.name}</span>
            <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-500">{S.sentenceOf(r, people)}</span>
          </span>
        </button>
        <Switch on={r.enabled} disabled={!canEdit || busy} onClick={() => onToggle(r)} label={`${r.name} is ${r.enabled ? 'on' : 'off'}`} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5 text-xs text-slate-500">
        <span className="inline-flex min-w-0 items-center gap-1 truncate">
          <Clock size={12} className="shrink-0" />
          {r.lastRunAt ? `Last run: ${ago(r.lastRunAt)}` : 'Never run'}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {st ? (
            <span className={`rounded-md px-2 py-0.5 font-semibold ${st[1]}`}>{st[0]}</span>
          ) : (
            !r.enabled && <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-500">Draft</span>
          )}
          <RowMenu label={`More for ${r.name}`} items={menu(r)} />
        </span>
      </div>
    </li>
  )
}

// ---- recent runs (right column) --------------------------------------------------------------------------------------
export function RunsCard({ runs, canEdit, onViewAll }) {
  const dot = { success: ['bg-emerald-500', Check], failed: ['bg-red-500', X], waiting: ['bg-amber-400', Clock], running: ['bg-blue-500', Play] }
  return (
    <section className={card} aria-label="Recent runs">
      <div className="flex items-center justify-between">
        <h3 className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
          <History size={18} className="text-slate-500" />
          Recent Runs
        </h3>
        <button type="button" onClick={onViewAll} className="text-xs font-semibold text-blue-600 hover:underline">
          View All
        </button>
      </div>
      {!canEdit ? (
        <p className="mt-3 text-sm text-slate-500">Only the project owner or an admin can see what ran.</p>
      ) : runs === null ? (
        <p className="mt-3 text-sm text-slate-400">Loading…</p>
      ) : !runs.length ? (
        <p className="mt-3 text-sm text-slate-500">Nothing has run yet. Publish a workflow, or use Test Run.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {runs.slice(0, 4).map((r) => {
            const [bg, Mark] = dot[r.status] || dot.running
            const st = STATUS[r.status] || STATUS.running
            return (
              <li key={r._id} className="flex items-center gap-2.5">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-white ${bg}`}>
                  <Mark size={15} strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-800">
                    {r.workflowName}
                    {r.test && <span className="ml-1.5 rounded bg-slate-100 px-1 text-[10px] font-normal text-slate-500">test</span>}
                  </span>
                  <span className="block text-xs text-slate-500">{ago(r.startedAt)}</span>
                </span>
                <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${st[1]}`}>{st[0]}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// ---- preview / test result ---------------------------------------------------------------------------------------------------------
const MARK = { ok: ['✓', 'text-emerald-600'], warn: ['!', 'text-amber-600'], failed: ['✗', 'text-red-600'] }
export function ResultPanel({ r, sample, onSample, onClose }) {
  const preview = r.kind === 'preview'
  const head = preview
    ? r.ready
      ? ['Ready to turn on', 'bg-emerald-100 text-emerald-700']
      : ['Not ready yet', 'bg-amber-100 text-amber-700']
    : r.status === 'failed'
      ? ['Failed', 'bg-red-100 text-red-700']
      : r.status === 'waiting'
        ? ['Waiting on a delay', 'bg-amber-100 text-amber-700']
        : ['Successful', 'bg-emerald-100 text-emerald-700']
  return (
    <div role="region" aria-label={preview ? 'Preview result' : 'Test run result'} className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
      <div className="flex items-center gap-2">
        <b className="text-sm text-slate-900">{preview ? 'Preview' : 'Test run'}</b>
        <span className={`rounded-full px-2 py-0.5 font-medium ${head[1]}`}>{head[0]}</span>
        <button
          type="button"
          aria-label="Close result"
          onClick={onClose}
          className="ml-auto grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-200"
        >
          <X size={14} />
        </button>
      </div>
      <p className="mt-1 text-slate-500">
        {preview
          ? 'Nothing was saved, sent or changed. This is what would happen with a sample task.'
          : 'This really ran once with sample data. Notifications, tasks and status changes are real.'}
      </p>
      {preview && (
        <label className="mt-2 flex items-center gap-2 text-slate-600">
          Sample task priority
          <select aria-label="Sample task priority" className={`${control} w-auto py-1 text-xs`} value={sample} onChange={(e) => onSample(e.target.value)}>
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
        </label>
      )}
      {preview && r.problem && (
        <p className="mt-2 flex gap-1 text-amber-700">
          <AlertTriangle size={13} className="mt-px shrink-0" />
          {r.problem}
        </p>
      )}
      <ol className="mt-2 space-y-1.5">
        {r.steps.map((s, i) => (
          <li key={i} className="flex gap-2">
            <span className={`w-3 shrink-0 text-center font-bold ${MARK[s.status]?.[1] || ''}`}>{MARK[s.status]?.[0] || '·'}</span>
            <span className="text-slate-600">
              <b className="font-medium text-slate-900">{s.label}</b> {s.message}
            </span>
          </li>
        ))}
      </ol>
      {!r.steps.length && <p className="mt-2 text-slate-400">No steps.</p>}
    </div>
  )
}

// ---- details -------------------------------------------------------------------------------------------------------------------
export function DetailsModal({ r, people, projectId, canEdit, onClose, onEdit, onTest, onHistory }) {
  const [runs, setRuns] = useState(null)
  useEffect(() => {
    if (canEdit)
      api
        .get(`/projects/${projectId}/workflows/${r._id}/runs`)
        .then((x) => setRuns(x.data.runs.slice(0, 4)))
        .catch(() => setRuns([]))
  }, [r._id, projectId, canEdit])
  const pills = S.pillsOf(r)
  const trig = r.nodes.find((n) => SPEC[n.type]?.trigger)
  const row = (k, v) => (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-2 text-sm last:border-0">
      <dt className="text-slate-500">{k}</dt>
      <dd className="text-right font-medium text-slate-800">{v}</dd>
    </div>
  )
  return (
    <Modal title="Workflow details" onClose={onClose}>
      {(close) => (
        <>
          <h4 className="text-lg font-semibold text-slate-900">{r.name}</h4>
          <p className="mt-1 text-sm text-slate-600">{S.sentenceOf(r, people)}</p>
          <dl className="mt-3">
            {row(
              'Status',
              <span className={`rounded-full px-2 py-0.5 text-xs ${r.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                {r.enabled ? 'Live' : 'Paused (draft)'}
              </span>
            )}
            {row('Created by', r.createdBy?.name || 'Not recorded (older automation)')}
            {row('Created', when(r.createdAt))}
            {row('Last run', r.lastRunAt ? `${when(r.lastRunAt)} · ${ago(r.lastRunAt)}` : 'Never')}
            {row('Total runs', r.runs || 0)}
            {r.enabled && r.nextRunAt && trig?.type === 'schedule' && row('Next run', when(r.nextRunAt))}
            {row('Trigger', pills.trigger)}
            {row('Action', pills.action)}
          </dl>
          {canEdit && (
            <div className="mt-3">
              <p className="text-xs font-medium text-slate-500">Latest runs</p>
              {runs === null ? (
                <p className="mt-1 text-xs text-slate-400">Loading…</p>
              ) : !runs.length ? (
                <p className="mt-1 text-xs text-slate-400">Nothing has run yet.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {runs.map((x) => (
                    <li key={x._id} className="flex items-center gap-2 text-xs">
                      <span className={`rounded px-1.5 py-0.5 font-medium ${BADGE[x.status]}`}>{x.status}</span>
                      <span className="min-w-0 flex-1 truncate text-slate-600">
                        {x.test ? 'Test · ' : ''}
                        {x.summary}
                      </span>
                      <span className="text-slate-400">{ago(x.startedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {canEdit && (
              <button
                type="button"
                className={quiet}
                onClick={() => {
                  close()
                  onHistory(r)
                }}
              >
                All runs
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                className={quiet}
                onClick={() => {
                  close()
                  onTest(r)
                }}
              >
                <Play size={14} />
                Test run
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                className={primary}
                onClick={() => {
                  close()
                  onEdit(r)
                }}
              >
                <Pencil size={14} />
                Edit
              </button>
            )}
            {!canEdit && (
              <button type="button" className={quiet} onClick={close}>
                Close
              </button>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}

// ---- execution history -----------------------------------------------------------------------------------------------------------
export function HistoryTab({ projectId, rules, canEdit, refreshKey, preset }) {
  const [f, setF] = useState({ status: '', rule: preset || '' })
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    setF((x) => ({ ...x, rule: preset || '' }))
  }, [preset])
  const load = useCallback(() => {
    if (!canEdit) return
    const q = new URLSearchParams({ ...(f.status && { status: f.status }), ...(f.rule && { rule: f.rule }) }).toString()
    api
      .get(`/projects/${projectId}/workflow-runs${q ? `?${q}` : ''}`)
      .then((r) => {
        setD(r.data)
        setErr('')
      })
      .catch((e) => setErr(e.response?.data?.message || 'Could not load the history'))
  }, [projectId, f, canEdit, refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    load()
  }, [load])
  if (!canEdit)
    return (
      <section className={card}>
        <p className="text-sm text-slate-600">Only the project owner or an admin can see what ran and whether it worked.</p>
      </section>
    )
  const st = d?.stats || {}
  const chip = (k, label, cls) => (
    <button
      type="button"
      key={k}
      onClick={() => setF({ ...f, status: f.status === k ? '' : k })}
      aria-pressed={f.status === k}
      className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${cls} ${f.status === k ? 'ring-2' : 'ring-transparent'}`}
    >
      {label}: {st[k] || 0}
    </button>
  )
  return (
    <section className={card}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-bold text-slate-900">Execution History</h2>
        {chip('success', 'Successful', 'bg-emerald-50 text-emerald-700 ring-emerald-300')}
        {chip('failed', 'Failed', 'bg-red-50 text-red-700 ring-red-300')}
        {chip('waiting', 'Waiting', 'bg-amber-50 text-amber-700 ring-amber-300')}
        <select aria-label="Automation" className={`${control} w-auto max-w-[12rem]`} value={f.rule} onChange={(e) => setF({ ...f, rule: e.target.value })}>
          <option value="">All automations</option>
          {rules.map((r) => (
            <option key={r._id} value={r._id}>
              {r.name}
            </option>
          ))}
        </select>
        <button type="button" aria-label="Refresh" onClick={load} className={`${quiet} px-2.5`}>
          <RefreshCw size={15} />
        </button>
      </div>
      {err && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {err}
        </p>
      )}
      {!d ? (
        <p className="mt-4 text-sm text-slate-500">Loading…</p>
      ) : !d.runs.length ? (
        <p className="mt-4 text-sm text-slate-500">
          {f.status || f.rule ? 'No runs match these filters.' : 'Nothing has run yet. Turn an automation on, or use Test run from its menu.'}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {d.runs.map((r) => (
            <li key={r._id}>
              <details className="group">
                <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2.5 text-sm sm:grid-cols-[6rem_minmax(0,1.1fr)_minmax(0,1.4fr)_9rem_4.5rem]">
                  <span className={`w-fit rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[r.status]}`}>
                    {r.status === 'success' ? 'Successful' : r.status[0].toUpperCase() + r.status.slice(1)}
                  </span>
                  <span className="truncate font-medium text-slate-900">
                    {r.workflowName}
                    {r.test && <span className="ml-1.5 rounded bg-slate-100 px-1 text-[10px] font-normal text-slate-500">test</span>}
                  </span>
                  <span className="col-span-3 truncate text-xs text-slate-500 sm:col-span-1">{r.summary || r.trigger}</span>
                  <span className="col-start-3 row-start-1 text-right text-xs text-slate-500 sm:col-start-auto sm:row-start-auto sm:text-left">
                    {when(r.startedAt)}
                  </span>
                  <span className="hidden text-right text-xs text-slate-400 sm:block">{took(r)}</span>
                </summary>
                <ol className="mb-2 ml-1 space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                  {r.steps.length ? (
                    r.steps.map((s, i) => (
                      <li key={i} className="flex gap-2">
                        <span className={s.status === 'ok' ? 'text-emerald-600' : 'text-red-600'}>{s.status === 'ok' ? '✓' : '✗'}</span>
                        <span className="text-slate-600">
                          <b className="font-medium text-slate-900">{s.label}</b> {s.message}
                        </span>
                      </li>
                    ))
                  ) : (
                    <li className="text-slate-400">No steps yet.</li>
                  )}
                </ol>
              </details>
            </li>
          ))}
        </ul>
      )}
      {d && d.total > d.runs.length && (
        <p className="mt-2 text-xs text-slate-400">
          Showing the latest {d.runs.length} of {d.total} runs. Runs are kept for 30 days.
        </p>
      )}
    </section>
  )
}

// ---- settings --------------------------------------------------------------------------------------------------------------------
export function SettingsTab({ data, canEdit, busy, onPauseAll, onResumeAll, onResetToken, onCopy }) {
  const live = data.rules.filter((r) => r.enabled).length,
    paused = data.rules.length - live
  const hooks = data.rules.filter((r) => ['webhook', 'form'].includes(r.triggerType) && r.hookToken)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const Row = ({ k, v }) => (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-2 text-sm last:border-0">
      <dt className="text-slate-500">{k}</dt>
      <dd className="text-right font-medium text-slate-800">{v}</dd>
    </div>
  )
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Automations in this project</h2>
        <dl className="mt-2">
          <Row k="Live" v={live} />
          <Row k="Paused or draft" v={paused} />
        </dl>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={quiet} disabled={!canEdit || busy || !live} onClick={onPauseAll}>
            Pause all
          </button>
          <button type="button" className={quiet} disabled={!canEdit || busy || !paused} onClick={onResumeAll}>
            Turn all on
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Turning on skips any automation that is not finished yet, and tells you which.</p>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Email and time</h2>
        <dl className="mt-2">
          <Row
            k="Email blocks"
            v={<span className={data.emailReady ? 'text-emerald-600' : 'text-amber-600'}>{data.emailReady ? 'Ready' : 'Not set up'}</span>}
          />
          <Row k="Schedules use your time zone" v={zone} />
        </dl>
        {!data.emailReady && <p className="mt-2 text-xs text-slate-500">Add SMTP_HOST (or RESEND_API_KEY) to backend/.env to send emails from automations.</p>}
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Limits</h2>
        <dl className="mt-2">
          <Row k="Blocks per automation" v="40" />
          <Row k="Emails per project per day" v="50 (up to 5 people each)" />
          <Row k="Longest wait" v="30 days" />
          <Row k="Run history kept" v="30 days" />
          <Row k="Runs per automation" v="60 a minute" />
        </dl>
      </section>
      <section className={card}>
        <h2 className="text-lg font-bold text-slate-900">Web addresses</h2>
        {!hooks.length ? (
          <p className="mt-2 text-sm text-slate-500">Automations that start from a webhook or a form get a secret address. They will be listed here.</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {hooks.map((r) => (
              <li key={r._id} className="text-sm">
                <p className="font-medium text-slate-800">
                  {r.name} <span className="font-normal text-slate-400">· {r.triggerType === 'form' ? 'form page' : 'webhook'}</span>
                </p>
                <div className="mt-1 flex gap-1.5">
                  <input
                    readOnly
                    aria-label={`Address of ${r.name}`}
                    className={`${control} font-mono text-[11px]`}
                    value={addressOf(r.triggerType, r.hookToken)}
                    onFocus={(e) => e.target.select()}
                  />
                  <button
                    type="button"
                    aria-label={`Copy address of ${r.name}`}
                    onClick={() => onCopy(addressOf(r.triggerType, r.hookToken))}
                    className={`${quiet} px-2`}
                  >
                    <Copy size={14} />
                  </button>
                </div>
                {canEdit && (
                  <button type="button" onClick={() => onResetToken(r)} className="mt-1 text-xs text-slate-500 underline hover:text-slate-800">
                    Make a new address
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
