// The middle and right columns of Workflow Automation: the builder (palette + canvas) and the workflow / block details.
// All state lives in flowEditor.js (useFlowEditor); this file only draws it and reports clicks.
import { useEffect, useRef, useState } from 'react'
import { Background, ReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ChevronDown, Copy, FlaskConical, Maximize2, Minus, Play, Plus, Redo2, Save, Search, Send, Settings2, Trash2, Undo2, Zap } from 'lucide-react'
import { api } from '../api'
import { PALETTE, ROLES, SPEC, TASK_TRIGGERS, TONE, isTrigger, problemOf, nodeTypes } from './flowParts'
import { Switch, addressOf, card, control, primary, quiet, when } from './automationViews'
import * as S from './simple'

const fld = `mt-1.5 ${control} text-[13px]`
const spin = <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />

// "Test Run" with two choices: a safe preview, or a real run
function TestMenu({ disabled, busy, onPreview, onRun }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return undefined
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
      <button type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className={`${quiet} !px-3.5`}>
        {busy === 'preview' || busy === 'test' ? spin : <Play size={15} />}Test Run
        <ChevronDown size={14} className="opacity-60" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onPreview()
            }}
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50"
          >
            <FlaskConical size={16} className="mt-0.5 shrink-0 text-blue-600" />
            <span>
              <span className="block text-sm font-medium text-slate-800">Preview</span>
              <span className="block text-xs text-slate-500">Shows what would happen. Nothing is saved or sent.</span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onRun()
            }}
            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50"
          >
            <Play size={16} className="mt-0.5 shrink-0 text-emerald-600" />
            <span>
              <span className="block text-sm font-medium text-slate-800">Run for real, once</span>
              <span className="block text-xs text-slate-500">Saves a draft, then runs it with sample data.</span>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}

