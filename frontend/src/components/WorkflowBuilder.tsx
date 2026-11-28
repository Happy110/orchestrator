import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ReactFlow, {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
  useNodeId,
  type Connection,
  type Node,
  type Edge,
  type NodeTypes,
  type NodeProps,
  type ReactFlowInstance,
  Handle,
  Position,
  MarkerType,
  Panel,
} from 'reactflow'
import 'reactflow/dist/style.css'
import type { Job, Workflow, WorkflowDefinition } from '../types'
import {
  Trash2, Zap, LayoutDashboard, AlertTriangle, CheckCircle2,
  GitBranch, Terminal, Code2, Cpu, FileCode, ChevronLeft, ExternalLink,
} from 'lucide-react'

// ---------------------------------------------------------------------------
// Cycle detection
// ---------------------------------------------------------------------------
function wouldCreateCycle(edges: Edge[], source: string, target: string): boolean {
  const adj = new Map<string, string[]>()
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, [])
    adj.get(e.source)!.push(e.target)
  }
  const visited = new Set<string>()
  const stack = [target]
  while (stack.length) {
    const node = stack.pop()!
    if (node === source) return true
    if (visited.has(node)) continue
    visited.add(node)
    for (const nb of adj.get(node) ?? []) stack.push(nb)
  }
  return false
}

// ---------------------------------------------------------------------------
// Auto-layout (Kahn BFS layering)
// ---------------------------------------------------------------------------
function autoLayout(nodes: Node[], edges: Edge[]): Node[] {
  const NODE_W = 190, NODE_H = 80, COL_GAP = 100, ROW_GAP = 60
  const inDegree = new Map<string, number>()
  const adj = new Map<string, string[]>()
  for (const n of nodes) { inDegree.set(n.id, 0); adj.set(n.id, []) }
  for (const e of edges) {
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1)
    adj.get(e.source)!.push(e.target)
  }
  const layers: string[][] = []
  let queue = nodes.filter(n => inDegree.get(n.id) === 0).map(n => n.id)
  const processed = new Set<string>()
  while (queue.length) {
    layers.push([...queue])
    const next: string[] = []
    for (const id of queue) {
      processed.add(id)
      for (const nb of adj.get(id) ?? []) {
        const deg = (inDegree.get(nb) ?? 1) - 1
        inDegree.set(nb, deg)
        if (deg === 0) next.push(nb)
      }
    }
    queue = next
  }
  const remaining = nodes.filter(n => !processed.has(n.id)).map(n => n.id)
  if (remaining.length) layers.push(remaining)

  const posMap = new Map<string, { x: number; y: number }>()
  layers.forEach((layer, col) => {
    const totalH = layer.length * NODE_H + (layer.length - 1) * ROW_GAP
    const startY = -totalH / 2
    layer.forEach((id, row) => {
      posMap.set(id, { x: col * (NODE_W + COL_GAP) + 40, y: startY + row * (NODE_H + ROW_GAP) + 300 })
    })
  })
  return nodes.map(n => ({ ...n, position: posMap.get(n.id) ?? n.position }))
}

