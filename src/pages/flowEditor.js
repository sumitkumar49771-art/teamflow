// The logic of the visual workflow builder (no drawing): the block graph, undo / redo, adding and connecting blocks, save, publish, preview and test run.
// FlowBuilder.jsx draws it; Workflows.jsx decides which automation is open. Everything is saved through the same server calls as before.
import { useCallback, useMemo, useRef, useState } from 'react'
import { MarkerType, useEdgesState, useNodesState } from '@xyflow/react'
import { api } from '../api'
import { HANDLES, SPEC, describe, isTrigger, problemOf, uid, varsFor } from './flowParts'

const LINE = '#6366f1'
export const toRF = (n) => ({
  id: n.id,
  type: n.type === 'if' ? 'if' : 'card',
  position: { x: n.x, y: n.y },
  data: { type: n.type, config: n.config || {} },
  deletable: !isTrigger(n.type),
})
export const toEdge = (e) => ({
  id: e.id,
  source: e.source,
  target: e.target,
  sourceHandle: e.sourceHandle || 'out',
  type: 'smoothstep',
  markerEnd: { type: MarkerType.ArrowClosed, color: LINE, width: 16, height: 16 },
  style: { stroke: LINE, strokeWidth: 2 },
})
export const toApi = (nodes, edges) => ({
  nodes: nodes.map((n) => ({
    id: n.id,
    type: n.data.type,
    x: Math.round(n.position.x),
    y: Math.round(n.position.y),
    config: n.data.type === 'schedule' ? { ...n.data.config, tz: new Date().getTimezoneOffset() } : n.data.config,
  })),
  edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle || 'out' })),
})
const newTrigger = () => ({ id: uid('t'), type: 'card', position: { x: 250, y: 30 }, data: { type: 'task_done', config: {} }, deletable: false })
const reaches = (edges, from, to) => {
  const seen = new Set()
  const go = (id) => id === to || (!seen.has(id) && (seen.add(id), edges.some((e) => e.source === id && go(e.target))))
  return go(from)
}
const BLANK = { name: 'New automation', enabled: false }
const sigOf = (ns, es, m) => JSON.stringify([toApi(ns, es), m.name, m.enabled])
const fix = (r) => ({ _id: r._id, name: r.name, enabled: r.enabled, hookToken: r.hookToken, nextRunAt: r.nextRunAt, runs: r.runs, lastRunAt: r.lastRunAt })

