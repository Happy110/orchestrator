import { useCallback, useEffect, useRef, useState } from 'react'
import ReactFlow, {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Connection,
  type Node,
  type Edge,
  type NodeTypes,
  Handle,
  Position,
  MarkerType,
  Panel,
} from 'reactflow'
import 'reactflow/dist/style.css'
import type { Job, WorkflowDefinition } from '../types'
import {
  Plus, Trash2, Zap, LayoutDashboard, AlertTriangle, CheckCircle2,
  GitBranch, Terminal, Code2, Cpu, FileCode,
} from 'lucide-react'

// ---------------------------------------------------------------------------
// Cycle detection (DFS) — prevents circular dependencies in the DAG
// ---------------------------------------------------------------------------
function wouldCreateCycle(edges: Edge[], source: string, target: string): boolean {
  // Can we reach `source` starting from `target` through existing edges?
  // If yes, adding source→target closes a loop.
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
// Auto-layout — arrange nodes in topological layers (left → right)
// ---------------------------------------------------------------------------
function autoLayout(nodes: Node[], edges: Edge[]): Node[] {
  const NODE_W = 190, NODE_H = 80, COL_GAP = 100, ROW_GAP = 60

  // Build in-degree map
  const inDegree = new Map<string, number>()
  const adj = new Map<string, string[]>()
  for (const n of nodes) { inDegree.set(n.id, 0); adj.set(n.id, []) }
  for (const e of edges) {
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1)
    adj.get(e.source)!.push(e.target)
  }

  // Kahn's BFS layering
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
  // Any nodes not in a layer (cycles shouldn't happen post-validation, but be safe)
  const remaining = nodes.filter(n => !processed.has(n.id)).map(n => n.id)
  if (remaining.length) layers.push(remaining)

  // Assign positions
  const posMap = new Map<string, { x: number; y: number }>()
  layers.forEach((layer, col) => {
    const totalH = layer.length * NODE_H + (layer.length - 1) * ROW_GAP
    const startY = -totalH / 2
    layer.forEach((id, row) => {
      posMap.set(id, { x: col * (NODE_W + COL_GAP) + 40, y: startY + row * (NODE_H + ROW_GAP) + 300 })
    })
  })

  return nodes.map(n => ({
    ...n,
    position: posMap.get(n.id) ?? n.position,
  }))
}