// ---------------------------------------------------------------------------
// Job type config
// ---------------------------------------------------------------------------
const JOB_TYPE_CFG: Record<string, { label: string; icon: React.ElementType; bg: string; text: string; border: string }> = {
  command:    { label: 'CMD',    icon: Terminal,  bg: 'bg-indigo-100', text: 'text-indigo-700', border: 'border-indigo-400' },
  shell:      { label: 'Shell',  icon: Code2,     bg: 'bg-purple-100', text: 'text-purple-700', border: 'border-purple-400' },
  python:     { label: 'Python', icon: FileCode,  bg: 'bg-blue-100',   text: 'text-blue-700',   border: 'border-blue-400'   },
  powershell: { label: 'PS',     icon: Cpu,       bg: 'bg-green-100',  text: 'text-green-700',  border: 'border-green-400'  },
  batch:      { label: 'Batch',  icon: Zap,       bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-400' },
}

const HANDLE_T = { background: '#6366f1', width: 12, height: 12, border: '2px solid white', left: -6,  boxShadow: '0 0 0 2px #6366f1', cursor: 'crosshair' as const }
const HANDLE_S = { background: '#10b981', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #10b981', cursor: 'crosshair' as const }

// ---------------------------------------------------------------------------
// Shared node action bar (shows on hover, sits at bottom of card)
// ---------------------------------------------------------------------------
function NodeActions({ onEdit, onRemove }: { onEdit?: () => void; onRemove: () => void }) {
  return (
    <div className="node-actions absolute bottom-0 left-0 right-0 flex border-t border-gray-100 rounded-b-2xl overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity duration-150">
      {onEdit && (
        <button
          onMouseDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); onEdit() }}
          className="flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] text-gray-500 hover:bg-blue-50 hover:text-blue-600 transition-colors bg-gray-50"
        >
          <ExternalLink className="w-2.5 h-2.5" /> Edit
        </button>
      )}
      <button
        onMouseDown={e => e.stopPropagation()}
        onClick={e => { e.stopPropagation(); onRemove() }}
        className={`flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] text-gray-500 hover:bg-rose-50 hover:text-rose-600 transition-colors bg-gray-50 ${onEdit ? 'border-l border-gray-100' : ''}`}
      >
        <Trash2 className="w-2.5 h-2.5" /> Remove
      </button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Custom node — Job
// ---------------------------------------------------------------------------
interface JobNodeData {
  label: string
  job_type?: string
  job_id?: number
  onRemove?: (id: string) => void
  onEditJob?: (jobId: number) => void
}
function JobNode({ data, selected }: NodeProps<JobNodeData>) {
  const nodeId = useNodeId()
  const cfg = JOB_TYPE_CFG[data.job_type ?? ''] ?? { label: 'Job', icon: Zap, bg: 'bg-gray-100', text: 'text-gray-600', border: 'border-gray-300' }
  const Icon = cfg.icon
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-indigo-500 shadow-lg shadow-indigo-100' : `${cfg.border} hover:shadow-md`}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_T} />
      <div className="px-4 pt-3 pb-1">
        <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 ${cfg.bg} ${cfg.text}`}>
          <Icon className="w-3 h-3" />{cfg.label}
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label}</p>
      </div>
      <Handle type="source" position={Position.Right} style={HANDLE_S} />
      <NodeActions
        onEdit={data.job_id ? () => data.onEditJob?.(data.job_id!) : undefined}
        onRemove={() => nodeId && data.onRemove?.(nodeId)}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Custom node — Workflow (sub-workflow)
// ---------------------------------------------------------------------------
interface WorkflowNodeData {
  label: string
  workflow_id?: number
  node_type?: string
  onRemove?: (id: string) => void
  onEditWorkflow?: (wfId: number) => void
}
function WorkflowNodeCard({ data, selected }: NodeProps<WorkflowNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-indigo-500 shadow-lg shadow-indigo-100' : 'border-indigo-300 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_T} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-indigo-100 text-indigo-700">
          <GitBranch className="w-3 h-3" /> Workflow
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label}</p>
      </div>
      <Handle type="source" position={Position.Right} style={HANDLE_S} />
      <NodeActions
        onEdit={data.workflow_id ? () => data.onEditWorkflow?.(data.workflow_id!) : undefined}
        onRemove={() => nodeId && data.onRemove?.(nodeId)}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Validation toast
// ---------------------------------------------------------------------------
function ValidationToast({ message, type }: { message: string; type: 'error' | 'success' }) {
  return (
    <div className={`flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium
      ${type === 'error' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
      {type === 'error' ? <AlertTriangle className="w-4 h-4 flex-shrink-0" /> : <CheckCircle2 className="w-4 h-4 flex-shrink-0" />}
      {message}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------
export interface WorkflowBuilderProps {
  jobs: Job[]
  workflows?: Workflow[]
  initial?: WorkflowDefinition
  onSave: (def: WorkflowDefinition) => Promise<void> | void
  onRun?: () => void
  readOnly?: boolean
  fullScreen?: boolean
  canSave?: boolean
  onEditJob?: (jobId: number) => void
  onEditWorkflow?: (wfId: number) => void
}

// ---------------------------------------------------------------------------
// Palette — right panel (resizable) — no checkboxes, row highlight on select
// ---------------------------------------------------------------------------
const DRAG_JOB = 'application/reactflow-job'
const DRAG_WF  = 'application/reactflow-workflow'
const PALETTE_DEFAULT = 224
const PALETTE_MIN     = 160
const PALETTE_MAX     = 420
type PaletteTab = 'jobs' | 'workflows'

function Palette({ jobs, workflows, onAddJob, onAddWorkflow, onAddMultiple }: {
  jobs: Job[]
  workflows: Workflow[]
  onAddJob: (job: Job) => void
  onAddWorkflow: (wf: Workflow) => void
  onAddMultiple: (jobs: Job[], wfs: Workflow[]) => void
}) {
  const [tab, setTab]           = useState<PaletteTab>('jobs')
  const [search, setSearch]     = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [width, setWidth]       = useState(PALETTE_DEFAULT)
  const [collapsed, setCollapsed] = useState(false)
  const lastWidth = useRef(PALETTE_DEFAULT)
  const dragging  = useRef(false)

  const onResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault()
    dragging.current = true
    const startX = e.clientX, startW = width
    const onMove = (ev: MouseEvent) => {
      if (!dragging.current) return
      const next = Math.min(PALETTE_MAX, Math.max(0, startW + (startX - ev.clientX)))
      if (next < PALETTE_MIN) { setCollapsed(true) }
      else { setCollapsed(false); setWidth(next); lastWidth.current = next }
    }
    const onUp = () => { dragging.current = false; window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const expand = () => { setCollapsed(false); setWidth(lastWidth.current || PALETTE_DEFAULT) }
  const toggle = (key: string) =>
    setSelected(s => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n })

  const filteredJobs = jobs.filter(j => j.name.toLowerCase().includes(search.toLowerCase()))
  const filteredWfs  = workflows.filter(w => w.name.toLowerCase().includes(search.toLowerCase()))
  const items = tab === 'jobs'
    ? filteredJobs.map(j => ({ id: j.id, name: j.name, sub: j.job_type, key: `job-${j.id}` }))
    : filteredWfs.map(w => ({ id: w.id, name: w.name, sub: `${w.definition?.nodes?.length ?? 0} nodes`, key: `wf-${w.id}` }))

  if (collapsed) {
    return (
      <div className="flex-shrink-0 flex" style={{ width: 28 }}>
        <div onMouseDown={onResizeMouseDown} className="w-1 cursor-col-resize hover:bg-indigo-400 bg-gray-200 transition-colors self-stretch" />
        <button onClick={expand} className="flex-1 flex flex-col items-center justify-center gap-2 bg-gray-50 border-l border-gray-200 hover:bg-indigo-50 transition-colors">
          <ChevronLeft className="w-4 h-4 text-gray-400" />
          <span className="text-[10px] text-gray-400 font-medium" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>Panel</span>
        </button>
      </div>
    )
  }

  return (
    <div className="flex-shrink-0 flex" style={{ width }}>
      <div onMouseDown={onResizeMouseDown} className="w-1.5 cursor-col-resize hover:bg-indigo-400 bg-gray-200 transition-colors self-stretch flex-shrink-0" />
      <div className="flex-1 flex flex-col border-l border-gray-200 bg-gray-50 overflow-hidden min-w-0">
        {/* Tabs */}
        <div className="flex border-b border-gray-200 flex-shrink-0">
          {(['jobs', 'workflows'] as PaletteTab[]).map(t => (
            <button key={t} onClick={() => { setTab(t); setSearch(''); setSelected(new Set()) }}
              className={`flex-1 py-2 text-[11px] font-semibold uppercase tracking-wide transition-colors ${tab === t ? 'bg-white text-indigo-600 border-b-2 border-indigo-500' : 'text-gray-400 hover:text-gray-600'}`}>
              {t === 'jobs' ? `Jobs (${jobs.length})` : `Flows (${workflows.length})`}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="px-2 pt-2 pb-1 flex-shrink-0">
          <input className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
            placeholder={`Search ${tab}…`} value={search} onChange={e => setSearch(e.target.value)} />
        </div>

        {/* Multi-add bar */}
        {selected.size > 0 && (
          <div className="mx-2 mb-1 flex items-center gap-1.5 flex-shrink-0">
            <span className="text-[11px] text-indigo-600 font-medium flex-1">{selected.size} selected</span>
            <button
              onClick={() => {
                onAddMultiple(jobs.filter(j => selected.has(`job-${j.id}`)), workflows.filter(w => selected.has(`wf-${w.id}`)))
                setSelected(new Set())
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700">
              + Add
            </button>
            <button onClick={() => setSelected(new Set())} className="text-[11px] text-gray-400 hover:text-gray-600 px-1">✕</button>
          </div>
        )}

        {/* Item list */}
        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
          {items.length === 0 && <p className="text-xs text-gray-400 text-center pt-6">No {tab} found</p>}
          {items.map(item => {
            const isSel = selected.has(item.key)
            const job = tab === 'jobs' ? jobs.find(j => j.id === item.id) : undefined
            const wf  = tab === 'workflows' ? workflows.find(w => w.id === item.id) : undefined
            const cfg = job ? (JOB_TYPE_CFG[job.job_type ?? ''] ?? null) : null

            return (
              <div key={item.key} draggable
                onClick={e => {
                  if (e.shiftKey) toggle(item.key)
                  else { if (job) onAddJob(job); else if (wf) onAddWorkflow(wf) }
                }}
                onDragStart={e => {
                  e.dataTransfer.setData(tab === 'jobs' ? DRAG_JOB : DRAG_WF, String(item.id))
                  e.dataTransfer.effectAllowed = 'copy'
                }}
                title="Click to add · Shift+click to multi-select · Drag to place"
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border transition-all select-none cursor-pointer active:scale-95 ${
                  isSel
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm shadow-indigo-200'
                    : 'bg-white border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/60'
                }`}>
                {/* Type icon */}
                {cfg ? (
                  <div className={`w-5 h-5 rounded flex-shrink-0 flex items-center justify-center ${isSel ? 'bg-white/20' : cfg.bg}`}>
                    <cfg.icon className={`w-3 h-3 ${isSel ? 'text-white' : cfg.text}`} />
                  </div>
                ) : (
                  <div className={`w-5 h-5 rounded flex-shrink-0 flex items-center justify-center ${isSel ? 'bg-white/20' : 'bg-indigo-100'}`}>
                    <GitBranch className={`w-3 h-3 ${isSel ? 'text-white' : 'text-indigo-600'}`} />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-medium truncate ${isSel ? 'text-white' : 'text-gray-700'}`}>{item.name}</p>
                  {item.sub && <p className={`text-[10px] truncate ${isSel ? 'text-indigo-200' : 'text-gray-400'}`}>{item.sub}</p>}
                </div>
              </div>
            )
          })}
        </div>

        <div className="px-2 py-1.5 border-t border-gray-200 text-[10px] text-gray-400 text-center leading-tight flex-shrink-0">
          Click = add · Shift+click = select · Drag = place
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// FitViewOnLayout — must be inside <ReactFlow>
// ---------------------------------------------------------------------------
function FitViewOnLayout({ layoutTick }: { layoutTick: number }) {
  const { fitView } = useReactFlow()
  useEffect(() => {
    if (layoutTick === 0) return
    const t = setTimeout(() => fitView({ padding: 0.25, duration: 400 }), 50)
    return () => clearTimeout(t)
  }, [layoutTick, fitView])
  return null
}

// ---------------------------------------------------------------------------
// WorkflowBuilder
// ---------------------------------------------------------------------------
export function WorkflowBuilder({
  jobs,
  workflows = [],
  initial,
  onSave,
  onRun,
  readOnly = false,
  fullScreen = false,
  canSave,
  onEditJob,
  onEditWorkflow,
}: WorkflowBuilderProps) {
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'success' } | null>(null)
  const [saving, setSaving] = useState(false)
  const reactFlowWrapper = useRef<HTMLDivElement>(null)
  const rfInstance = useRef<ReactFlowInstance | null>(null)

  const showToast = (message: string, type: 'error' | 'success') => {
    setToast({ message, type })
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 3000)
  }

  // ---- node removal (stable ref so memoized nodeTypes see latest) ----
  const setNodesRef  = useRef<typeof setNodes | null>(null)
  const setEdgesRef  = useRef<typeof setEdges | null>(null)
  const edgesRef     = useRef<Edge[]>([])

  const removeNodeStable = useCallback((nodeId: string) => {
    setNodesRef.current?.(ns => ns.filter(n => n.id !== nodeId))
    setEdgesRef.current?.(es => es.filter(e => e.source !== nodeId && e.target !== nodeId))
  }, [])

  const editJobStable = useCallback((jobId: number) => {
    if (onEditJob) onEditJob(jobId)
    else window.open(`/jobs/${jobId}`, '_blank')
  }, [onEditJob])

  const editWorkflowStable = useCallback((wfId: number) => {
    if (onEditWorkflow) onEditWorkflow(wfId)
    else window.open(`/workflows/${wfId}/edit`, '_blank')
  }, [onEditWorkflow])

  // nodeTypes defined once — callbacks are stable
  const nodeTypes = useMemo<NodeTypes>(() => ({
    jobNode: (props: NodeProps<JobNodeData>) => (
      <JobNode {...props} data={{ ...props.data, onRemove: removeNodeStable, onEditJob: editJobStable }} />
    ),
    workflowNode: (props: NodeProps<WorkflowNodeData>) => (
      <WorkflowNodeCard {...props} data={{ ...props.data, onRemove: removeNodeStable, onEditWorkflow: editWorkflowStable }} />
    ),
  }), [removeNodeStable, editJobStable, editWorkflowStable])

  // ---- build RF nodes/edges from definition ----
  const makeNodes = (def?: WorkflowDefinition): Node[] =>
    (def?.nodes ?? []).map((n, i) => ({
      id: n.id,
      position: n.position,
      type: n.node_type === 'workflow' ? 'workflowNode' : 'jobNode',
      data: n.node_type === 'workflow'
        ? { label: n.workflow_name ?? 'Workflow', workflow_id: n.workflow_id, node_type: 'workflow', index: i }
        : { label: n.job_name ?? 'Job', job_id: n.job_id, job_type: jobs.find(j => j.id === n.job_id)?.job_type, index: i },
    }))

  const makeEdges = (def?: WorkflowDefinition): Edge[] =>
    (def?.edges ?? []).map(e => ({
      id: e.id,
      source: e.source,
      target: e.target,
      animated: true,
      type: 'smoothstep',
      style: { stroke: '#6366f1', strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
    }))

  const [nodes, setNodes, onNodesChange] = useNodesState(makeNodes(initial))
  const [edges, setEdges, onEdgesChange] = useEdgesState(makeEdges(initial))

  // keep refs up to date
  setNodesRef.current = setNodes
  setEdgesRef.current = setEdges
  edgesRef.current    = edges

  useEffect(() => {
    setNodes(makeNodes(initial))
    setEdges(makeEdges(initial))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  const isValidConnection = useCallback((connection: Connection) => {
    const { source, target } = connection
    if (!source || !target) return false
    if (source === target) { showToast('A node cannot depend on itself.', 'error'); return false }
    if (edgesRef.current.some(e => e.source === source && e.target === target)) {
      showToast('This dependency already exists.', 'error'); return false
    }
    if (wouldCreateCycle(edgesRef.current, source, target)) {
      showToast('Cannot connect: circular dependency.', 'error'); return false
    }
    return true
  }, [])

  const onConnect = useCallback((connection: Connection) => {
    setEdges(eds => addEdge({
      ...connection, animated: true, type: 'smoothstep',
      style: { stroke: '#6366f1', strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
    }, eds))
    showToast('Dependency added.', 'success')
  }, [setEdges])

  // ---- add nodes ----
  const nextPos = (count: number) => ({ x: 60 + (count % 4) * 220, y: 60 + Math.floor(count / 4) * 130 })

  const addJobNode = useCallback((job: Job, position?: { x: number; y: number }) => {
    setNodes(ns => [...ns, {
      id: `node-${Date.now()}-${job.id}`, type: 'jobNode',
      position: position ?? nextPos(ns.length),
      data: { label: job.name, job_id: job.id, job_type: job.job_type },
    }])
  }, [setNodes])

  const addWorkflowNode = useCallback((wf: Workflow, position?: { x: number; y: number }) => {
    setNodes(ns => [...ns, {
      id: `node-wf-${Date.now()}-${wf.id}`, type: 'workflowNode',
      position: position ?? nextPos(ns.length),
      data: { label: wf.name, workflow_id: wf.id, node_type: 'workflow' },
    }])
  }, [setNodes])

  const addMultiple = (selJobs: Job[], selWfs: Workflow[]) => {
    setNodes(ns => {
      const adds: Node[] = []
      let c = ns.length
      for (const j of selJobs) adds.push({ id: `node-${Date.now()}-${j.id}-${c}`,   type: 'jobNode',      position: nextPos(c++), data: { label: j.name, job_id: j.id, job_type: j.job_type } })
      for (const w of selWfs)  adds.push({ id: `node-wf-${Date.now()}-${w.id}-${c}`, type: 'workflowNode', position: nextPos(c++), data: { label: w.name, workflow_id: w.id, node_type: 'workflow' } })
      return [...ns, ...adds]
    })
  }

  // ---- layout + fit view ----
  const [layoutTick, setLayoutTick] = useState(0)
  const triggerLayout = () => {
    setNodes(ns => autoLayout(ns, edgesRef.current))
    setLayoutTick(t => t + 1)
  }

  // Delete / Backspace key
  useEffect(() => {
    if (readOnly) return
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      setNodes(ns => { const sel = new Set(ns.filter(n => n.selected).map(n => n.id)); setEdges(es => es.filter(e => !e.selected && !sel.has(e.source) && !sel.has(e.target))); return ns.filter(n => !n.selected) })
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly])

  // ---- save ----
  const handleSave = async () => {
    setSaving(true)
    try {
      const def: WorkflowDefinition = {
        nodes: nodes.map(n => n.type === 'workflowNode'
          ? { id: n.id, workflow_id: n.data.workflow_id, workflow_name: n.data.label, node_type: 'workflow', position: n.position }
          : { id: n.id, job_id: n.data.job_id, job_name: n.data.label, position: n.position }
        ),
        edges: edges.map(e => ({ id: e.id ?? `e-${e.source}-${e.target}`, source: e.source, target: e.target })),
      }
      await onSave(def)
      showToast('Workflow saved.', 'success')
    } catch {
      showToast('Save failed. Please try again.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // ---- drag-and-drop from palette ----
  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (!rfInstance.current) return
    const pos = rfInstance.current.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const jobId = Number(e.dataTransfer.getData(DRAG_JOB))
    if (jobId) { const job = jobs.find(j => j.id === jobId); if (job) addJobNode(job, pos); return }
    const wfId = Number(e.dataTransfer.getData(DRAG_WF))
    if (wfId) { const wf = workflows.find(w => w.id === wfId); if (wf) addWorkflowNode(wf, pos) }
  }, [jobs, workflows, addJobNode, addWorkflowNode])

  const onDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy'
  }, [])

  const canvasHeight = fullScreen ? 'calc(100vh - 120px)' : 500

  return (
    <div className="flex flex-col h-full">
      <style>{`
        .react-flow__node:focus { outline: none !important; }
        .react-flow__nodesselection { display: none !important; }
        .node-actions { pointer-events: auto; }
      `}</style>

      {/* Toolbar */}
      {!readOnly && (
        <div className="flex items-center gap-2 flex-wrap px-3 py-2 bg-white border-b border-gray-100">
          <div className="flex items-center gap-3 mr-auto">
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />{nodes.length} node{nodes.length !== 1 ? 's' : ''}
            </span>
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />{edges.length} connection{edges.length !== 1 ? 's' : ''}
            </span>
          </div>

          <button onClick={triggerLayout} title="Organise nodes then fit view"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
            <LayoutDashboard className="w-3.5 h-3.5" /> Fit &amp; Organise
          </button>

          <div className="w-px h-5 bg-gray-200" />

          {(() => {
            const disabled = saving || nodes.length === 0 || canSave === false
            const title = canSave === false ? 'Enter a workflow name' : nodes.length === 0 ? 'Add at least one node' : undefined
            return (
              <button onClick={handleSave} disabled={disabled} title={title}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                {saving && <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                Save Workflow
              </button>
            )
          })()}

          {onRun && (
            <button onClick={onRun} className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors">
              ▶ Run
            </button>
          )}
        </div>
      )}

      {/* Body */}
      <div className="flex flex-1 overflow-hidden" style={{ height: canvasHeight }}>
        <div
          ref={reactFlowWrapper}
          className="flex-1 relative bg-gradient-to-br from-slate-50 to-indigo-50/30"
          onDrop={!readOnly ? onDrop : undefined}
          onDragOver={!readOnly ? onDragOver : undefined}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={readOnly ? undefined : onNodesChange}
            onEdgesChange={readOnly ? undefined : onEdgesChange}
            onConnect={readOnly ? undefined : onConnect}
            isValidConnection={readOnly ? undefined : isValidConnection}
            nodeTypes={nodeTypes}
            onInit={inst => { rfInstance.current = inst }}
            fitView
            fitViewOptions={{ padding: 0.25, maxZoom: 1.2 }}
            nodesDraggable={!readOnly}
            nodesConnectable={!readOnly}
            elementsSelectable={!readOnly}
            deleteKeyCode={null}
            selectionOnDrag={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#cbd5e1" />
            <Controls
              showInteractive={!readOnly}
              onFitView={!readOnly ? triggerLayout : undefined}
              style={{ borderRadius: 12, border: '1px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
            />
            <MiniMap maskColor="rgba(241,245,249,0.7)" style={{ borderRadius: 12, border: '1px solid #e2e8f0' }} />

            <FitViewOnLayout layoutTick={layoutTick} />

            {toast && (
              <Panel position="top-center">
                <ValidationToast message={toast.message} type={toast.type} />
              </Panel>
            )}

            {nodes.length === 0 && !readOnly && (
              <Panel position="top-center">
                <div className="mt-20 text-center pointer-events-none select-none">
                  <GitBranch className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                  <p className="text-sm font-medium text-gray-400">No nodes yet</p>
                  <p className="text-xs text-gray-300 mt-1">Drag from the right panel or click to add</p>
                </div>
              </Panel>
            )}
          </ReactFlow>
        </div>

        {!readOnly && (
          <Palette jobs={jobs} workflows={workflows}
            onAddJob={j => addJobNode(j)} onAddWorkflow={w => addWorkflowNode(w)} onAddMultiple={addMultiple}
          />
        )}
      </div>
    </div>
  )
}