export function useFlowEditor({ projectId, canEdit, isAdmin, people, say, afterSave }) {
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [meta, setMeta] = useState(BLANK)
  const [base, setBase] = useState(null)
  const [sel, setSel] = useState('')
  const [, bump] = useState(0)
  const [busy, setBusy] = useState('')
  const flow = useRef(null)
  const past = useRef([])
  const future = useRef([])
  const typed = useRef(0)
  const live = useRef({ nodes, edges })
  live.current = { nodes, edges }
  const fail = useCallback((e) => say(e.response?.data?.message || 'Something went wrong', 'error'), [say])
  const fit = useCallback((ms = 80) => setTimeout(() => flow.current?.fitView({ padding: 0.25, maxZoom: 1, duration: 200 }), ms), [])

  const trigger = nodes.find((n) => isTrigger(n.data.type))
  const selNode = nodes.find((n) => n.id === sel)
  const vars = useMemo(() => varsFor(trigger?.data), [trigger])
  const dirty = !base || base.sig !== sigOf(nodes, edges, meta)

  // ---- undo / redo: a copy of the board is kept before every change ----
  const snap = useCallback(() => {
    past.current.push({ ...live.current })
    if (past.current.length > 60) past.current.shift()
    future.current = []
    bump((n) => n + 1)
  }, [])
  const snapTyping = () => {
    const t = Date.now()
    if (t - typed.current > 1500) snap()
    typed.current = t
  } // typing in a field is one undo step, not one per letter
  const undo = () => {
    const p = past.current.pop()
    if (!p) return
    future.current.push({ ...live.current })
    setNodes(p.nodes)
    setEdges(p.edges)
    bump((n) => n + 1)
  }
  const redo = () => {
    const f = future.current.pop()
    if (!f) return
    past.current.push({ ...live.current })
    setNodes(f.nodes)
    setEdges(f.edges)
    bump((n) => n + 1)
  }

  // ---- open something ----
  const load = useCallback(
    (ns, es, m, { keep, sig = true } = {}) => {
      setNodes(ns)
      setEdges(es)
      setMeta(m)
      past.current = []
      future.current = []
      bump((n) => n + 1)
      setBase({ sig: sig ? sigOf(ns, es, m) : '' })
      setSel(ns.some((n) => n.id === keep) ? keep : ns.find((n) => isTrigger(n.data.type))?.id || '')
    },
    [setNodes, setEdges]
  )
  // a saved automation (r) or an empty board (null)
  const open = useCallback(
    (r, { fit: doFit = true, keep } = {}) => {
      const ns = r ? r.nodes.map(toRF) : [newTrigger()],
        es = r ? r.edges.map(toEdge) : []
      load(ns, es, r ? fix(r) : BLANK, { keep })
      if (r?.legacy) say('This automation came from the older editor. Saving converts it to this builder.')
      if (doFit) fit()
    },
    [load, fit, say]
  )
  // a template or copy: not saved yet, so it counts as unsaved changes
  const openDraft = useCallback(
    ({ name, nodes: ns, edges: es }) => {
      load(ns.map(toRF), es.map(toEdge), { name, enabled: false }, { sig: false })
      fit()
    },
    [load, fit]
  )
  // after turning an automation on or off in the list, the open one follows
  const syncEnabled = (id, enabled) => {
    if (meta._id !== id) return
    setMeta((m) => ({ ...m, enabled }))
    setBase((b) => (b && b.sig === sigOf(nodes, edges, meta) ? { sig: sigOf(nodes, edges, { ...meta, enabled }) } : b))
  }

  // ---- blocks ----
  const setCfg = (patch) => {
    snapTyping()
    setNodes((ns) => ns.map((n) => (n.id === sel ? { ...n, data: { ...n.data, config: { ...n.data.config, ...patch } } } : n)))
  }
  const setCfgAll = (o) => {
    snapTyping()
    setNodes((ns) => ns.map((n) => (n.id === sel ? { ...n, data: { ...n.data, config: o } } : n)))
  }
  const rename = (name) => {
    snapTyping()
    setMeta((m) => ({ ...m, name }))
  }
  // type + start settings (preset); at = where it was dropped (flow coordinates). Without it the block goes under the selected one and is connected.
  const add = (type, preset, at) => {
    if (!canEdit) return say('Only the project owner or an admin can edit automations', 'error')
    const s = SPEC[type]
    if (s.trigger) {
      if (s.admin && !isAdmin) return say('Only an admin can use the sign-up trigger', 'error')
      snap()
      setNodes((ns) => ns.map((n) => (isTrigger(n.data.type) ? { ...n, data: { type, config: { ...s.init } } } : n)))
      setSel(trigger.id)
      return undefined
    }
    if (nodes.length >= 40) return say('An automation can have at most 40 blocks', 'error')
    snap()
    const from = at ? null : nodes.find((n) => n.id === sel)
    const handle = from && (HANDLES[from.data.type] || ['out']).find((h) => !edges.some((e) => e.source === from.id && e.sourceHandle === h))
    let x = trigger.position.x,
      y = Math.max(...nodes.map((n) => n.position.y)) + 140
    if (at) {
      x = at.x - 125
      y = at.y - 34
    } else if (from && handle) {
      x = from.position.x + ({ yes: -140, no: 140, each: -130, done: 130 }[handle] || 0)
      y = from.position.y + 150
    }
    while (!at && nodes.some((n) => Math.abs(n.position.x - x) < 200 && Math.abs(n.position.y - y) < 70)) y += 90
    const nid = uid()
    setNodes((ns) => [...ns, { id: nid, type: type === 'if' ? 'if' : 'card', position: { x, y }, data: { type, config: { ...s.init, ...preset } } }])
    if (from && handle) setEdges((es) => [...es, toEdge({ id: uid('e'), source: from.id, target: nid, sourceHandle: handle })])
    setSel(nid)
    return undefined
  }
  const onConnect = useCallback(
    (c) => {
      snap()
      setEdges((es) =>
        es.some((e) => e.source === c.source && e.target === c.target && e.sourceHandle === (c.sourceHandle || 'out'))
          ? es
          : [...es, toEdge({ id: uid('e'), source: c.source, target: c.target, sourceHandle: c.sourceHandle })]
      )
    },
    [setEdges, snap]
  )
  const valid = useCallback(
    (c) => {
      const t = nodes.find((n) => n.id === c.target)
      return !!t && c.source !== c.target && !isTrigger(t.data.type) && !reaches(edges, c.target, c.source)
    },
    [nodes, edges]
  )
  const removeBlock = () => {
    snap()
    setNodes((ns) => ns.filter((n) => n.id !== sel))
    setEdges((es) => es.filter((e) => e.source !== sel && e.target !== sel))
    setSel(trigger?.id || '')
  }
  // React Flow hands over a plain list or a "changeset" (newer versions): both are asked the same way whether something is being deleted
  const removing = (changes) => (Array.isArray(changes) ? changes.some((c) => c.type === 'remove') : (changes.getByType?.('remove') || []).length > 0)
  const changeNodes = (changes) => {
    if (removing(changes)) snap()
    onNodesChange(changes)
  }
  const changeEdges = (changes) => {
    if (removing(changes)) snap()
    onEdgesChange(changes)
  }

  // what the board shows: each block with its one-line summary, plus "End" markers where a path stops (these are not saved)
  const shown = useMemo(() => {
    const real = nodes.map((n) => ({
      ...n,
      selected: n.id === sel,
      data: { ...n.data, sub: describe(n.data, people), problem: problemOf(n.data), ...(isTrigger(n.data.type) && { live: meta.enabled }) },
    }))
    const ends = [],
      ghost = []
    nodes.forEach((n) =>
      (HANDLES[n.data.type] || ['out']).forEach((h) => {
        if (edges.some((e) => e.source === n.id && (e.sourceHandle || 'out') === h)) return
        const id = `end:${n.id}:${h}`
        const dx = { yes: -140, no: 140, each: -130, done: 130 }[h] || 0
        ends.push({
          id,
          type: 'end',
          position: { x: n.position.x + 40 + dx, y: n.position.y + 132 },
          data: { kind: n.data.type === 'if' ? 'skip' : 'finish' },
          draggable: false,
          selectable: false,
          connectable: false,
          deletable: false,
          focusable: false,
        })
        ghost.push({
          id: `ghost:${id}`,
          source: n.id,
          sourceHandle: h,
          target: id,
          type: 'smoothstep',
          selectable: false,
          deletable: false,
          focusable: false,
          style: { stroke: '#cbd5e1', strokeWidth: 2, strokeDasharray: '5 4' },
        })
      })
    )
    return { nodes: [...real, ...ends], edges: [...edges, ...ghost] }
  }, [nodes, edges, sel, people, meta.enabled])

  // ---- server calls ----
  const url = `/projects/${projectId}/workflows`
  const save = async (enabled) => {
    setBusy('save')
    try {
      const r = await api.post(url, { _id: meta._id, name: meta.name, enabled, ...toApi(nodes, edges) })
      open(r.data, { fit: false, keep: sel })
      await afterSave?.(r.data)
      return r.data
    } catch (e) {
      fail(e)
      return null
    } finally {
      setBusy('')
    }
  }
  // what the blocks would do with a sample task: nothing is saved or changed
  const preview = async (priority = 'High') => {
    setBusy('preview')
    try {
      return { kind: 'preview', ...(await api.post(`${url}/preview`, { ...toApi(nodes, edges), sample: { priority } })).data }
    } catch (e) {
      fail(e)
      return null
    } finally {
      setBusy('')
    }
  }
  // saves what is on the board (as a draft when it is new), then really runs it once with sample data
  const testRun = async () => {
    const saved = await save(meta._id ? meta.enabled : false)
    if (!saved) return null
    setBusy('test')
    try {
      const run = (await api.post(`${url}/${saved._id}/run`)).data.run
      return { kind: 'run', status: run.status, steps: run.steps.map((s) => ({ status: s.status, label: s.label, message: s.message })), saved }
    } catch (e) {
      fail(e)
      return null
    } finally {
      setBusy('')
    }
  }

  return {
    projectId,
    nodes,
    edges,
    shown,
    meta,
    setMeta,
    sel,
    setSel,
    selNode,
    trigger,
    vars,
    flow,
    dirty,
    busy,
    canEdit,
    isAdmin,
    people,
    open,
    openDraft,
    syncEnabled,
    add,
    onConnect,
    valid,
    removeBlock,
    setCfg,
    setCfgAll,
    rename,
    changeNodes,
    changeEdges,
    snap,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    save,
    preview,
    testRun,
    fit,
    fail,
    say,
  }
}
