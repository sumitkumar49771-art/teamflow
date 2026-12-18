import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import NoProjects from './NoProjects'
import { Background, Controls, MarkerType, ReactFlow, useEdgesState, useNodesState } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ArrowLeft, ChevronDown, Copy, Play, RefreshCw, Search, Trash2, Workflow as FlowIcon } from 'lucide-react'
import { api, API_URL } from '../api'
import { HANDLES, PALETTE, ROLES, SPEC, TASK_TRIGGERS, TONE, describe, isTrigger, nodeTypes, problemOf, uid, varsFor } from './flowParts'

const fld = 'mt-1.5 w-full rounded-md border border-white/10 bg-[#0f1217] px-3 py-2 text-[13px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none disabled:opacity-60'
const ring = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400'
const btn = `rounded-md border border-white/10 bg-[#1a1d24] px-3 py-1.5 text-[13px] hover:bg-[#222630] disabled:opacity-50 ${ring}`
const BADGE = { success: 'bg-emerald-500/15 text-emerald-400', failed: 'bg-red-500/15 text-red-400', waiting: 'bg-amber-400/15 text-amber-300', running: 'bg-blue-500/15 text-blue-400' }

const apiBase = () => (API_URL.startsWith('/') ? window.location.origin + API_URL : API_URL)
const toRF = (n) => ({ id: n.id, type: n.type === 'if' ? 'if' : 'card', position: { x: n.x, y: n.y }, data: { type: n.type, config: n.config || {} }, deletable: !isTrigger(n.type) })
const toEdge = (e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle || 'out', type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed, color: '#3b82f6', width: 14, height: 14 }, style: { stroke: '#3b82f6', strokeWidth: 1.5 } })
const toApi = (nodes, edges) => ({
  nodes: nodes.map((n) => ({ id: n.id, type: n.data.type, x: Math.round(n.position.x), y: Math.round(n.position.y), config: n.data.type === 'schedule' ? { ...n.data.config, tz: new Date().getTimezoneOffset() } : n.data.config })),
  edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle || 'out' })),
})
const newTrigger = () => ({ id: uid('t'), type: 'card', position: { x: 240, y: 20 }, data: { type: 'task_done', config: {} }, deletable: false })
const reaches = (edges, from, to) => { const seen = new Set(); const go = (id) => id === to || (!seen.has(id) && (seen.add(id), edges.some((e) => e.source === id && go(e.target)))); return go(from) }
const when = (d) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// The block canvas: every block, branch, loop, wait and webhook. `projectId` / `ruleId` open one automation directly; `onBack` shows a way back.
export default function WorkflowCanvas({ projectId, ruleId, onBack } = {}) {
  const [projects, setProjects] = useState([]); const [id, setId] = useState(''); const [loaded, setLoaded] = useState(false)
  const [data, setData] = useState({ rules: [], people: [], canEdit: false, isAdmin: false, emailReady: false })
  const [nodes, setNodes, onNodesChange] = useNodesState([]); const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [meta, setMeta] = useState({ name: 'New automation', enabled: false }); const [base, setBase] = useState(null)
  const [sel, setSel] = useState(''); const [tab, setTab] = useState('block'); const [msg, setMsg] = useState('')
  const [q, setQ] = useState(''); const [shut, setShut] = useState({})
  const [runs, setRuns] = useState(null); const [records, setRecords] = useState(null)
  const [json, setJson] = useState(''); const [jsonErr, setJsonErr] = useState(''); const [jsonOpen, setJsonOpen] = useState(true)
  const flow = useRef(null)
  const fail = (e) => setMsg(e.response?.data?.message || 'Something went wrong')
  const people = data.people

  const open = useCallback((r, { fit = true, keep } = {}) => {
    const ns = r ? r.nodes.map(toRF) : [newTrigger()], es = r ? r.edges.map(toEdge) : []
    const m = r ? { _id: r._id, name: r.name, enabled: r.enabled, hookToken: r.hookToken, nextRunAt: r.nextRunAt, runs: r.runs } : { name: 'New automation', enabled: false }
    setNodes(ns); setEdges(es); setMeta(m); setBase({ ns, es, m })
    setSel(ns.some((n) => n.id === keep) ? keep : ns.find((n) => isTrigger(n.data.type))?.id || '')
    setRuns(null); setRecords(null); setTab('block')
    setMsg(r?.legacy ? 'This automation came from the older editor. Saving converts it to this builder.' : '')
    if (fit) setTimeout(() => flow.current?.fitView({ padding: 0.3, maxZoom: 1 }), 80)
  }, [setNodes, setEdges])
  const load = (pid) => api.get(`/projects/${pid}/workflows`).then((r) => { setData(r.data); return r.data }).catch(fail)
  useEffect(() => { api.get('/brain').then((r) => { setProjects(r.data.projects); setId(projectId || r.data.projects[0]?._id || '') }).catch(fail).finally(() => setLoaded(true)) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (id) { open(null); load(id).then((d) => { const r = d?.rules.find((x) => x._id === ruleId); if (r) open(r) }) } }, [id, open]) // eslint-disable-line react-hooks/exhaustive-deps

  const selNode = nodes.find((n) => n.id === sel); const trigger = nodes.find((n) => isTrigger(n.data.type))
  const spec = selNode && SPEC[selNode.data.type]; const cfg = selNode?.data.config; const problem = selNode ? problemOf(selNode.data) : ''
  const vars = useMemo(() => varsFor(trigger?.data), [trigger])
  const shown = useMemo(() => nodes.map((n) => ({ ...n, selected: n.id === sel, data: { ...n.data, sub: describe(n.data, people), problem: problemOf(n.data), ...(isTrigger(n.data.type) && { live: meta.enabled }) } })), [nodes, sel, people, meta.enabled])
  useEffect(() => { if (sel && !nodes.some((n) => n.id === sel)) setSel(trigger?.id || '') }, [nodes, sel, trigger])

  // the block's settings as JSON, kept in step with the form (without reformatting while typing valid JSON)
  useEffect(() => {
    if (!cfg) return
    try { if (JSON.stringify(JSON.parse(json)) === JSON.stringify(cfg)) return } catch { /* not valid yet */ }
    setJson(JSON.stringify(cfg, null, 2)); setJsonErr('')
  }, [sel, cfg]) // eslint-disable-line react-hooks/exhaustive-deps
  const setCfg = (patch) => setNodes((ns) => ns.map((n) => (n.id === sel ? { ...n, data: { ...n.data, config: { ...n.data.config, ...patch } } } : n)))
  const editJson = (v) => {
    setJson(v)
    try { const o = JSON.parse(v); if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(); setNodes((ns) => ns.map((n) => (n.id === sel ? { ...n, data: { ...n.data, config: o } } : n))); setJsonErr('') } catch { setJsonErr('Not valid JSON yet. Changes apply once it is valid.') }
  }

  const add = (type, preset) => {
    if (!data.canEdit) return setMsg('Only the project owner or an admin can edit automations')
    const s = SPEC[type]
    if (s.trigger) {
      if (s.admin && !data.isAdmin) return setMsg('Only an admin can use the sign-up trigger')
      setNodes((ns) => ns.map((n) => (isTrigger(n.data.type) ? { ...n, data: { type, config: { ...s.init } } } : n))); setSel(trigger.id); setTab('block'); return setMsg('')
    }
    if (nodes.length >= 40) return setMsg('An automation can have at most 40 blocks')
    const from = nodes.find((n) => n.id === sel)
    const handle = from && (HANDLES[from.data.type] || ['out']).find((h) => !edges.some((e) => e.source === from.id && e.sourceHandle === h))
    let x = trigger.position.x, y = Math.max(...nodes.map((n) => n.position.y)) + 130
    if (from && handle) { x = from.position.x + ({ yes: -130, no: 130, each: -120, done: 120 }[handle] || 0); y = from.position.y + 130 }
    while (nodes.some((n) => Math.abs(n.position.x - x) < 150 && Math.abs(n.position.y - y) < 70)) y += 90
    const nid = uid()
    setNodes((ns) => [...ns, { id: nid, type: type === 'if' ? 'if' : 'card', position: { x, y }, data: { type, config: { ...s.init, ...preset } } }])
    if (from && handle) setEdges((es) => [...es, toEdge({ id: uid('e'), source: from.id, target: nid, sourceHandle: handle })])
    setSel(nid); setTab('block'); setMsg('')
  }
  const onConnect = useCallback((c) => setEdges((es) => (es.some((e) => e.source === c.source && e.target === c.target && e.sourceHandle === (c.sourceHandle || 'out')) ? es : [...es, toEdge({ id: uid('e'), source: c.source, target: c.target, sourceHandle: c.sourceHandle })])), [setEdges])
  const valid = useCallback((c) => { const t = nodes.find((n) => n.id === c.target); return !!t && c.source !== c.target && !isTrigger(t.data.type) && !reaches(edges, c.target, c.source) }, [nodes, edges])
  const removeBlock = () => { setNodes((ns) => ns.filter((n) => n.id !== sel)); setEdges((es) => es.filter((e) => e.source !== sel && e.target !== sel)) }

  const save = async (enabled) => {
    try {
      const r = await api.post(`/projects/${id}/workflows`, { _id: meta._id, name: meta.name, enabled, ...toApi(nodes, edges) })
      open(r.data, { fit: false, keep: sel }); setMsg(enabled ? 'Published. It runs from now on.' : 'Saved as a draft.'); load(id); return r.data
    } catch (e) { fail(e); return null }
  }
  const loadRuns = async (wid = meta._id) => { try { setRuns((await api.get(`/projects/${id}/workflows/${wid}/runs`)).data.runs) } catch (e) { fail(e); setRuns([]) } }
  useEffect(() => { if (tab === 'runs' && meta._id && runs === null) loadRuns() }, [tab, meta._id, runs]) // eslint-disable-line react-hooks/exhaustive-deps
  const testRun = async () => {
    if (!window.confirm('This runs the blocks for real, once, with sample data: emails are sent, tasks are created and web addresses are called. Continue?')) return
    const saved = await save(meta.enabled); if (!saved) return
    try {
      const r = await api.post(`/projects/${id}/workflows/${saved._id}/run`); setTab('runs'); await loadRuns(saved._id)
      setMsg(r.data.run.status === 'failed' ? 'The test run had a problem. Open the run to see which step.' : 'Test run finished.')
    } catch (e) { fail(e) }
  }
  const remove = async () => { if (!window.confirm('Delete this automation, its run history and saved records?')) return; try { await api.delete(`/projects/${id}/workflows`, { params: { rule: meta._id } }); open(null); load(id) } catch (e) { fail(e) } }
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); setMsg('Copied.') } catch { setMsg('Could not copy. Select the text and copy it yourself.') } }
  const resetToken = async () => { if (!window.confirm('Make a new address? The old one stops working right away.')) return; try { setMeta({ ...meta, hookToken: (await api.post(`/projects/${id}/workflows/${meta._id}/token`)).data.hookToken }) } catch (e) { fail(e) } }
  const showRecords = async () => { try { setRecords((await api.get(`/projects/${id}/workflows/${meta._id}/records`, { params: { table: cfg.table } })).data) } catch (e) { fail(e) } }

  const renderField = (f) => {
    if (f.show && !f.show(cfg)) return null
    const v = cfg[f.k] ?? ''; const on = (e) => setCfg({ [f.k]: f.kind === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })
    const opts = f.kind === 'person' ? [['', 'Choose a person'], ...ROLES.filter(([r]) => r !== '@assignee' || TASK_TRIGGERS.includes(trigger?.data.type)), ...people.map((p) => [p._id, p.name])] : f.options
    const input = opts ? <select className={fld} value={v} onChange={on}>{opts.map(([val, t]) => <option key={val} value={val}>{t}</option>)}</select>
      : f.kind === 'area' ? <textarea className={`${fld} resize-y ${f.mono ? 'font-mono text-xs' : ''}`} rows={f.rows || 3} value={v} onChange={on} placeholder={f.placeholder} spellCheck={false} />
        : <input className={fld} type={f.kind === 'number' ? 'number' : f.kind === 'time' ? 'time' : 'text'} min={f.min} value={v} onChange={on} placeholder={f.placeholder} list={f.list ? 'flow-vars' : undefined} />
    return <label key={f.k} className="block text-xs text-slate-300">{f.label}{input}{f.hint && <span className="mt-1 block text-[11px] text-slate-500">{f.hint}</span>}</label>
  }
  const address = (kind) => `${apiBase()}/${kind}/${meta.hookToken}`
  const lines = Math.max(json.split('\n').length, 3)
  const type = selNode?.data.type

  if (!loaded || !projects.length) return <NoProjects title="TeamFlow Automations" loading={!loaded} error={loaded ? msg : ''} />
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[.07] bg-[#12151a] text-slate-100">
      <header className="flex flex-wrap items-center gap-2 border-b border-white/[.07] px-4 py-3">
        {onBack && <button type="button" onClick={onBack} className={`${btn} inline-flex items-center gap-1.5`}><ArrowLeft size={14} />Automations</button>}
        <FlowIcon size={20} className="text-blue-400" /><h1 className="mr-auto text-[15px] font-semibold text-white">Advanced editor</h1>
        <select aria-label="Project" disabled={!!onBack} className={`${btn} max-w-[10rem]`} value={id} onChange={(e) => setId(e.target.value)}>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
        <select aria-label="Automation" className={`${btn} max-w-[12rem]`} value={meta._id || ''} onChange={(e) => open(e.target.value ? data.rules.find((r) => r._id === e.target.value) : null)}>
          <option value="">+ New automation</option>{data.rules.map((r) => <option key={r._id} value={r._id}>{r.name} ({r.enabled ? 'live' : 'draft'})</option>)}</select>
        {data.canEdit && <>
          <input aria-label="Automation name" value={meta.name} maxLength={100} onChange={(e) => setMeta({ ...meta, name: e.target.value })} className="w-40 rounded-md border border-white/10 bg-[#0f1217] px-2.5 py-1.5 text-[13px] focus:border-blue-500 focus:outline-none" />
          <button onClick={testRun} className={`${btn} inline-flex items-center gap-1.5`}><Play size={13} />Test run</button>
          <button onClick={() => save(false)} className={btn}>Save draft</button>
          <button onClick={() => save(true)} className={`rounded-md bg-blue-600 px-4 py-1.5 text-[13px] font-medium text-white hover:bg-blue-500 ${ring}`}>Publish</button></>}
      </header>
      {msg && <p role="status" className="border-b border-white/[.07] px-4 py-2 text-[13px] text-blue-300">{msg}</p>}

      <div className="grid gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_320px] xl:h-[680px] xl:grid-cols-[210px_minmax(0,1fr)_320px]">
        <aside className="order-2 rounded-xl border border-white/[.07] bg-[#16191f] p-3 lg:order-none lg:col-span-2 xl:col-span-1 xl:overflow-y-auto">
          <label className="relative block"><Search size={14} className="absolute left-2.5 top-2.5 text-slate-500" />
            <input aria-label="Search blocks" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="w-full rounded-md border border-white/10 bg-[#0f1217] py-2 pl-8 pr-2 text-[13px] placeholder:text-slate-500 focus:border-blue-500 focus:outline-none" /></label>
          {PALETTE.map(([cat, items]) => {
            const found = items.filter(([l]) => l.toLowerCase().includes(q.trim().toLowerCase())); if (!found.length) return null
            const closed = shut[cat] && !q
            return (
              <section key={cat} className="mt-4">
                <button onClick={() => setShut({ ...shut, [cat]: !shut[cat] })} aria-expanded={!closed} className={`flex w-full items-center justify-between text-xs font-medium text-slate-300 ${ring}`}>{cat}<ChevronDown size={14} className={`transition-transform ${closed ? '-rotate-90' : ''}`} /></button>
                {!closed && <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-3">
                  {found.map(([label, Icon, tone, t, preset]) => {
                    const off = !data.canEdit || (SPEC[t].admin && !data.isAdmin)
                    return (
                      <button key={label} disabled={off} onClick={() => add(t, preset)} title={off ? (data.canEdit ? 'Admins only' : 'Only the project owner or an admin can edit') : `Add: ${label}`}
                        className={`flex flex-col items-center gap-1 rounded-lg border bg-[#1a1d24] px-1 py-2 ${ring} ${type === t && !preset ? 'border-blue-500' : 'border-white/[.07]'} ${off ? 'cursor-not-allowed opacity-40' : 'hover:border-white/25'}`}>
                        <span className={`grid h-8 w-8 place-items-center rounded-lg ${TONE[tone]}`}><Icon size={17} /></span><span className="text-center text-[10px] leading-tight text-slate-300">{label}</span></button>)
                  })}
                </div>}
              </section>)
          })}
          <p className="mt-4 text-[11px] leading-snug text-slate-500">Click a block to add it under the selected one. Drag from a dot to connect blocks.</p>
        </aside>

        <div className="order-1 h-[420px] overflow-hidden lg:order-none lg:h-[560px] rounded-xl border border-white/[.07] bg-[#14171c] xl:h-full">
          <ReactFlow className="dark" style={{ background: 'transparent', colorScheme: 'dark' }} nodes={shown} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
            isValidConnection={valid} onNodeClick={(_e, n) => { setSel(n.id); setTab('block') }} onInit={(i) => { flow.current = i }} fitView fitViewOptions={{ padding: 0.3, maxZoom: 1 }} minZoom={0.4} maxZoom={1.6}
            nodesDraggable={data.canEdit} nodesConnectable={data.canEdit} deleteKeyCode={data.canEdit ? ['Backspace', 'Delete'] : null}>
            <Background gap={20} size={1} color="#2b303a" /><Controls showInteractive={false} />
          </ReactFlow>
        </div>

        <aside className="order-3 flex min-h-[420px] flex-col lg:order-none rounded-xl border border-white/[.07] bg-[#16191f] xl:min-h-0">
          <div role="tablist" className="flex border-b border-white/[.07] px-3 pt-2 text-[13px]">
            {[['block', 'Block'], ['runs', 'Runs']].map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`mr-4 border-b-2 pb-2 ${ring} ${tab === k ? 'border-blue-500 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>{t}</button>)}
          </div>
          {tab === 'block' && selNode && (
            <fieldset disabled={!data.canEdit} className="min-h-0 flex-1 space-y-3.5 overflow-y-auto p-4">
              <datalist id="flow-vars">{vars.map((v) => <option key={v} value={v} />)}</datalist>
              <div><p className="text-xs text-slate-400">Selected block</p><p className="text-[15px] font-semibold text-white">{spec.title}</p></div>
              {problem && <p className="rounded-md bg-amber-400/10 px-3 py-2 text-xs text-amber-300">{problem} before you publish.</p>}
              {spec.note && <p className="text-xs leading-snug text-slate-400">{spec.note}</p>}
              {isTrigger(type) && (
                <div className="flex items-center justify-between border-t border-white/[.07] pt-3 text-xs text-slate-300"><span>Automation is live</span>
                  <button type="button" role="switch" aria-checked={meta.enabled} aria-label="Automation is live" onClick={() => setMeta({ ...meta, enabled: !meta.enabled })} className={`relative h-5 w-9 rounded-full transition-colors disabled:opacity-60 ${ring} ${meta.enabled ? 'bg-blue-600' : 'bg-slate-600'}`}>
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${meta.enabled ? 'left-[18px]' : 'left-0.5'}`} /></button></div>)}
              {spec.fields?.map(renderField)}
              {type === 'schedule' && meta.enabled && meta.nextRunAt && <p className="text-xs text-slate-400">Next run: {when(meta.nextRunAt)}</p>}
              {(type === 'webhook' || type === 'form') && (meta.hookToken ? (
                <div className="space-y-2 text-xs">
                  <p className="text-slate-300">{type === 'form' ? 'Public form address' : 'Send a POST request to'}</p>
                  <div className="flex gap-1.5"><input readOnly aria-label="Address" value={address(type === 'form' ? 'forms' : 'hooks')} onFocus={(e) => e.target.select()} className={`${fld} mt-0 font-mono text-[11px]`} />
                    <button type="button" onClick={() => copy(address(type === 'form' ? 'forms' : 'hooks'))} aria-label="Copy address" className={`${btn} px-2`}><Copy size={13} /></button></div>
                  {type === 'webhook' && <code className="block break-all rounded-md bg-[#0f1217] p-2 text-[11px] text-slate-400">{`curl -X POST ${address('hooks')} -H "Content-Type: application/json" -d '{"name":"Ann"}'`}</code>}
                  <p className="text-slate-500">Anyone with this address can start the automation while it is live.</p>
                  <button type="button" onClick={resetToken} className="text-slate-400 underline hover:text-slate-200">Make a new address</button>
                </div>) : <p className="text-xs text-slate-400">Save the automation to get its address.</p>)}
              {type === 'email' && !data.emailReady && <p className="rounded-md bg-amber-400/10 px-3 py-2 text-xs text-amber-300">Email is not set up on the server yet. Add SMTP_HOST (or RESEND_API_KEY) to backend/.env first.</p>}
              {type === 'database' && meta._id && (
                <div className="space-y-2"><button type="button" onClick={showRecords} className={btn}>Show saved records</button>
                  {records && (records.records.length ? <><p className="text-xs text-slate-400">{records.total} saved. Newest first:</p>
                    <ul className="space-y-1">{records.records.map((r) => <li key={r.id} className="break-all rounded-md bg-[#0f1217] p-2 font-mono text-[11px] text-slate-300"><span className="text-slate-500">{when(r.createdAt)} </span>{JSON.stringify(r.data)}</li>)}</ul></> : <p className="text-xs text-slate-400">Nothing saved here yet.</p>)}</div>)}
              {!isTrigger(type) && (
                <div className="text-[11px] text-slate-500"><p>Use values with double braces. Click one to copy it:</p>
                  <div className="mt-1 flex flex-wrap gap-1">{[...vars, ...(type === 'loop' ? [] : ['item', 'index', 'http.status', 'http.body']).slice(0, 4)].map((v) => <button type="button" key={v} onClick={() => copy(`{{${v}}}`)} className={`rounded bg-[#0f1217] px-1.5 py-0.5 font-mono text-[10px] text-slate-400 hover:text-slate-200 ${ring}`}>{`{{${v}}}`}</button>)}</div></div>)}
              <div className="border-t border-white/[.07] pt-3">
                <button type="button" onClick={() => setJsonOpen(!jsonOpen)} aria-expanded={jsonOpen} className={`flex w-full items-center justify-between text-xs font-medium text-slate-300 ${ring}`}>Block JSON<ChevronDown size={14} className={`transition-transform ${jsonOpen ? '' : '-rotate-90'}`} /></button>
                {jsonOpen && <div className="mt-2 flex overflow-hidden rounded-md border border-white/10 bg-[#0f1217] font-mono text-[11px] leading-[18px]">
                  <div aria-hidden="true" className="select-none border-r border-white/[.07] px-2 py-2 text-right text-slate-600">{Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}</div>
                  <textarea aria-label="Block JSON" spellCheck={false} wrap="off" rows={lines} value={json} onChange={(e) => editJson(e.target.value)} className="min-w-0 flex-1 resize-none overflow-x-auto bg-transparent px-2 py-2 text-slate-300 focus:outline-none" /></div>}
                {jsonErr && <p className="mt-1 text-[11px] text-amber-300">{jsonErr}</p>}
              </div>
              {!data.canEdit && <p className="text-xs text-amber-300">Only the project owner or an admin can change this.</p>}
              {data.canEdit && !isTrigger(type) && <button type="button" onClick={removeBlock} className={`inline-flex items-center gap-1.5 text-[13px] text-red-400 hover:text-red-300 ${ring}`}><Trash2 size={13} />Delete this block</button>}
              {data.canEdit && meta._id && <button type="button" onClick={remove} className={`block text-[13px] text-red-400 hover:text-red-300 ${ring}`}>Delete the whole automation</button>}
            </fieldset>)}
          {tab === 'runs' && (
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
              <div className="flex items-center justify-between"><p className="text-xs text-slate-400">Latest runs{meta.runs ? ` · ${meta.runs} in total` : ''}</p>
                {meta._id && <button onClick={() => loadRuns()} aria-label="Refresh runs" className={`${btn} px-2`}><RefreshCw size={13} /></button>}</div>
              {!meta._id ? <p className="text-xs text-slate-400">Save the automation to see its runs.</p> : runs === null ? <p className="text-xs text-slate-400">Loading…</p> : !runs.length ? <p className="text-xs text-slate-400">Nothing has run yet. Try Test run.</p> : runs.map((r) => (
                <details key={r._id} className="rounded-lg border border-white/[.07] bg-[#1a1d24] text-xs">
                  <summary className={`flex cursor-pointer list-none items-center gap-2 px-3 py-2 ${ring}`}>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${BADGE[r.status]}`}>{r.status}</span><span className="min-w-0 flex-1 truncate text-slate-200">{r.test ? 'Test · ' : ''}{r.summary || r.trigger}</span><span className="shrink-0 text-slate-500">{when(r.startedAt)}</span></summary>
                  <ol className="space-y-1 border-t border-white/[.07] px-3 py-2">{r.steps.length ? r.steps.map((s, i) => <li key={i} className="flex gap-2"><span className={s.status === 'ok' ? 'text-emerald-400' : 'text-red-400'}>{s.status === 'ok' ? '✓' : '✗'}</span><span className="text-slate-300"><b className="font-medium text-slate-100">{s.label}</b> {s.message}</span></li>) : <li className="text-slate-500">No steps yet.</li>}</ol>
                </details>))}
            </div>)}
          {data.canEdit && <div className="flex gap-2 border-t border-white/[.07] p-3">
            <button onClick={() => save(meta.enabled)} className={`flex-1 rounded-md bg-blue-600 py-2 text-[13px] font-medium text-white hover:bg-blue-500 ${ring}`}>Save changes</button>
            <button onClick={() => { if (!base) return; setNodes(base.ns); setEdges(base.es); setMeta(base.m); setMsg('') }} className={`flex-1 rounded-md border border-white/10 bg-[#1a1d24] py-2 text-[13px] hover:bg-[#222630] ${ring}`}>Cancel</button></div>}
        </aside>
      </div>
    </div>
  )
}
