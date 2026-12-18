import { useCallback, useEffect, useRef, useState } from 'react'
import { CopyPlus, ExternalLink, Eye, History, LayoutTemplate, Pencil, Play, Plus, Search, Settings as Cog, Trash2, Zap } from 'lucide-react'
import NoProjects from './NoProjects'
import WorkflowCanvas from './WorkflowCanvas'
import { api } from '../api'
import { ask } from '../ui'
import { problemOf } from './flowParts'
import { Banner, Builder, DetailsModal, HistoryTab, RuleRow, SettingsTab, TemplateCard, card, control, primary } from './automationViews'
import * as S from './simple'

// "Workflow Automation": the simple screen (rules, templates, a trigger -> condition -> action builder, run history, settings).
// Anything with branches, loops, waits or a drawing board opens in WorkflowCanvas, the advanced editor.
const TABS = [['mine', 'My Automations', Zap], ['templates', 'Templates', LayoutTemplate], ['history', 'Execution History', History], ['settings', 'Settings', Cog]]
const tz = () => new Date().getTimezoneOffset()

export default function Workflows() {
  const [projects, setProjects] = useState([]); const [id, setId] = useState(''); const [loaded, setLoaded] = useState(false)
  const [data, setData] = useState({ rules: [], people: [], canEdit: false, isAdmin: false, emailReady: false })
  const [tab, setTab] = useState('mine'); const [draft, setDraft] = useState(S.blankDraft); const [tried, setTried] = useState(false); const [saving, setSaving] = useState(false)
  const [q, setQ] = useState(''); const [msg, setMsg] = useState(null); const [canvas, setCanvas] = useState(null); const [detail, setDetail] = useState(null)
  const [busyId, setBusyId] = useState(''); const [bulk, setBulk] = useState(false); const [runsKey, setRunsKey] = useState(0); const [histRule, setHistRule] = useState('')
<<<<<<< HEAD
=======
  const [result, setResult] = useState(null); const [sample, setSample] = useState('High'); const [acting, setActing] = useState('')
>>>>>>> a348609 (Add preview, builder test run and wait action)
  const nameRef = useRef(null); const builderRef = useRef(null)
  const { rules, people, canEdit } = data; const url = `/projects/${id}/workflows`

  const note = useCallback((text, kind = 'ok') => setMsg({ text, kind }), [])
  const fail = useCallback((e) => note(e.response?.data?.message || 'Something went wrong', 'error'), [note])
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 7000); return () => clearTimeout(t) }, [msg])
  const load = useCallback((pid = id) => api.get(`/projects/${pid}/workflows`).then((r) => { setData(r.data); return r.data }).catch(fail), [id, fail])

  useEffect(() => { api.get('/brain').then((r) => { setProjects(r.data.projects); setId(r.data.projects[0]?._id || '') }).catch(fail).finally(() => setLoaded(true)) }, [fail])
  useEffect(() => { if (id) { setDraft(S.blankDraft()); setTried(false); setCanvas(null); load(id) } }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const toBuilder = () => setTimeout(() => { builderRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); nameRef.current?.focus?.({ preventScroll: true }) }, 60)
