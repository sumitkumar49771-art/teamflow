import { useCallback, useEffect, useMemo, useState } from 'react'
import { CopyPlus, Eye, History, LayoutGrid, Play, Plus, Search, Settings as Cog, Trash2, Zap } from 'lucide-react'
import NoProjects from './NoProjects'
import { api } from '../api'
import { Modal, ask } from '../ui'
import { AutomationRow, DetailsModal, HistoryTab, ResultPanel, RunsCard, SettingsTab, TemplateCard, card, control } from './automationViews'
import { BuilderCard, DetailsPanel } from './FlowBuilder'
import { useFlowEditor } from './flowEditor'
import * as S from './simple'

// "Workflow Automation": My Automations on the left, the visual builder in the middle (drag blocks, connect, test, save a draft, publish),
// workflow details and recent runs on the right, templates at the bottom. Execution history and settings are two more views of the same page.
const VIEWS = [
  ['builder', 'Builder', Zap],
  ['history', 'Execution History', History],
  ['settings', 'Settings', Cog],
]
const tz = () => new Date().getTimezoneOffset()
const SHOWN = 5 // automations in the list before "View All Automations"

export default function Workflows() {
  const [projects, setProjects] = useState([])
  const [id, setId] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [data, setData] = useState({ rules: [], people: [], canEdit: false, isAdmin: false, emailReady: false })
  const [view, setView] = useState('builder')
  const [panel, setPanel] = useState('details')
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [msg, setMsg] = useState(null)
  const [detail, setDetail] = useState(null)
  const [busyId, setBusyId] = useState('')
  const [bulk, setBulk] = useState(false)
  const [runs, setRuns] = useState(null)
  const [runsKey, setRunsKey] = useState(0)
  const [histRule, setHistRule] = useState('')
  const [result, setResult] = useState(null)
  const [sample, setSample] = useState('High')
  const [tplAll, setTplAll] = useState(false)
  const { rules, people, canEdit } = data
  const url = `/projects/${id}/workflows`

  const note = useCallback((text, kind = 'ok') => setMsg({ text, kind }), [])
  const fail = useCallback((e) => note(e.response?.data?.message || 'Something went wrong', 'error'), [note])
  useEffect(() => {
    if (!msg) return undefined
    const t = setTimeout(() => setMsg(null), 7000)
    return () => clearTimeout(t)
  }, [msg])
  const load = useCallback(
    (pid = id) =>
      api
        .get(`/projects/${pid}/workflows`)
        .then((r) => {
          setData(r.data)
          return r.data
        })
        .catch(fail),
    [id, fail]
  )
  const loadRuns = useCallback(
    (pid = id) =>
      api
        .get(`/projects/${pid}/workflow-runs`)
        .then((r) => setRuns(r.data.runs))
        .catch(() => setRuns([])),
    [id]
  )

  const ed = useFlowEditor({
    projectId: id,
    canEdit,
    isAdmin: data.isAdmin,
    people,
    say: note,
    afterSave: async (r) => {
      note(r.enabled ? `“${r.name}” is published and running.` : `“${r.name}” saved as a draft.`)
      setRunsKey((k) => k + 1)
      await load()
    },
  })

  useEffect(() => {
    api
      .get('/brain')
      .then((r) => {
        setProjects(r.data.projects)
        setId(r.data.projects[0]?._id || '')
      })
      .catch(fail)
      .finally(() => setLoaded(true))
  }, [fail])
  // a project is chosen: show its first automation (or an empty board)
  useEffect(() => {
    if (!id) return
    setRuns(null)
    setPanel('details')
    ed.open(null)
    load(id).then((d) => {
      if (d?.rules[0]) ed.open(d.rules[0])
    })
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (id) loadRuns(id)
  }, [id, runsKey, loadRuns])
  const lastOf = useMemo(() => {
    const m = {}
    ;(runs || []).forEach((r) => {
      if (!m[r.workflow]) m[r.workflow] = r.status
    })
    return m
  }, [runs]) // newest first

  // ---- opening things (never silently drop unsaved changes) ----
  const leave = async () =>
    !ed.dirty ||
    ask('This workflow has changes that are not saved. Leave without saving them?', { title: 'Unsaved changes', confirmLabel: 'Leave without saving' })
  const openRule = async (r) => {
    setView('builder')
    if (ed.meta._id === r._id) return
    if (!(await leave())) return
    setPanel('details')
    ed.open(r)
  }
  const newAutomation = async () => {
    setView('builder')
    if (!(await leave())) return
    setPanel('details')
    ed.open(null)
  }
  const useTemplate = async (t) => {
    setTplAll(false)
    setView('builder')
    if (!(await leave())) return
    const { nodes, edges } = S.toGraph(S.draftFromTemplate(t), tz())
    setPanel('details')
    ed.openDraft({ name: t.rule.name, nodes, edges })
    note('Template loaded. Check the blocks, then press Save Draft or Publish Workflow.')
  }

  // ---- builder buttons ----
  const publish = () => ed.save(true)
  const saveDraft = () => ed.save(false)
  const update = () => ed.save(ed.meta.enabled)
  const preview = async (priority = sample) => {
    const r = await ed.preview(priority)
    if (r) setResult(r)
  }
  const testNow = async () => {
    if (
      !(await ask(
        'This saves the workflow (as a draft if it is new), then runs the blocks for real, once, with sample data: notifications are sent, tasks are created, the project status changes and web addresses are called. Continue?',
        { title: 'Test run', confirmLabel: 'Run test', danger: false }
      ))
    )
      return
    const r = await ed.testRun()
    if (!r) return
    setResult(r)
    setRunsKey((k) => k + 1)
    note(r.status === 'failed' ? 'The test run had a problem. See which step below.' : 'Test run finished.', r.status === 'failed' ? 'error' : 'ok')
  }

  // ---- list actions ----
  const post = (r, patch) => api.post(url, { _id: r._id, name: r.name, enabled: r.enabled, nodes: r.nodes, edges: r.edges, ...patch })
  const toggle = async (r) => {
    setBusyId(r._id)
    setData((d) => ({ ...d, rules: d.rules.map((x) => (x._id === r._id ? { ...x, enabled: !x.enabled } : x)) }))
    ed.syncEnabled(r._id, !r.enabled)
    try {
      await post(r, { enabled: !r.enabled })
      note(`“${r.name}” is ${r.enabled ? 'paused' : 'on'}.`)
    } catch (e) {
      fail(e)
      ed.syncEnabled(r._id, r.enabled)
    } finally {
      setBusyId('')
      load()
    }
  }
  const bulkSet = async (enabled) => {
    setBulk(true)
    let done = 0
    const skipped = []
    for (const r of rules.filter((x) => x.enabled !== enabled)) {
      try {
        await post(r, { enabled })
        done++
      } catch (e) {
        skipped.push(`${r.name} (${e.response?.data?.message || 'error'})`)
      }
    }
    const d = await load()
    setBulk(false)
    const open = d?.rules.find((x) => x._id === ed.meta._id)
    if (open) ed.syncEnabled(open._id, open.enabled)
    note(
      `${done} automation${done === 1 ? '' : 's'} ${enabled ? 'turned on' : 'paused'}.${skipped.length ? ` Skipped: ${skipped.join('; ')}` : ''}`,
      skipped.length ? 'error' : 'ok'
    )
  }
  const duplicate = async (r) => {
    try {
      await api.post(url, { name: `Copy of ${r.name}`.slice(0, 100), enabled: false, nodes: r.nodes, edges: r.edges })
      note('Copied as a draft. Turn it on when it is ready.')
      load()
    } catch (e) {
      fail(e)
    }
  }
  const remove = async (r) => {
    if (!(await ask(`Delete “${r.name}”, its run history and saved records?`, { title: 'Delete automation', confirmLabel: 'Delete' }))) return
    try {
      await api.delete(url, { params: { rule: r._id } })
      note(`“${r.name}” deleted.`)
      const d = await load()
      if (ed.meta._id === r._id) {
        ed.open(d?.rules[0] || null)
        setPanel('details')
      }
      setRunsKey((k) => k + 1)
    } catch (e) {
      fail(e)
    }
  }
  const testRule = async (r) => {
    if (
      !(await ask(
        'This runs the steps for real, once, with sample data: notifications are sent, tasks are created, the project status changes and web addresses are called. Continue?',
        { title: 'Test run', confirmLabel: 'Run test', danger: false }
      ))
    )
      return
    try {
      const x = (await api.post(`${url}/${r._id}/run`)).data.run
      setResult({ kind: 'run', status: x.status, steps: x.steps.map((s) => ({ status: s.status, label: s.label, message: s.message })) })
      setRunsKey((k) => k + 1)
      load()
    } catch (e) {
      fail(e)
    }
  }
  const resetToken = async (r) => {
    if (!(await ask('Make a new address? The old one stops working right away.', { title: 'New address', confirmLabel: 'Make new address' }))) return
    try {
      const x = await api.post(`${url}/${r._id}/token`)
      if (ed.meta._id === r._id) ed.setMeta((m) => ({ ...m, hookToken: x.data.hookToken }))
      note('New address ready.')
      load()
    } catch (e) {
      fail(e)
    }
  }
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      note('Copied.')
    } catch {
      note('Could not copy. Select the text and copy it yourself.', 'error')
    }
  }
  const history = (r) => {
    setHistRule(r._id)
    setView('history')
  }
  const menu = (r) => [
    { label: 'View details', Icon: Eye, onClick: () => setDetail(r) },
    canEdit && { label: 'Test run', Icon: Play, onClick: () => testRule(r) },
    canEdit && { label: 'Run history', Icon: History, onClick: () => history(r) },
    canEdit && { label: 'Duplicate', Icon: CopyPlus, onClick: () => duplicate(r) },
    canEdit && { label: 'Delete', Icon: Trash2, danger: true, onClick: () => remove(r) },
  ]
  const openRecord = rules.find((r) => r._id === ed.meta._id)

  if (!loaded || !projects.length) return <NoProjects title="Workflow Automation" loading={!loaded} error={loaded ? msg?.text : ''} />
  const needle = q.trim().toLowerCase()
  const found = rules.filter((r) => !needle || r.name.toLowerCase().includes(needle) || S.sentenceOf(r, people).toLowerCase().includes(needle))
  const listed = showAll || needle ? found : found.slice(0, SHOWN)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">Workflow Automation</h1>
          <p className="text-sm text-slate-500">Build smart workflows to automate tasks and project processes.</p>
        </div>
        <div role="tablist" aria-label="Automation sections" className="flex gap-1 rounded-xl border border-slate-200 bg-white/85 p-1 shadow-sm">
          {VIEWS.map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={view === k}
              onClick={() => {
                setHistRule('')
                setView(k)
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium sm:px-3 sm:text-sm ${view === k ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              <Icon size={15} className="hidden min-[400px]:block" />
              {label}
            </button>
          ))}
        </div>
        <select
          aria-label="Project"
          className={`${control} w-auto max-w-[12rem]`}
          value={id}
          onChange={async (e) => {
            if (await leave()) setId(e.target.value)
          }}
        >
          {projects.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      {msg && (
        <p
          role={msg.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-2.5 text-sm ${msg.kind === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}
        >
          {msg.text}
        </p>
      )}

      {view === 'builder' && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[16.5rem_minmax(0,1fr)] wf:grid-cols-[16rem_minmax(0,1fr)_18.5rem]">
          <section className={`${card} h-fit xl:col-start-1 xl:row-span-3 xl:row-start-1 wf:row-span-2`} aria-label="My automations">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">My Automations ({rules.length})</h2>
              <button
                type="button"
                onClick={newAutomation}
                disabled={!canEdit}
                aria-label="New automation"
                title={canEdit ? 'New automation' : 'Only the project owner or an admin can create automations'}
                className="grid h-9 w-9 place-items-center rounded-lg bg-blue-600 text-white shadow-sm shadow-blue-500/30 hover:bg-blue-700 disabled:opacity-50"
              >
                <Plus size={18} />
              </button>
            </div>
            <label className="relative mt-3 block">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                aria-label="Search automations"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search automations…"
                className={`${control} pl-9`}
              />
            </label>
            {!rules.length ? (
              <p className="mt-4 text-sm text-slate-500">No automations yet. Pick a template below, or press + to build one.</p>
            ) : !found.length ? (
              <p className="mt-4 text-sm text-slate-500">No automation matches “{q}”.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {listed.map((r) => (
                  <AutomationRow
                    key={r._id}
                    r={r}
                    people={people}
                    canEdit={canEdit}
                    active={ed.meta._id === r._id}
                    busy={busyId === r._id || bulk}
                    last={lastOf[r._id]}
                    onToggle={toggle}
                    onOpen={openRule}
                    menu={menu}
                  />
                ))}
              </ul>
            )}
            {!needle && found.length > SHOWN && (
              <button
                type="button"
                onClick={() => setShowAll((a) => !a)}
                className="mt-3 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
              >
                {showAll ? 'Show fewer' : 'View All Automations →'}
              </button>
            )}
          </section>

          <div className="min-w-0 xl:col-start-2 xl:row-start-1">
            <BuilderCard
              ed={ed}
              onPick={() => setPanel('block')}
              onUnpick={() => setPanel('details')}
              onPreview={() => preview()}
              onRun={testNow}
              onDraft={saveDraft}
              onPublish={publish}
            />
          </div>

          <div className="grid content-start gap-4 xl:col-start-2 xl:row-start-2 xl:grid-cols-2 wf:col-start-3 wf:row-span-2 wf:row-start-1 wf:grid-cols-1">
            <DetailsPanel
              ed={ed}
              panel={panel}
              setPanel={setPanel}
              data={data}
              people={people}
              copy={copy}
              onUpdate={update}
              onResetToken={() => openRecord && resetToken(openRecord)}
              onDeleteAutomation={() => openRecord && remove(openRecord)}
            />
            <RunsCard
              runs={runs}
              canEdit={canEdit}
              onViewAll={() => {
                setHistRule('')
                setView('history')
              }}
            />
          </div>

          <section className={`${card} min-w-0 xl:col-start-2 xl:row-start-3 wf:row-start-2`} aria-label="Automation templates">
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-100 text-violet-600">
                <LayoutGrid size={17} />
              </span>
              <h2 className="text-lg font-bold text-slate-900">Automation Templates</h2>
              <button type="button" onClick={() => setTplAll(true)} className="ml-auto text-sm font-semibold text-blue-600 hover:underline">
                View All
              </button>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 min-[1900px]:grid-cols-4">
              {S.TEMPLATES.slice(0, 4).map((t) => (
                <TemplateCard key={t.id} t={t} onUse={useTemplate} disabled={!canEdit} />
              ))}
            </div>
          </section>
        </div>
      )}

      {view === 'history' && <HistoryTab projectId={id} rules={rules} canEdit={canEdit} refreshKey={runsKey} preset={histRule} />}
      {view === 'settings' && (
        <SettingsTab
          data={data}
          canEdit={canEdit}
          busy={bulk}
          onPauseAll={() => bulkSet(false)}
          onResumeAll={() => bulkSet(true)}
          onResetToken={resetToken}
          onCopy={copy}
        />
      )}

      {detail && (
        <DetailsModal
          r={detail}
          people={people}
          projectId={id}
          canEdit={canEdit}
          onClose={() => setDetail(null)}
          onEdit={openRule}
          onTest={testRule}
          onHistory={history}
        />
      )}
      {result && (
        <Modal title={result.kind === 'preview' ? 'Preview' : 'Test run'} onClose={() => setResult(null)}>
          <ResultPanel
            r={result}
            sample={sample}
            onSample={(p) => {
              setSample(p)
              preview(p)
            }}
            onClose={() => setResult(null)}
          />
        </Modal>
      )}
      {tplAll && (
        <Modal title="Automation templates" onClose={() => setTplAll(false)}>
          <p className="mb-3 text-sm text-slate-500">Pick one to load it into the builder. You can change anything before saving.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {S.TEMPLATES.map((t) => (
              <TemplateCard key={t.id} t={t} onUse={useTemplate} disabled={!canEdit} />
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