// ---------------------------------------------------------------------------
// Job type config (icon + colors)
// ---------------------------------------------------------------------------
const JOB_TYPE_CFG: Record<string, { label: string; icon: React.ElementType; bg: string; text: string; border: string }> = {
  command:    { label: 'CMD',        icon: Terminal,  bg: 'bg-indigo-100', text: 'text-indigo-700', border: 'border-indigo-400' },
  shell:      { label: 'Shell',      icon: Code2,     bg: 'bg-purple-100', text: 'text-purple-700', border: 'border-purple-400' },
  python:     { label: 'Python',     icon: FileCode,  bg: 'bg-blue-100',   text: 'text-blue-700',   border: 'border-blue-400'   },
  powershell: { label: 'PS',         icon: Cpu,       bg: 'bg-green-100',  text: 'text-green-700',  border: 'border-green-400'  },
  batch:      { label: 'Batch',      icon: GitBranch, bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-400' },
}

// ---------------------------------------------------------------------------
// Custom JobNode
// ---------------------------------------------------------------------------
function JobNode({ data, selected }: {
  data: { label: string; job_type?: string; index?: number }
  selected?: boolean
}) {
  const cfg = JOB_TYPE_CFG[data.job_type ?? ''] ?? { label: '?', icon: Zap, bg: 'bg-gray-100', text: 'text-gray-600', border: 'border-gray-300' }
  const Icon = cfg.icon

  return (
    <div className={`
      relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px]
      ${selected
        ? 'border-indigo-500 shadow-lg shadow-indigo-100 ring-2 ring-indigo-200'
        : `${cfg.border} hover:shadow-md hover:shadow-indigo-50`}
    `}>
      {/* Target handle (top — receives connections FROM dependencies) */}
      <Handle
        type="target"
        position={Position.Left}
        style={{
          background: '#6366f1', width: 12, height: 12,
          border: '2px solid white', left: -6,
          boxShadow: '0 0 0 2px #6366f1',
        }}
      />

      <div className="px-4 py-3">
        {/* Type badge */}
        <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 ${cfg.bg} ${cfg.text}`}>
          <Icon className="w-3 h-3" />
          {cfg.label}
        </div>
        {/* Job name */}
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label}</p>
        {data.index !== undefined && (
          <p className="text-[10px] text-gray-400 mt-0.5">Node #{data.index + 1}</p>
        )}
      </div>

      {/* Source handle (right — drag FROM here to create a dependency) */}
      <Handle
        type="source"
        position={Position.Right}
        style={{
          background: '#10b981', width: 12, height: 12,
          border: '2px solid white', right: -6,
          boxShadow: '0 0 0 2px #10b981',
        }}
      />
    </div>
  )
}

const nodeTypes: NodeTypes = { jobNode: JobNode }

// ---------------------------------------------------------------------------
// Validation toast
// ---------------------------------------------------------------------------
function ValidationToast({ message, type }: { message: string; type: 'error' | 'success' }) {
  return (
    <div className={`
      flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium
      ${type === 'error' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}
    `}>
      {type === 'error'
        ? <AlertTriangle className="w-4 h-4 flex-shrink-0" />
        : <CheckCircle2 className="w-4 h-4 flex-shrink-0" />}
      {message}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------
export interface WorkflowBuilderProps {
  jobs: Job[]
  initial?: WorkflowDefinition
  onSave: (def: WorkflowDefinition) => Promise<void> | void
  onRun?: () => void
  readOnly?: boolean
  fullScreen?: boolean
}

// ---------------------------------------------------------------------------
// WorkflowBuilder
// ---------------------------------------------------------------------------
export function WorkflowBuilder({
  jobs,
  initial,
  onSave,
  onRun,
  readOnly = false,
  fullScreen = false,
}: WorkflowBuilderProps) {
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'success' } | null>(null)
  const [selectedJob, setSelectedJob] = useState<number | ''>('')
  const [saving, setSaving] = useState(false)

  const showToast = (message: string, type: 'error' | 'success') => {
    setToast({ message, type })
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 3000)
  }

  // Build initial nodes + edges from saved definition
  const makeNodes = (def?: WorkflowDefinition): Node[] =>
    (def?.nodes ?? []).map((n, i) => ({
      id: n.id,
      position: n.position,
      data: {
        label: n.job_name,
        job_id: n.job_id,
        job_type: jobs.find(j => j.id === n.job_id)?.job_type,
        index: i,
      },
      type: 'jobNode',
    }))

  const makeEdges = (def?: WorkflowDefinition): Edge[] =>
    (def?.edges ?? []).map(e => ({
      id: e.id,
      source: e.source,
      target: e.target,
      animated: true,
      type: 'smoothstep',
      label: 'runs before',
      labelStyle: { fontSize: 9, fill: '#94a3b8' },
      labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.9 },
      labelBgPadding: [4, 2] as [number, number],
      style: { stroke: '#6366f1', strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
    }))

  const [nodes, setNodes, onNodesChange] = useNodesState(makeNodes(initial))
  const [edges, setEdges, onEdgesChange] = useEdgesState(makeEdges(initial))

  // Re-sync when initial changes (e.g. after external save)
  useEffect(() => {
    setNodes(makeNodes(initial))
    setEdges(makeEdges(initial))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  // ---------------------------------------------------------------------------
  // Connection validation — the key guard against invalid DAGs
  // ---------------------------------------------------------------------------
  const isValidConnection = useCallback((connection: Connection) => {
    const { source, target } = connection
    if (!source || !target) return false

    // 1. No self-loops
    if (source === target) {
      showToast('A job cannot depend on itself.', 'error')
      return false
    }

    // 2. No duplicate edges
    const dup = edges.some(e => e.source === source && e.target === target)
    if (dup) {
      showToast('This dependency already exists.', 'error')
      return false
    }

    // 3. No cycles — adding source→target must not close a loop
    if (wouldCreateCycle(edges, source, target)) {
      showToast(
        'Cannot connect: this would create a circular dependency (infinite loop).',
        'error'
      )
      return false
    }

    return true
  }, [edges])

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges(eds =>
        addEdge(
          {
            ...connection,
            animated: true,
            type: 'smoothstep',
            label: 'runs before',
            labelStyle: { fontSize: 9, fill: '#94a3b8' },
            labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.9 },
            labelBgPadding: [4, 2],
            style: { stroke: '#6366f1', strokeWidth: 2 },
            markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
          },
          eds
        )
      )
      showToast('Dependency added.', 'success')
    },
    [setEdges]
  )

  // ---------------------------------------------------------------------------
  // Add / remove nodes
  // ---------------------------------------------------------------------------
  const addNode = () => {
    if (!selectedJob) return
    const job = jobs.find(j => j.id === Number(selectedJob))
    if (!job) return
    const id = `node-${Date.now()}`
    const col = nodes.length % 4
    const row = Math.floor(nodes.length / 4)
    const newNode: Node = {
      id,
      position: { x: 60 + col * 220, y: 60 + row * 130 },
      data: { label: job.name, job_id: job.id, job_type: job.job_type, index: nodes.length },
      type: 'jobNode',
    }
    setNodes(ns => [...ns, newNode])
    setSelectedJob('')
  }

  const removeSelected = () => {
    const selectedNodeIds = new Set(nodes.filter(n => n.selected).map(n => n.id))
    setNodes(ns => ns.filter(n => !n.selected))
    setEdges(es => es.filter(e => !e.selected && !selectedNodeIds.has(e.source) && !selectedNodeIds.has(e.target)))
  }

  const handleAutoLayout = () => {
    setNodes(ns => autoLayout(ns, edges))
  }

  // ---------------------------------------------------------------------------
  // Keyboard: Delete / Backspace removes selected elements
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (readOnly) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const tag = (e.target as HTMLElement).tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
        removeSelected()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, readOnly])

  // ---------------------------------------------------------------------------
  // Save
  // ---------------------------------------------------------------------------
  const handleSave = async () => {
    setSaving(true)
    try {
      const def: WorkflowDefinition = {
        nodes: nodes.map(n => ({
          id: n.id,
          job_id: n.data.job_id,
          job_name: n.data.label,
          position: n.position,
        })),
        edges: edges.map(e => ({ id: e.id, source: e.source, target: e.target })),
      }
      await onSave(def)
      showToast('Workflow saved.', 'success')
    } catch {
      showToast('Save failed. Please try again.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const canvasHeight = fullScreen ? 'calc(100vh - 120px)' : 500
  const hasSelection = nodes.some(n => n.selected) || edges.some(e => e.selected)

  return (
    <div className="flex flex-col h-full gap-0">
      {/* ------------------------------------------------------------------ */}
      {/* Toolbar                                                             */}
      {/* ------------------------------------------------------------------ */}
      {!readOnly && (
        <div className="flex items-center gap-2 flex-wrap px-3 py-2.5 bg-white border-b border-gray-100">
          {/* Stats */}
          <div className="flex items-center gap-3 mr-auto">
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              {nodes.length} job{nodes.length !== 1 ? 's' : ''}
            </span>
            <span className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {edges.length} connection{edges.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Add job */}
          <select
            className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 min-w-[160px]"
            value={selectedJob}
            onChange={e => setSelectedJob(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">+ Add a job…</option>
            {jobs.map(j => (
              <option key={j.id} value={j.id}>{j.name}</option>
            ))}
          </select>
          <button
            onClick={addNode}
            disabled={!selectedJob}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>

          {/* Divider */}
          <div className="w-px h-5 bg-gray-200" />

          {/* Auto-layout */}
          <button
            onClick={handleAutoLayout}
            title="Auto-arrange nodes in dependency order"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
          >
            <LayoutDashboard className="w-3.5 h-3.5" /> Auto-layout
          </button>

          {/* Remove selected */}
          {hasSelection && (
            <button
              onClick={removeSelected}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-sm hover:bg-rose-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove selected
            </button>
          )}

          {/* Divider */}
          <div className="w-px h-5 bg-gray-200" />

          {/* Save */}
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-700 disabled:opacity-50 transition-colors"
          >
            {saving ? (
              <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : null}
            Save Workflow
          </button>

          {onRun && (
            <button
              onClick={onRun}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors"
            >
              ▶ Run
            </button>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Legend (read-only or hint bar)                                      */}
      {/* ------------------------------------------------------------------ */}
      {!readOnly && (
        <div className="flex items-center gap-6 px-3 py-1.5 bg-slate-50 border-b border-gray-100 text-[11px] text-gray-500">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-emerald-200" />
            Right handle = drag to create dependency
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-indigo-500 ring-2 ring-indigo-200" />
            Left handle = receives dependency
          </span>
          <span>Arrow means "runs before" →</span>
          <span className="ml-auto text-gray-400">Del/Backspace = remove selected</span>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Canvas                                                              */}
      {/* ------------------------------------------------------------------ */}
      <div style={{ height: canvasHeight }} className="flex-1 relative bg-gradient-to-br from-slate-50 to-indigo-50/30">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={readOnly ? undefined : onNodesChange}
          onEdgesChange={readOnly ? undefined : onEdgesChange}
          onConnect={readOnly ? undefined : onConnect}
          isValidConnection={readOnly ? undefined : isValidConnection}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.25, maxZoom: 1.2 }}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          elementsSelectable={!readOnly}
          deleteKeyCode={null}       // we handle delete ourselves
          proOptions={{ hideAttribution: true }}
          defaultEdgeOptions={{
            type: 'smoothstep',
            animated: true,
          }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            color="#cbd5e1"
          />
          <Controls
            showInteractive={!readOnly}
            style={{
              borderRadius: 12,
              border: '1px solid #e2e8f0',
              boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            }}
          />
          <MiniMap
            nodeColor={n => JOB_TYPE_CFG[n.data?.job_type ?? '']?.border?.replace('border-', '#') ?? '#6366f1'}
            maskColor="rgba(241,245,249,0.7)"
            style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}
          />

          {/* Toast notification */}
          {toast && (
            <Panel position="top-center">
              <ValidationToast message={toast.message} type={toast.type} />
            </Panel>
          )}

          {/* Empty state */}
          {nodes.length === 0 && (
            <Panel position="top-center">
              <div className="mt-20 text-center pointer-events-none select-none">
                <GitBranch className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                <p className="text-sm font-medium text-gray-400">No jobs added yet</p>
                <p className="text-xs text-gray-300 mt-1">Select a job above and click Add</p>
              </div>
            </Panel>
          )}
        </ReactFlow>
      </div>
    </div>
  )
}