export function BuilderCard({ ed, onPick, onUnpick, onPreview, onRun, onDraft, onPublish }) {
  const [q, setQ] = useState('')
  const [zoom, setZoom] = useState(100)
  const wrap = useRef(null)
  const needle = q.trim().toLowerCase()
  const type = ed.selNode?.data.type
  const off = (t) => !ed.canEdit || (SPEC[t].admin && !ed.isAdmin)
  const drop = (e) => {
    e.preventDefault()
    const raw = e.dataTransfer.getData('application/tf-block')
    if (!raw || !ed.canEdit) return
    try {
      const { type: t, preset } = JSON.parse(raw)
      ed.add(t, preset, ed.flow.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
      onPick?.()
    } catch {
      /* not one of ours */
    }
  }
  const over = (e) => {
    if (ed.canEdit && e.dataTransfer.types.includes('application/tf-block')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }
  const tool = 'grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:hover:bg-transparent'
  return (
    <section className={`${card} overflow-hidden !p-0`} aria-label="Automation builder">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30">
          <Zap size={22} />
        </span>
        <div className="min-w-0 mr-auto">
          <h2 className="text-lg font-bold leading-tight text-slate-900">Automation Builder</h2>
          <p className="text-xs text-slate-500">Design, test, and manage your workflow visually.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TestMenu disabled={!ed.canEdit || !!ed.busy} busy={ed.busy} onPreview={onPreview} onRun={onRun} />
          <button type="button" disabled={!ed.canEdit || !!ed.busy} onClick={onDraft} className={`${quiet} !px-3.5`}>
            <Save size={15} />
            Save Draft
          </button>
          <button type="button" disabled={!ed.canEdit || !!ed.busy} onClick={onPublish} className={`${primary} !px-4`}>
            {ed.busy === 'save' ? spin : <Send size={15} />}Publish Workflow
          </button>
        </div>
      </header>

      <div className="flex flex-col md:flex-row">
        <nav
          aria-label="Blocks"
          className="max-h-52 shrink-0 overflow-y-auto border-b border-slate-100 bg-slate-50/60 p-3 md:h-[620px] md:max-h-none md:w-[11.5rem] md:border-b-0 md:border-r"
        >
          <label className="relative block">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              aria-label="Search blocks"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search blocks…"
              className={`${control} !py-1.5 pl-8 text-xs`}
            />
          </label>
          {PALETTE.map(([cat, items]) => {
            const found = items.filter(([l]) => l.toLowerCase().includes(needle))
            if (!found.length) return null
            return (
              <section key={cat} className="mt-3">
                <h3 className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">{cat}</h3>
                <ul className="mt-1.5 grid grid-cols-2 gap-1.5 md:grid-cols-1">
                  {found.map(([label, Icon, tone, t, preset]) => (
                    <li key={label}>
                      <button
                        type="button"
                        disabled={off(t)}
                        draggable={!off(t)}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/tf-block', JSON.stringify({ type: t, preset }))
                          e.dataTransfer.effectAllowed = 'copy'
                        }}
                        onClick={() => {
                          ed.add(t, preset)
                          onPick?.()
                        }}
                        title={
                          off(t)
                            ? ed.canEdit
                              ? 'Admins only'
                              : 'Only the project owner or an admin can edit'
                            : `Click to add under the selected block, or drag onto the board: ${label}`
                        }
                        className={`flex w-full items-center gap-2 rounded-lg border bg-white px-2 py-1.5 text-left text-xs font-medium text-slate-700 shadow-sm shadow-slate-200/60 hover:border-blue-300 hover:bg-blue-50/50 disabled:cursor-not-allowed disabled:opacity-45 ${type === t && !preset ? 'border-blue-400' : 'border-slate-200'} ${off(t) ? '' : 'cursor-grab active:cursor-grabbing'}`}
                      >
                        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md ${TONE[tone]}`}>
                          <Icon size={14} />
                        </span>
                        <span className="min-w-0 leading-tight">{label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
          <p className="mt-3 px-1 text-[11px] leading-snug text-slate-400">
            Drag a block onto the board, or click it to add under the selected one. Connect blocks by dragging from a dot.
          </p>
        </nav>

        <div ref={wrap} onDrop={drop} onDragOver={over} className="relative h-[460px] min-w-0 bg-slate-50/40 md:h-[620px] md:flex-1">
          <div
            className="absolute right-3 top-3 z-10 flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-md shadow-slate-300/40"
            role="toolbar"
            aria-label="Board tools"
          >
            <button type="button" className={tool} disabled={!ed.canEdit || !ed.canUndo} onClick={ed.undo} aria-label="Undo" title="Undo">
              <Undo2 size={16} />
            </button>
            <button type="button" className={tool} disabled={!ed.canEdit || !ed.canRedo} onClick={ed.redo} aria-label="Redo" title="Redo">
              <Redo2 size={16} />
            </button>
            <span className="mx-1 h-5 w-px bg-slate-200" />
            <button type="button" className={tool} onClick={() => ed.flow.current?.zoomOut({ duration: 150 })} aria-label="Zoom out" title="Zoom out">
              <Minus size={16} />
            </button>
            <span className="w-11 text-center text-xs font-semibold tabular-nums text-slate-700" aria-live="polite">
              {zoom}%
            </span>
            <button type="button" className={tool} onClick={() => ed.flow.current?.zoomIn({ duration: 150 })} aria-label="Zoom in" title="Zoom in">
              <Plus size={16} />
            </button>
            <span className="mx-1 h-5 w-px bg-slate-200" />
            <button type="button" className={tool} onClick={() => ed.fit(0)} aria-label="Fit to screen" title="Fit to screen">
              <Maximize2 size={15} />
            </button>
          </div>
          <ReactFlow
            colorMode="light"
            style={{ background: 'transparent', colorScheme: 'light' }}
            nodes={ed.shown.nodes}
            edges={ed.shown.edges}
            nodeTypes={nodeTypes}
            onNodesChange={ed.changeNodes}
            onEdgesChange={ed.changeEdges}
            onConnect={ed.onConnect}
            isValidConnection={ed.valid}
            onNodeClick={(_e, n) => {
              if (n.type === 'end') return
              ed.setSel(n.id)
              onPick?.()
            }}
            onPaneClick={() => onUnpick?.()}
            onNodeDragStart={() => ed.snap()}
            onInit={(i) => {
              ed.flow.current = i
            }}
            onMove={(_e, vp) => setZoom(Math.round(vp.zoom * 100))}
            fitView
            fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
            minZoom={0.3}
            maxZoom={1.6}
            nodesDraggable={ed.canEdit}
            nodesConnectable={ed.canEdit}
            deleteKeyCode={ed.canEdit ? ['Backspace', 'Delete'] : null}
          >
            <Background gap={22} size={1.4} color="#cbd5e1" />
          </ReactFlow>
        </div>
      </div>
    </section>
  )
}

// ---- right column ----------------------------------------------------------------------------------------------------------------
const Label = ({ children }) => <span className="text-xs font-medium text-slate-600">{children}</span>
const Static = ({ children }) => <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] text-slate-700">{children}</div>

// how often it runs, from the trigger: only a schedule repeats by itself
const frequency = (t) =>
  !t
    ? '—'
    : t.data.type === 'schedule'
      ? t.data.config.mode === 'daily'
        ? `Every day at ${t.data.config.at || '09:00'}`
        : `Every ${t.data.config.every || 60} minutes`
      : 'When triggered'

function BlockSettings({ ed, data, copy, onResetToken, onDeleteAutomation }) {
  const [records, setRecords] = useState(null)
  const [json, setJson] = useState('')
  const [jsonErr, setJsonErr] = useState('')
  const { selNode, meta, people, vars } = ed
  const spec = selNode && SPEC[selNode.data.type]
  const cfg = selNode?.data.config
  const type = selNode?.data.type
  useEffect(() => {
    setRecords(null)
  }, [ed.sel])
  // the block's settings as JSON, kept in step with the form (without reformatting while typing valid JSON)
  useEffect(() => {
    if (!cfg) return
    try {
      if (JSON.stringify(JSON.parse(json)) === JSON.stringify(cfg)) return
    } catch {
      /* not valid yet */
    }
    setJson(JSON.stringify(cfg, null, 2))
    setJsonErr('')
  }, [ed.sel, cfg]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!selNode) return <p className="text-sm text-slate-500">Click a block on the board to change its settings.</p>
  const problem = problemOf(selNode.data)
  const editJson = (v) => {
    setJson(v)
    try {
      const o = JSON.parse(v)
      if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error()
      ed.setCfgAll(o)
      setJsonErr('')
    } catch {
      setJsonErr('Not valid JSON yet. Changes apply once it is valid.')
    }
  }
  const renderField = (f) => {
    if (f.show && !f.show(cfg)) return null
    const v = cfg[f.k] ?? ''
    const on = (e) => ed.setCfg({ [f.k]: f.kind === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })
    const opts =
      f.kind === 'person'
        ? [
            ['', 'Choose a person'],
            ...ROLES.filter(([r]) => r !== '@assignee' || TASK_TRIGGERS.includes(ed.trigger?.data.type)),
            ...people.map((p) => [p._id, p.name]),
          ]
        : f.options
    const input = opts ? (
      <select className={fld} value={v} onChange={on}>
        {opts.map(([val, t]) => (
          <option key={val} value={val}>
            {t}
          </option>
        ))}
      </select>
    ) : f.kind === 'area' ? (
      <textarea
        className={`${fld} resize-y ${f.mono ? 'font-mono text-xs' : ''}`}
        rows={f.rows || 3}
        value={v}
        onChange={on}
        placeholder={f.placeholder}
        spellCheck={false}
      />
    ) : (
      <input
        className={fld}
        type={f.kind === 'number' ? 'number' : f.kind === 'time' ? 'time' : 'text'}
        min={f.min}
        value={v}
        onChange={on}
        placeholder={f.placeholder}
        list={f.list ? 'flow-vars' : undefined}
      />
    )
    return (
      <label key={f.k} className="block">
        <Label>{f.label}</Label>
        {input}
        {f.hint && <span className="mt-1 block text-[11px] text-slate-400">{f.hint}</span>}
      </label>
    )
  }
  const addr = (kind) => addressOf(kind, meta.hookToken)
  const showRecords = async () => {
    try {
      setRecords((await api.get(`/projects/${ed.projectId}/workflows/${meta._id}/records`, { params: { table: cfg.table } })).data)
    } catch (e) {
      ed.fail(e)
    }
  }
  const lines = Math.max(json.split('\n').length, 3)
  return (
    <fieldset disabled={!ed.canEdit} className="min-w-0 space-y-3.5">
      <datalist id="flow-vars">
        {vars.map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      <div className="flex items-center gap-2.5">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${TONE[spec.tone]}`}>
          <spec.Icon size={18} />
        </span>
        <div>
          <p className="text-xs text-slate-500">Selected block</p>
          <p className="text-[15px] font-semibold leading-tight text-slate-900">{spec.title}</p>
        </div>
      </div>
      {problem && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">{problem} before you publish.</p>}
      {spec.note && <p className="text-xs leading-snug text-slate-500">{spec.note}</p>}
      {spec.fields?.map(renderField)}
      {type === 'schedule' && meta.enabled && meta.nextRunAt && <p className="text-xs text-slate-500">Next run: {when(meta.nextRunAt)}</p>}
      {(type === 'webhook' || type === 'form') &&
        (meta.hookToken ? (
          <div className="space-y-2 text-xs">
            <p className="text-slate-600">{type === 'form' ? 'Public form address' : 'Send a POST request to'}</p>
            <div className="flex gap-1.5">
              <input readOnly aria-label="Address" value={addr(type)} onFocus={(e) => e.target.select()} className={`${control} font-mono text-[11px]`} />
              <button type="button" onClick={() => copy(addr(type))} aria-label="Copy address" className={`${quiet} px-2`}>
                <Copy size={14} />
              </button>
            </div>
            {type === 'webhook' && (
              <code className="block break-all rounded-lg bg-slate-100 p-2 text-[11px] text-slate-600">{`curl -X POST ${addr(type)} -H "Content-Type: application/json" -d '{"name":"Ann"}'`}</code>
            )}
            <p className="text-slate-400">Anyone with this address can start the automation while it is live.</p>
            <button type="button" onClick={onResetToken} className="text-slate-500 underline hover:text-slate-800">
              Make a new address
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Save the automation to get its address.</p>
        ))}
      {type === 'email' && !data.emailReady && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          Email is not set up on the server yet. Add SMTP_HOST (or RESEND_API_KEY) to backend/.env first.
        </p>
      )}
      {type === 'database' && meta._id && (
        <div className="space-y-2">
          <button type="button" onClick={showRecords} className={quiet}>
            Show saved records
          </button>
          {records &&
            (records.records.length ? (
              <>
                <p className="text-xs text-slate-500">{records.total} saved. Newest first:</p>
                <ul className="space-y-1">
                  {records.records.map((r) => (
                    <li key={r.id} className="break-all rounded-lg bg-slate-100 p-2 font-mono text-[11px] text-slate-600">
                      <span className="text-slate-400">{when(r.createdAt)} </span>
                      {JSON.stringify(r.data)}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-xs text-slate-500">Nothing saved yet.</p>
            ))}
        </div>
      )}
      {!isTrigger(type) && (
        <div className="text-[11px] text-slate-400">
          <p>Use values with double braces. Click one to copy it:</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {[...vars, ...(type === 'loop' ? [] : ['item', 'index', 'http.status', 'http.body']).slice(0, 4)].map((v) => (
              <button
                type="button"
                key={v}
                onClick={() => copy(`{{${v}}}`)}
                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 hover:bg-slate-200"
              >{`{{${v}}}`}</button>
            ))}
          </div>
        </div>
      )}
      <details className="border-t border-slate-100 pt-3">
        <summary className="cursor-pointer text-xs font-medium text-slate-600">Block JSON (advanced)</summary>
        <div className="mt-2 flex overflow-hidden rounded-lg border border-slate-200 bg-slate-50 font-mono text-[11px] leading-[18px]">
          <div aria-hidden="true" className="select-none border-r border-slate-200 px-2 py-2 text-right text-slate-400">
            {Array.from({ length: lines }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
          <textarea
            aria-label="Block JSON"
            spellCheck={false}
            wrap="off"
            rows={lines}
            value={json}
            onChange={(e) => editJson(e.target.value)}
            className="min-w-0 flex-1 resize-none overflow-x-auto bg-transparent px-2 py-2 text-slate-700 focus:outline-none"
          />
        </div>
        {jsonErr && <p className="mt-1 text-[11px] text-amber-600">{jsonErr}</p>}
      </details>
      {!ed.canEdit && <p className="text-xs text-amber-600">Only the project owner or an admin can change this.</p>}
      {ed.canEdit && !isTrigger(type) && (
        <button type="button" onClick={ed.removeBlock} className="inline-flex items-center gap-1.5 text-[13px] text-red-600 hover:text-red-700">
          <Trash2 size={13} />
          Delete this block
        </button>
      )}
      {ed.canEdit && meta._id && (
        <button type="button" onClick={onDeleteAutomation} className="block text-[13px] text-red-600 hover:text-red-700">
          Delete the whole automation
        </button>
      )}
    </fieldset>
  )
}

export function DetailsPanel({ ed, panel, setPanel, data, people, copy, onResetToken, onDeleteAutomation, onUpdate }) {
  const sentence = S.sentenceOf(
    { nodes: ed.nodes.map((n) => ({ id: n.id, type: n.data.type, x: n.position.x, y: n.position.y, config: n.data.config })), edges: ed.edges },
    people
  )
  const tab = (k, label, Icon) => (
    <button
      key={k}
      type="button"
      role="tab"
      aria-selected={panel === k}
      onClick={() => setPanel(k)}
      className={`inline-flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-2 text-sm font-semibold ${panel === k ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
    >
      <Icon size={16} />
      {label}
    </button>
  )
  return (
    <section className={card} aria-label="Workflow details">
      <div role="tablist" className="-mx-1 mb-3 flex border-b border-slate-100">
        {tab('details', 'Workflow Details', Settings2)}
        {tab('block', 'Block', Zap)}
      </div>
      {panel === 'details' ? (
        <fieldset disabled={!ed.canEdit} className="space-y-3.5">
          <label className="block">
            <Label>Workflow Name</Label>
            <input aria-label="Workflow name" className={fld} maxLength={100} value={ed.meta.name} onChange={(e) => ed.rename(e.target.value)} />
          </label>
          <div>
            <Label>Description</Label>
            <Static>{sentence || 'Add a trigger and an action to see what this does.'}</Static>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label>Status</Label>
            <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <Switch
                on={ed.meta.enabled}
                disabled={!ed.canEdit}
                onClick={() => ed.setMeta((m) => ({ ...m, enabled: !m.enabled }))}
                label={`Workflow is ${ed.meta.enabled ? 'active' : 'paused'}`}
              />
              {ed.meta.enabled ? 'Active' : 'Paused'}
            </span>
          </div>
          <div>
            <Label>Run Frequency</Label>
            <Static>{frequency(ed.trigger)}</Static>
          </div>
          <div>
            <Label>Access</Label>
            <Static>Project members see it. Only the owner and admins can edit.</Static>
          </div>
          {ed.canEdit && (
            <button type="button" onClick={onUpdate} disabled={!!ed.busy || (!ed.dirty && !!ed.meta._id)} className={`${primary} w-full !py-2.5`}>
              {ed.busy === 'save' ? spin : <Save size={16} />}
              {ed.meta._id ? 'Update Workflow' : 'Save Workflow'}
            </button>
          )}
          {ed.canEdit && ed.meta._id && !ed.dirty && <p className="text-center text-[11px] text-slate-400">Everything is saved.</p>}
          {!ed.canEdit && <p className="text-xs text-amber-600">Only the project owner or an admin can change this.</p>}
        </fieldset>
      ) : (
        <BlockSettings ed={ed} data={data} copy={copy} onResetToken={onResetToken} onDeleteAutomation={onDeleteAutomation} />
      )}
    </section>
  )
}