<<<<<<< HEAD
  const newDraft = () => { setDraft(S.blankDraft()); setTried(false); setTab('mine'); toBuilder() }
  const useTemplate = (t) => { setDraft(S.draftFromTemplate(t)); setTried(false); setTab('mine'); note('Template loaded. Check the details, then press Save Automation.'); toBuilder() }
  const edit = (r) => {
    const d = S.fromRule(r)
    if (!d) { note('This automation has branches, loops or waits, so it opens in the advanced editor.'); return setCanvas({ ruleId: r._id }) }
    setDraft(d); setTried(false); setTab('mine'); toBuilder()
=======
  const newDraft = () => { setResult(null); setDraft(S.blankDraft()); setTried(false); setTab('mine'); toBuilder() }
  const useTemplate = (t) => { setResult(null); setDraft(S.draftFromTemplate(t)); setTried(false); setTab('mine'); note('Template loaded. Check the details, then press Save Automation.'); toBuilder() }
  const edit = (r) => {
    const d = S.fromRule(r)
    if (!d) { note('This automation has branches, loops or waits, so it opens in the advanced editor.'); return setCanvas({ ruleId: r._id }) }
    setResult(null); setDraft(d); setTried(false); setTab('mine'); toBuilder()
>>>>>>> a348609 (Add preview, builder test run and wait action)
  }

  const save = async () => {
    setTried(true)
    const issue = [!draft.name.trim() && 'Give the rule a name', ...[draft.trigger, ...draft.actions].map((b) => problemOf(b))].find(Boolean)
    if (issue) return note(`${issue} before you save.`, 'error')
    setSaving(true)
    try {
      const { nodes, edges } = S.toGraph(draft, tz())
      const r = await api.post(url, { _id: draft._id, name: draft.name.trim(), enabled: draft.enabled, nodes, edges })
      // webhook and form automations stay open: their secret address only exists after the first save
<<<<<<< HEAD
      setDraft(['webhook', 'form'].includes(draft.trigger.type) ? S.fromRule(r.data) : S.blankDraft()); setTried(false)
=======
      setResult(null); setDraft(['webhook', 'form'].includes(draft.trigger.type) ? S.fromRule(r.data) : S.blankDraft()); setTried(false)
>>>>>>> a348609 (Add preview, builder test run and wait action)
      note(`“${r.data.name}” saved${r.data.enabled ? ' and running.' : ' as a draft.'}`)
      await load()
    } catch (e) { fail(e) } finally { setSaving(false) }
  }
  const advanced = async () => {
    if (draft._id) return setCanvas({ ruleId: draft._id })
    if (!draft.name.trim()) { setTried(true); return note('Give the rule a name first. It is saved as a draft, then opens in the advanced editor.', 'error') }
    try { const { nodes, edges } = S.toGraph(draft, tz()); setCanvas({ ruleId: (await api.post(url, { name: draft.name.trim(), enabled: false, nodes, edges })).data._id }) } catch (e) { fail(e) }
  }

<<<<<<< HEAD
  const post = (r, patch) => api.post(url, { _id: r._id, name: r.name, enabled: r.enabled, nodes: r.nodes, edges: r.edges, ...patch })
  const toggle = async (r) => {
    setBusyId(r._id); setData((d) => ({ ...d, rules: d.rules.map((x) => (x._id === r._id ? { ...x, enabled: !x.enabled } : x)) }))
    try { await post(r, { enabled: !r.enabled }); note(`“${r.name}” is ${r.enabled ? 'paused' : 'on'}.`) } catch (e) { fail(e) } finally { setBusyId(''); load() }
  }
  const bulkSet = async (enabled) => {
    setBulk(true); let done = 0; const skipped = []
    for (const r of rules.filter((x) => x.enabled !== enabled)) { try { await post(r, { enabled }); done++ } catch (e) { skipped.push(`${r.name} (${e.response?.data?.message || 'error'})`) } }
    setBulk(false); await load()
    note(`${done} automation${done === 1 ? '' : 's'} ${enabled ? 'turned on' : 'paused'}.${skipped.length ? ` Skipped: ${skipped.join('; ')}` : ''}`, skipped.length ? 'error' : 'ok')
  }
  const duplicate = async (r) => { try { await api.post(url, { name: `Copy of ${r.name}`.slice(0, 100), enabled: false, nodes: r.nodes, edges: r.edges }); note(`Copied as a draft. Turn it on when it is ready.`); load() } catch (e) { fail(e) } }
  const remove = async (r) => {
    if (!await ask(`Delete “${r.name}”, its run history and saved records?`, { title: 'Delete automation', confirmLabel: 'Delete' })) return
    try { await api.delete(url, { params: { rule: r._id } }); if (draft._id === r._id) setDraft(S.blankDraft()); note(`“${r.name}” deleted.`); load() } catch (e) { fail(e) }
  }
  const test = async (r) => {
    if (!await ask('This runs the steps for real, once, with sample data: notifications are sent, tasks are created, the project status changes and web addresses are called. Continue?', { title: 'Test run', confirmLabel: 'Run test', danger: false })) return
    try {
=======
  // Preview: what the blocks would do with a sample task. Nothing is saved or changed, so it works before saving.
  const preview = async (priority = sample) => {
    setActing('preview')
    try {
      const { nodes, edges } = S.toGraph(draft, tz()); const r = (await api.post(`${url}/preview`, { nodes, edges, sample: { priority } })).data
      setResult({ kind: 'preview', ...r })
    } catch (e) { fail(e) } finally { setActing('') }
  }
  // Test run from the builder: saves what you have (as a draft when it is new), then really runs it once with sample data.
  const testDraft = async () => {
    setTried(true)
    const issue = [!draft.name.trim() && 'Give the rule a name', ...[draft.trigger, ...draft.actions].map((b) => problemOf(b))].find(Boolean)
    if (issue) return note(`${issue} before a test run.`, 'error')
    if (!await ask('This saves the automation (as a draft if it is new), then runs the steps for real, once, with sample data: notifications are sent, tasks are created, the project status changes and web addresses are called. Continue?', { title: 'Test run', confirmLabel: 'Run test', danger: false })) return
    setActing('test')
    try {
      const { nodes, edges } = S.toGraph(draft, tz())
      const saved = (await api.post(url, { _id: draft._id, name: draft.name.trim(), enabled: draft._id ? draft.enabled : false, nodes, edges })).data
      setDraft((d) => ({ ...d, _id: saved._id, hookToken: saved.hookToken }))
      const run = (await api.post(`${url}/${saved._id}/run`)).data.run
      setResult({ kind: 'run', status: run.status, steps: run.steps.map((s) => ({ status: s.status, label: s.label, message: s.message })) })
      note(draft._id ? 'Test run finished.' : 'Saved as a draft for the test. Press Save Automation to turn it on.', run.status === 'failed' ? 'error' : 'ok')
      setRunsKey((k) => k + 1); load()
    } catch (e) { fail(e) } finally { setActing('') }
  }
  const changeDraft = (d) => { setResult(null); setDraft(d) }

  const post = (r, patch) => api.post(url, { _id: r._id, name: r.name, enabled: r.enabled, nodes: r.nodes, edges: r.edges, ...patch })
  const toggle = async (r) => {
    setBusyId(r._id); setData((d) => ({ ...d, rules: d.rules.map((x) => (x._id === r._id ? { ...x, enabled: !x.enabled } : x)) }))
    try { await post(r, { enabled: !r.enabled }); note(`“${r.name}” is ${r.enabled ? 'paused' : 'on'}.`) } catch (e) { fail(e) } finally { setBusyId(''); load() }
  }
  const bulkSet = async (enabled) => {
    setBulk(true); let done = 0; const skipped = []
    for (const r of rules.filter((x) => x.enabled !== enabled)) { try { await post(r, { enabled }); done++ } catch (e) { skipped.push(`${r.name} (${e.response?.data?.message || 'error'})`) } }
    setBulk(false); await load()
    note(`${done} automation${done === 1 ? '' : 's'} ${enabled ? 'turned on' : 'paused'}.${skipped.length ? ` Skipped: ${skipped.join('; ')}` : ''}`, skipped.length ? 'error' : 'ok')
  }
  const duplicate = async (r) => { try { await api.post(url, { name: `Copy of ${r.name}`.slice(0, 100), enabled: false, nodes: r.nodes, edges: r.edges }); note(`Copied as a draft. Turn it on when it is ready.`); load() } catch (e) { fail(e) } }
  const remove = async (r) => {
    if (!await ask(`Delete “${r.name}”, its run history and saved records?`, { title: 'Delete automation', confirmLabel: 'Delete' })) return
    try { await api.delete(url, { params: { rule: r._id } }); if (draft._id === r._id) setDraft(S.blankDraft()); note(`“${r.name}” deleted.`); load() } catch (e) { fail(e) }
  }
  const test = async (r) => {
    if (!await ask('This runs the steps for real, once, with sample data: notifications are sent, tasks are created, the project status changes and web addresses are called. Continue?', { title: 'Test run', confirmLabel: 'Run test', danger: false })) return
    try {
>>>>>>> a348609 (Add preview, builder test run and wait action)
      const x = (await api.post(`${url}/${r._id}/run`)).data.run
      note(x.status === 'failed' ? 'The test run had a problem. Open Execution History to see which step.' : 'Test run finished. See Execution History for each step.', x.status === 'failed' ? 'error' : 'ok')
      setRunsKey((k) => k + 1); load()
    } catch (e) { fail(e) }
  }
  const resetToken = async (r) => {
    if (!await ask('Make a new address? The old one stops working right away.', { title: 'New address', confirmLabel: 'Make new address' })) return
    try { await api.post(`${url}/${r._id}/token`); note('New address ready.'); load() } catch (e) { fail(e) }
  }
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); note('Copied.') } catch { note('Could not copy. Select the text and copy it yourself.', 'error') } }

  const menu = (r) => [
    { label: 'View details', Icon: Eye, onClick: () => setDetail(r) },
    canEdit && { label: 'Edit', Icon: Pencil, onClick: () => edit(r) },
    canEdit && { label: 'Advanced editor', Icon: ExternalLink, onClick: () => setCanvas({ ruleId: r._id }) },
    canEdit && { label: 'Test run', Icon: Play, onClick: () => test(r) },
    canEdit && { label: 'Run history', Icon: History, onClick: () => { setHistRule(r._id); setTab('history') } },
    canEdit && { label: 'Duplicate', Icon: CopyPlus, onClick: () => duplicate(r) },
    canEdit && { label: 'Delete', Icon: Trash2, danger: true, onClick: () => remove(r) },
  ]

  if (!loaded || !projects.length) return <NoProjects title="Workflow Automation" loading={!loaded} error={loaded ? msg?.text : ''} />
  if (canvas) return <WorkflowCanvas projectId={id} ruleId={canvas.ruleId} onBack={() => { setCanvas(null); load() }} />
  const needle = q.trim().toLowerCase()
  const shown = rules.filter((r) => !needle || r.name.toLowerCase().includes(needle) || S.sentenceOf(r, people).toLowerCase().includes(needle))

  return (
    <div className="space-y-4">
      <Banner />
      <div className={`${card} flex flex-wrap items-center gap-2 !p-2`}>
        <div role="tablist" aria-label="Automation sections" className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {TABS.map(([k, label, Icon]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setHistRule(''); setTab(k) }}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600 hover:text-slate-900'}`}><Icon size={17} />{label}</button>))}
        </div>
        <select aria-label="Project" className={`${control} w-auto max-w-[11rem]`} value={id} onChange={(e) => setId(e.target.value)}>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
        <button type="button" onClick={newDraft} disabled={!canEdit} title={canEdit ? '' : 'Only the project owner or an admin can create automations'} className={primary}><Plus size={17} />Create Automation</button>
      </div>
      {msg && <p role={msg.kind === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-2.5 text-sm ${msg.kind === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>{msg.text}</p>}

      {tab === 'mine' && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0 space-y-4">
            <section className={card} aria-label="Automation templates">
              <div className="flex items-center gap-2"><Zap size={20} className="text-blue-600" /><h2 className="text-lg font-bold text-slate-900">Automation Templates</h2>
                <button type="button" onClick={() => setTab('templates')} className="ml-auto text-sm font-medium text-blue-600 hover:underline">View All →</button></div>
              <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">{S.TEMPLATES.slice(0, 4).map((t) => <TemplateCard key={t.id} t={t} onUse={useTemplate} disabled={!canEdit} />)}</div>
            </section>
            <section className={card} aria-label="My automation rules">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto text-lg font-bold text-slate-900">My Automation Rules ({rules.length})</h2>
                <label className="relative block w-full sm:w-64"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input aria-label="Search automation" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search automation…" className={`${control} pl-9`} /></label>
              </div>
              {!rules.length ? <p className="mt-4 text-sm text-slate-500">No automations yet. Pick a template above, or press Create Automation.</p>
                : !shown.length ? <p className="mt-4 text-sm text-slate-500">No automation matches “{q}”.</p>
                  : <ul className="mt-2">{shown.map((r) => <RuleRow key={r._id} r={r} people={people} canEdit={canEdit} busy={busyId === r._id || bulk} onToggle={toggle} onEdit={edit} onOpen={setDetail} menu={menu} />)}</ul>}
            </section>
          </div>
          <div ref={builderRef}>
<<<<<<< HEAD
            <Builder draft={draft} setDraft={setDraft} people={people} canEdit={canEdit} saving={saving} tried={tried} nameRef={nameRef} onSave={save} onCancel={() => { setDraft(S.blankDraft()); setTried(false) }} onAdvanced={advanced} onCopy={copy} />
=======
            <Builder draft={draft} setDraft={changeDraft} people={people} canEdit={canEdit} saving={saving} tried={tried} nameRef={nameRef} onSave={save} onCancel={() => { setResult(null); setDraft(S.blankDraft()); setTried(false) }} onAdvanced={advanced} onCopy={copy}
              onPreview={() => preview()} onTest={testDraft} acting={acting} result={result} sample={sample} onSample={(p) => { setSample(p); preview(p) }} onCloseResult={() => setResult(null)} />
>>>>>>> a348609 (Add preview, builder test run and wait action)
          </div>
        </div>)}

      {tab === 'templates' && (
        <section className={card} aria-label="All templates">
          <h2 className="text-lg font-bold text-slate-900">Templates</h2><p className="mt-0.5 text-sm text-slate-500">Pick one to fill the builder. You can change anything before saving.</p>
          <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">{S.TEMPLATES.map((t) => <TemplateCard key={t.id} t={t} onUse={useTemplate} disabled={!canEdit} />)}</div>
        </section>)}
      {tab === 'history' && <HistoryTab projectId={id} rules={rules} canEdit={canEdit} refreshKey={runsKey} preset={histRule} />}
      {tab === 'settings' && <SettingsTab data={data} canEdit={canEdit} busy={bulk} onPauseAll={() => bulkSet(false)} onResumeAll={() => bulkSet(true)} onResetToken={resetToken} onCopy={copy} />}

      {detail && <DetailsModal r={detail} people={people} projectId={id} canEdit={canEdit} onClose={() => setDetail(null)} onEdit={edit} onTest={test} onHistory={(r) => { setHistRule(r._id); setTab('history') }} />}
    </div>
  )
}
