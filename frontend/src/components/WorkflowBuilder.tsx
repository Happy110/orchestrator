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
  EdgeLabelRenderer,
  BaseEdge,
  getSmoothStepPath,
  type EdgeProps,
} from 'reactflow'
import 'reactflow/dist/style.css'
import type { Job, Workflow, WorkflowDefinition, EdgeCondition, WorkflowNodeType } from '../types'
import {
  Trash2, Zap, LayoutDashboard, AlertTriangle, CheckCircle2,
  GitBranch, Terminal, Code2, Cpu, FileCode, ChevronLeft, ExternalLink,
  Shuffle, Repeat, Filter, SplitSquareHorizontal, Columns, CheckSquare, Variable, Database,
  GitMerge, Clock, Globe, Bell, ShieldAlert, RotateCcw,
  UserCheck, Search, FileText, Archive, FolderOpen, HardDrive,
  Layers, Radio, Inbox, Hash, CheckCircle, ClipboardList, Bot, MessageSquare, Tag,
} from 'lucide-react'
import {
  IfNode, SwitchNode, FailNode,
  ForEachNode, UntilNode, FilterNode, SplitNode, DeriveNode, ValidateNode, SetVarNode, GetVarNode,
  ForkNode, JoinNode, DelayNode, WebhookNode, NotifyNode, TryCatchNode, RetryWrapperNode,
  ApproveNode, MergeNode, TimerNode,
  JSONPathNode, TemplateNode, MapTransformNode, ReduceTransformNode,
  DBQueryNode, FileOpNode, CacheOpNode,
  SubflowNode, EmitEventNode, WaitEventNode,
  CounterNode, CheckpointNode, AuditLogNode,
  LLMCallNode, PromptTemplateNode, ClassifierNode,
  GroupNode, StickyNode, BreakpointNode,
  type IfNodeData, type SwitchNodeData, type FailNodeData,
  type ForEachNodeData, type UntilNodeData, type FilterNodeData, type SplitNodeData,
  type DeriveNodeData, type ValidateNodeData, type SetVarNodeData, type GetVarNodeData,
  type ForkNodeData, type JoinNodeData, type DelayNodeData, type WebhookNodeData,
  type NotifyNodeData, type TryCatchNodeData, type RetryWrapperNodeData,
  type ApproveNodeData, type MergeNodeData, type TimerNodeData,
  type JSONPathNodeData, type TemplateNodeData, type MapTransformNodeData, type ReduceTransformNodeData,
  type DBQueryNodeData, type FileOpNodeData, type CacheOpNodeData,
  type SubflowNodeData, type EmitEventNodeData, type WaitEventNodeData,
  type CounterNodeData, type CheckpointNodeData, type AuditLogNodeData,
  type LLMCallNodeData, type PromptTemplateNodeData, type ClassifierNodeData,
  type GroupNodeData, type StickyNodeData, type BreakpointNodeData,
} from './workflow/ControlNodes'
import { NodeConfigPanel } from './workflow/NodeConfigPanel'
import { ExecutionMonitor } from './workflow/ExecutionMonitor'

// ---------------------------------------------------------------------------
// Edge condition config
// ---------------------------------------------------------------------------

const EDGE_CONDITION_CFG: Record<EdgeCondition, { label: string; color: string }> = {
  on_success:    { label: 'Success',    color: '#22c55e' },
  on_failure:    { label: 'Failure',    color: '#ef4444' },
  on_completion: { label: 'Complete',   color: '#a855f7' },
  on_skipped:    { label: 'Skipped',    color: '#f59e0b' },
}

function getEdgeStyle(condition: EdgeCondition = 'on_success') {
  const cfg = EDGE_CONDITION_CFG[condition] ?? EDGE_CONDITION_CFG.on_success
  return { stroke: cfg.color, strokeWidth: 2 }
}

// Custom edge with condition label
function ConditionalEdge({
  id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
  data, markerEnd, style,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition })
  const condition: EdgeCondition = data?.condition ?? 'on_success'
  const cfg = EDGE_CONDITION_CFG[condition]

  if (condition === 'on_success') {
    // Default — no label, standard look
    return <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
  }

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
      <EdgeLabelRenderer>
        <div
          style={{ position: 'absolute', transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`, pointerEvents: 'all' }}
          className="nodrag nopan"
        >
          <span
            className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border"
            style={{ background: 'white', color: cfg.color, borderColor: cfg.color }}
          >
            {cfg.label}
          </span>
        </div>
      </EdgeLabelRenderer>
    </>
  )
}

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
  lastExecutionId?: string | null
  lastNodeResults?: Record<string, any> | null
}

// ---------------------------------------------------------------------------
// Palette — right panel (resizable) — no checkboxes, row highlight on select
// ---------------------------------------------------------------------------
const DRAG_JOB = 'application/reactflow-job'
const DRAG_WF  = 'application/reactflow-workflow'
const PALETTE_DEFAULT = 224
const PALETTE_MIN     = 160
const PALETTE_MAX     = 420
type PaletteTab = 'jobs' | 'workflows' | 'flow'

const CONTROL_FLOW_ITEMS: { type: string; label: string; desc: string; icon: React.ElementType; color: string }[] = [
  { type: 'if',                label: 'If Condition',      desc: 'TRUE / FALSE branch',   icon: GitBranch,            color: 'bg-amber-100 text-amber-700'   },
  { type: 'switch',            label: 'Switch',            desc: 'Multi-case routing',    icon: Shuffle,              color: 'bg-purple-100 text-purple-700' },
  { type: 'fail',              label: 'Fail',              desc: 'Terminate workflow',    icon: AlertTriangle,        color: 'bg-red-100 text-red-700'       },
  { type: 'foreach',           label: 'ForEach',           desc: 'Iterate over a list',   icon: Repeat,               color: 'bg-green-100 text-green-700'   },
  { type: 'until',             label: 'Until Loop',        desc: 'Loop / Exit branches',  icon: Repeat,               color: 'bg-cyan-100 text-cyan-700'     },
  { type: 'filter',            label: 'Filter',            desc: 'Filter list by expr',   icon: Filter,               color: 'bg-teal-100 text-teal-700'     },
  { type: 'conditional_split', label: 'Cond. Split',       desc: 'Split on condition',    icon: SplitSquareHorizontal, color: 'bg-orange-100 text-orange-700' },
  { type: 'derived_column',    label: 'Derive Column',     desc: 'Compute & store value', icon: Columns,              color: 'bg-sky-100 text-sky-700'       },
  { type: 'validate',          label: 'Validate',          desc: 'Check rules',           icon: CheckSquare,          color: 'bg-indigo-100 text-indigo-700' },
  { type: 'set_var',           label: 'Set Variable',      desc: 'Assign a variable',     icon: Variable,             color: 'bg-violet-100 text-violet-700' },
  { type: 'get_var',           label: 'Get Variable',      desc: 'Read a variable',       icon: Database,             color: 'bg-pink-100 text-pink-700'     },
  // Phase 6 — Parallel
  { type: 'fork',              label: 'Fork',              desc: 'Start parallel branches', icon: GitBranch,           color: 'bg-blue-100 text-blue-700'     },
  { type: 'join',              label: 'Join',              desc: 'Merge parallel branches', icon: GitMerge,            color: 'bg-blue-100 text-blue-700'     },
  // Phase 7 — Integration
  { type: 'delay',             label: 'Delay',             desc: 'Wait N seconds',          icon: Clock,               color: 'bg-gray-100 text-gray-700'     },
  { type: 'webhook',           label: 'Webhook',           desc: 'HTTP call',               icon: Globe,               color: 'bg-slate-100 text-slate-700'   },
  { type: 'notify',            label: 'Notify',            desc: 'Send notification',       icon: Bell,                color: 'bg-yellow-100 text-yellow-700' },
  // Phase 8 — Error Handling
  { type: 'try_catch',         label: 'Try/Catch',         desc: 'Catch node failures',     icon: ShieldAlert,         color: 'bg-orange-100 text-orange-700' },
  { type: 'retry_wrapper',     label: 'Retry',             desc: 'Retry on failure',        icon: RotateCcw,           color: 'bg-amber-100 text-amber-700'   },
  // Phase 9 — Human Gate / Merge / Timer
  { type: 'approve',           label: 'Approval Gate',     desc: 'Human-in-the-loop',       icon: UserCheck,           color: 'bg-yellow-100 text-yellow-700' },
  { type: 'merge',             label: 'Merge',             desc: 'Collect multiple vars',   icon: GitMerge,            color: 'bg-slate-100 text-slate-700'   },
  { type: 'timer',             label: 'Timer',             desc: 'Wait until datetime',     icon: Clock,               color: 'bg-indigo-100 text-indigo-700' },
  // Phase 10 — Data Transform
  { type: 'jsonpath',          label: 'JSONPath',          desc: 'Extract from JSON',       icon: Search,              color: 'bg-cyan-100 text-cyan-700'     },
  { type: 'template',          label: 'Template',          desc: 'Render string template',  icon: FileText,            color: 'bg-lime-100 text-lime-700'     },
  { type: 'map_transform',     label: 'Map Transform',     desc: 'Map list items',          icon: Shuffle,             color: 'bg-emerald-100 text-emerald-700'},
  { type: 'reduce_transform',  label: 'Reduce Transform',  desc: 'Reduce list to value',    icon: Archive,             color: 'bg-teal-100 text-teal-700'     },
  // Phase 11 — Integration
  { type: 'db_query',          label: 'DB Query',          desc: 'Run database query',      icon: Database,            color: 'bg-blue-100 text-blue-800'     },
  { type: 'file_op',           label: 'File Op',           desc: 'Read / write files',      icon: FolderOpen,          color: 'bg-stone-100 text-stone-700'   },
  { type: 'cache_op',          label: 'Cache Op',          desc: 'Get / set / delete cache',icon: HardDrive,           color: 'bg-purple-100 text-purple-700' },
  // Phase 12 — Sub-workflow / Events
  { type: 'subflow',           label: 'Sub-Workflow',       desc: 'Invoke another workflow', icon: Layers,              color: 'bg-blue-100 text-blue-800'     },
  { type: 'emit_event',        label: 'Emit Event',         desc: 'Publish to event bus',    icon: Radio,               color: 'bg-fuchsia-100 text-fuchsia-700'},
  { type: 'wait_event',        label: 'Wait Event',         desc: 'Wait for event',          icon: Inbox,               color: 'bg-fuchsia-100 text-fuchsia-700'},
  // Phase 13 — Metrics / Audit
  { type: 'counter',           label: 'Counter',            desc: 'Increment a counter',     icon: Hash,                color: 'bg-rose-100 text-rose-700'     },
  { type: 'checkpoint',        label: 'Checkpoint',         desc: 'Snapshot variables',      icon: CheckCircle2,        color: 'bg-green-100 text-green-700'   },
  { type: 'audit_log',         label: 'Audit Log',          desc: 'Log with level',          icon: ClipboardList,       color: 'bg-slate-100 text-slate-700'   },
  // Phase 14 — AI / LLM
  { type: 'llm_call',          label: 'LLM Call',           desc: 'Call Anthropic Claude',   icon: Bot,                 color: 'bg-purple-100 text-purple-800' },
  { type: 'prompt_template',   label: 'Prompt Template',    desc: 'Build prompt string',     icon: MessageSquare,       color: 'bg-violet-100 text-violet-700' },
  { type: 'classifier',        label: 'Classifier',         desc: 'Rule-based classifier',   icon: Tag,                 color: 'bg-purple-100 text-purple-700' },
  // Phase 15 — Canvas Enhancements
  { type: 'group',             label: 'Group',              desc: 'Visual grouping box',     icon: Layers,              color: 'bg-blue-100 text-blue-600'     },
  { type: 'sticky',            label: 'Sticky Note',        desc: 'Annotation / comment',    icon: FileText,            color: 'bg-yellow-100 text-yellow-700' },
  { type: 'breakpoint',        label: 'Breakpoint',         desc: 'Debug pause point',       icon: AlertTriangle,       color: 'bg-red-100 text-red-700'       },
]

function Palette({ jobs, workflows, onAddJob, onAddWorkflow, onAddMultiple, onAddControlNode }: {
  jobs: Job[]
  workflows: Workflow[]
  onAddJob: (job: Job) => void
  onAddWorkflow: (wf: Workflow) => void
  onAddMultiple: (jobs: Job[], wfs: Workflow[]) => void
  onAddControlNode: (type: string) => void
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
          {(['jobs', 'workflows', 'flow'] as PaletteTab[]).map(t => (
            <button key={t} onClick={() => { setTab(t); setSearch(''); setSelected(new Set()) }}
              className={`flex-1 py-2 text-[11px] font-semibold uppercase tracking-wide transition-colors ${tab === t ? 'bg-white text-indigo-600 border-b-2 border-indigo-500' : 'text-gray-400 hover:text-gray-600'}`}>
              {t === 'jobs' ? `Jobs` : t === 'workflows' ? `Flows` : 'Flow'}
            </button>
          ))}
        </div>

        {/* Search (not shown for flow tab) */}
        {tab !== 'flow' && (
          <div className="px-2 pt-2 pb-1 flex-shrink-0">
            <input className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
              placeholder={`Search ${tab}…`} value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        )}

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

        {/* Control-flow items */}
        {tab === 'flow' && (
          <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1.5">
            <p className="text-[10px] text-gray-400 px-1 pb-1 uppercase tracking-widest font-semibold">Control Flow</p>
            {CONTROL_FLOW_ITEMS.map(item => {
              const Icon = item.icon
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => onAddControlNode(item.type)}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg border border-gray-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/60 transition-all text-left active:scale-95"
                >
                  <div className={`w-6 h-6 rounded flex-shrink-0 flex items-center justify-center ${item.color}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-700">{item.label}</p>
                    <p className="text-[10px] text-gray-400">{item.desc}</p>
                  </div>
                </button>
              )
            })}
            <div className="pt-2 border-t border-gray-100">
              <p className="text-[10px] text-gray-400 px-1 pb-1 uppercase tracking-widest font-semibold">Edge Conditions</p>
              {Object.entries(EDGE_CONDITION_CFG).map(([key, cfg]) => (
                <div key={key} className="flex items-center gap-2 px-2 py-1">
                  <span className="w-2 h-2 rounded-full" style={{ background: cfg.color }} />
                  <span className="text-[10px] text-gray-500"><span className="font-mono">{key}</span> — {cfg.label}</span>
                </div>
              ))}
              <p className="text-[10px] text-gray-400 px-2 pt-1">Click an edge to change its condition.</p>
            </div>
          </div>
        )}

        {/* Item list */}
        {tab !== 'flow' && (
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

        )}
        <div className="px-2 py-1.5 border-t border-gray-200 text-[10px] text-gray-400 text-center leading-tight flex-shrink-0">
          {tab === 'flow' ? 'Click to add control node' : 'Click = add · Shift+click = select · Drag = place'}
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
  lastExecutionId = null,
  lastNodeResults = null,
}: WorkflowBuilderProps) {
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'success' } | null>(null)
  const [saving, setSaving] = useState(false)
  const reactFlowWrapper = useRef<HTMLDivElement>(null)
  const rfInstance = useRef<ReactFlowInstance | null>(null)

  // Config panel state
  const [configPanel, setConfigPanel] = useState<{
    nodeId: string; nodeType: string; label: string; config: Record<string, any>
  } | null>(null)

  // Execution monitor panel
  const [showMonitor, setShowMonitor] = useState(false)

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

  const nodesRef = useRef<Node[]>([])
  const openConfigPanel = useCallback((nodeId: string) => {
    const node = nodesRef.current.find(n => n.id === nodeId)
    if (!node) return
    setConfigPanel({
      nodeId,
      nodeType: node.data.node_type as string,
      label: node.data.label || '',
      config: node.data.config || {},
    })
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
    ifNode:       (props: NodeProps<IfNodeData>)       => <IfNode       {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    switchNode:   (props: NodeProps<SwitchNodeData>)   => <SwitchNode   {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    failNode:     (props: NodeProps<FailNodeData>)     => <FailNode     {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    foreachNode:  (props: NodeProps<ForEachNodeData>)  => <ForEachNode  {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    untilNode:    (props: NodeProps<UntilNodeData>)    => <UntilNode    {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    filterNode:   (props: NodeProps<FilterNodeData>)   => <FilterNode   {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    splitNode:    (props: NodeProps<SplitNodeData>)    => <SplitNode    {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    deriveNode:   (props: NodeProps<DeriveNodeData>)   => <DeriveNode   {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    validateNode: (props: NodeProps<ValidateNodeData>) => <ValidateNode {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    setVarNode:   (props: NodeProps<SetVarNodeData>)   => <SetVarNode   {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    getVarNode:        (props: NodeProps<GetVarNodeData>)        => <GetVarNode        {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    forkNode:          (props: NodeProps<ForkNodeData>)          => <ForkNode          {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    joinNode:          (props: NodeProps<JoinNodeData>)          => <JoinNode          {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    delayNode:         (props: NodeProps<DelayNodeData>)         => <DelayNode         {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    webhookNode:       (props: NodeProps<WebhookNodeData>)       => <WebhookNode       {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    notifyNode:        (props: NodeProps<NotifyNodeData>)        => <NotifyNode        {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    tryCatchNode:      (props: NodeProps<TryCatchNodeData>)      => <TryCatchNode      {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    retryWrapperNode:    (props: NodeProps<RetryWrapperNodeData>)    => <RetryWrapperNode    {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    approveNode:         (props: NodeProps<ApproveNodeData>)         => <ApproveNode         {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    mergeNode:           (props: NodeProps<MergeNodeData>)           => <MergeNode           {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    timerNode:           (props: NodeProps<TimerNodeData>)           => <TimerNode           {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    jsonpathNode:        (props: NodeProps<JSONPathNodeData>)        => <JSONPathNode        {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    templateNode:        (props: NodeProps<TemplateNodeData>)        => <TemplateNode        {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    mapTransformNode:    (props: NodeProps<MapTransformNodeData>)    => <MapTransformNode    {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    reduceTransformNode: (props: NodeProps<ReduceTransformNodeData>) => <ReduceTransformNode {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    dbQueryNode:         (props: NodeProps<DBQueryNodeData>)         => <DBQueryNode         {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    fileOpNode:          (props: NodeProps<FileOpNodeData>)          => <FileOpNode          {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    cacheOpNode:         (props: NodeProps<CacheOpNodeData>)         => <CacheOpNode         {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    subflowNode:         (props: NodeProps<SubflowNodeData>)         => <SubflowNode         {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    emitEventNode:       (props: NodeProps<EmitEventNodeData>)       => <EmitEventNode       {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    waitEventNode:       (props: NodeProps<WaitEventNodeData>)       => <WaitEventNode       {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    counterNode:         (props: NodeProps<CounterNodeData>)         => <CounterNode         {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    checkpointNode:      (props: NodeProps<CheckpointNodeData>)      => <CheckpointNode      {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    auditLogNode:        (props: NodeProps<AuditLogNodeData>)        => <AuditLogNode        {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    llmCallNode:         (props: NodeProps<LLMCallNodeData>)         => <LLMCallNode         {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    promptTemplateNode:  (props: NodeProps<PromptTemplateNodeData>)  => <PromptTemplateNode  {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    classifierNode:      (props: NodeProps<ClassifierNodeData>)      => <ClassifierNode      {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    groupNode:           (props: NodeProps<GroupNodeData>)           => <GroupNode           {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    stickyNode:          (props: NodeProps<StickyNodeData>)          => <StickyNode          {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
    breakpointNode:      (props: NodeProps<BreakpointNodeData>)      => <BreakpointNode      {...props} data={{ ...props.data, onRemove: removeNodeStable, onConfigure: openConfigPanel }} />,
  }), [removeNodeStable, editJobStable, editWorkflowStable, openConfigPanel])

  const edgeTypes = useMemo(() => ({ conditional: ConditionalEdge }), [])

  // ---- build RF nodes/edges from definition ----
  const CF_NODE_TYPE_MAP: Record<string, string> = {
    if: 'ifNode', switch: 'switchNode', fail: 'failNode',
    foreach: 'foreachNode', until: 'untilNode', filter: 'filterNode',
    conditional_split: 'splitNode', derived_column: 'deriveNode',
    validate: 'validateNode', set_var: 'setVarNode', get_var: 'getVarNode',
    fork: 'forkNode', join: 'joinNode',
    delay: 'delayNode', webhook: 'webhookNode', notify: 'notifyNode',
    try_catch: 'tryCatchNode', retry_wrapper: 'retryWrapperNode',
    approve: 'approveNode', merge: 'mergeNode', timer: 'timerNode',
    jsonpath: 'jsonpathNode', template: 'templateNode',
    map_transform: 'mapTransformNode', reduce_transform: 'reduceTransformNode',
    db_query: 'dbQueryNode', file_op: 'fileOpNode', cache_op: 'cacheOpNode',
    subflow: 'subflowNode', emit_event: 'emitEventNode', wait_event: 'waitEventNode',
    counter: 'counterNode', checkpoint: 'checkpointNode', audit_log: 'auditLogNode',
    llm_call: 'llmCallNode', prompt_template: 'promptTemplateNode', classifier: 'classifierNode',
    group: 'groupNode', sticky: 'stickyNode', breakpoint: 'breakpointNode',
  }
  const CF_NODE_DEFAULT_LABEL: Record<string, string> = {
    if: 'If Condition', switch: 'Switch', fail: 'Fail',
    foreach: 'ForEach', until: 'Until Loop', filter: 'Filter',
    conditional_split: 'Cond. Split', derived_column: 'Derive Column',
    validate: 'Validate', set_var: 'Set Variable', get_var: 'Get Variable',
    fork: 'Fork', join: 'Join',
    delay: 'Delay', webhook: 'Webhook', notify: 'Notify',
    try_catch: 'Try/Catch', retry_wrapper: 'Retry',
    approve: 'Approval Gate', merge: 'Merge', timer: 'Timer',
    jsonpath: 'JSONPath', template: 'Template',
    map_transform: 'Map Transform', reduce_transform: 'Reduce Transform',
    db_query: 'DB Query', file_op: 'File Op', cache_op: 'Cache Op',
    subflow: 'Sub-Workflow', emit_event: 'Emit Event', wait_event: 'Wait Event',
    counter: 'Counter', checkpoint: 'Checkpoint', audit_log: 'Audit Log',
    llm_call: 'LLM Call', prompt_template: 'Prompt Template', classifier: 'Classifier',
    group: 'Group', sticky: 'Sticky Note', breakpoint: 'Breakpoint',
  }

  const makeNodes = (def?: WorkflowDefinition): Node[] =>
    (def?.nodes ?? []).map((n, i) => {
      const nt = n.node_type ?? 'job'
      if (CF_NODE_TYPE_MAP[nt]) {
        return { id: n.id, position: n.position, type: CF_NODE_TYPE_MAP[nt],
          data: { label: n.label ?? CF_NODE_DEFAULT_LABEL[nt] ?? nt, node_type: nt, config: n.config ?? {} } }
      }
      if (nt === 'workflow') return { id: n.id, position: n.position, type: 'workflowNode', data: { label: n.workflow_name ?? 'Workflow', workflow_id: n.workflow_id, node_type: 'workflow', index: i } }
      return { id: n.id, position: n.position, type: 'jobNode', data: { label: n.job_name ?? 'Job', job_id: n.job_id, job_type: jobs.find(j => j.id === n.job_id)?.job_type, index: i } }
    })

  const makeEdges = (def?: WorkflowDefinition): Edge[] =>
    (def?.edges ?? []).map(e => {
      const condition: EdgeCondition = (e.condition as EdgeCondition) ?? 'on_success'
      const cfg = EDGE_CONDITION_CFG[condition] ?? EDGE_CONDITION_CFG.on_success
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.source_handle ?? undefined,
        animated: condition === 'on_success',
        type: 'conditional',
        style: getEdgeStyle(condition),
        markerEnd: { type: MarkerType.ArrowClosed, color: cfg.color },
        data: { condition },
      }
    })

  const [nodes, setNodes, onNodesChange] = useNodesState(makeNodes(initial))
  const [edges, setEdges, onEdgesChange] = useEdgesState(makeEdges(initial))

  const applyNodeConfig = useCallback((nodeId: string, label: string, config: Record<string, any>) => {
    setNodes(ns => ns.map(n => n.id !== nodeId ? n : { ...n, data: { ...n.data, label, config } }))
  }, [setNodes])

  // keep refs up to date
  setNodesRef.current = setNodes
  setEdgesRef.current = setEdges
  edgesRef.current    = edges
  nodesRef.current    = nodes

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
      ...connection,
      animated: true,
      type: 'conditional',
      style: getEdgeStyle('on_success'),
      markerEnd: { type: MarkerType.ArrowClosed, color: EDGE_CONDITION_CFG.on_success.color },
      data: { condition: 'on_success' },
    }, eds))
    showToast('Dependency added.', 'success')
  }, [setEdges])

  // Cycle through edge conditions on edge click
  const CONDITIONS: EdgeCondition[] = ['on_success', 'on_failure', 'on_completion', 'on_skipped']
  const onEdgeClick = useCallback((_: React.MouseEvent, edge: Edge) => {
    setEdges(eds => eds.map(e => {
      if (e.id !== edge.id) return e
      const current: EdgeCondition = (e.data?.condition as EdgeCondition) ?? 'on_success'
      const next = CONDITIONS[(CONDITIONS.indexOf(current) + 1) % CONDITIONS.length]
      const cfg = EDGE_CONDITION_CFG[next]
      return { ...e, data: { condition: next }, style: getEdgeStyle(next), animated: next === 'on_success', markerEnd: { type: MarkerType.ArrowClosed, color: cfg.color } }
    }))
    showToast(`Edge condition changed. Click edge to cycle.`, 'success')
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

  const addControlNode = useCallback((type: string) => {
    setNodes(ns => [...ns, {
      id: `cf-${type}-${Date.now()}`,
      type: CF_NODE_TYPE_MAP[type] ?? 'ifNode',
      position: nextPos(ns.length),
      data: { label: CF_NODE_DEFAULT_LABEL[type] ?? type, node_type: type, config: {} },
    }])
  }, [setNodes]) // eslint-disable-line react-hooks/exhaustive-deps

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

  // ---- node alignment ----
  const alignNodes = useCallback((direction: string) => {
    setNodes(ns => {
      const selected = ns.filter(n => n.selected)
      if (selected.length < 2) return ns
      const positions = selected.map(n => n.position)
      const minX = Math.min(...positions.map(p => p.x))
      const maxX = Math.max(...positions.map(p => p.x))
      const minY = Math.min(...positions.map(p => p.y))
      const maxY = Math.max(...positions.map(p => p.y))
      const midX = (minX + maxX) / 2
      const midY = (minY + maxY) / 2
      const selectedIds = new Set(selected.map(n => n.id))
      return ns.map(n => {
        if (!selectedIds.has(n.id)) return n
        const pos = { ...n.position }
        if (direction === 'left')   pos.x = minX
        if (direction === 'center') pos.x = midX
        if (direction === 'right')  pos.x = maxX
        if (direction === 'top')    pos.y = minY
        if (direction === 'middle') pos.y = midY
        if (direction === 'bottom') pos.y = maxY
        return { ...n, position: pos }
      })
    })
  }, [setNodes])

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
        nodes: nodes.map(n => {
          const nt = (n.data.node_type ?? (n.type === 'workflowNode' ? 'workflow' : 'job')) as WorkflowNodeType
          if (CF_NODE_TYPE_MAP[nt as string]) {
            return { id: n.id, node_type: nt, label: n.data.label, config: n.data.config ?? {}, position: n.position }
          }
          if (nt === 'workflow') {
            return { id: n.id, workflow_id: n.data.workflow_id, workflow_name: n.data.label, node_type: 'workflow', position: n.position }
          }
          return { id: n.id, job_id: n.data.job_id, job_name: n.data.label, position: n.position }
        }),
        edges: edges.map(e => ({
          id: e.id ?? `e-${e.source}-${e.target}`,
          source: e.source,
          target: e.target,
          source_handle: e.sourceHandle ?? null,
          condition: (e.data?.condition as EdgeCondition) ?? 'on_success',
        })),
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

          {lastNodeResults && (
            <button onClick={() => setShowMonitor(v => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors
                ${showMonitor ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              📊 Last Run
            </button>
          )}
        </div>
      )}

      {/* Body */}
      <div className="flex flex-1 overflow-hidden" style={{ height: canvasHeight }}>
        {/* Config panel */}
        {configPanel && (
          <NodeConfigPanel
            nodeId={configPanel.nodeId}
            nodeType={configPanel.nodeType}
            label={configPanel.label}
            config={configPanel.config}
            onSave={applyNodeConfig}
            onClose={() => setConfigPanel(null)}
          />
        )}

        {/* Execution monitor panel */}
        {showMonitor && (
          <ExecutionMonitor
            executionId={lastExecutionId}
            nodeResults={lastNodeResults}
            onClose={() => setShowMonitor(false)}
          />
        )}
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
            onEdgeClick={readOnly ? undefined : onEdgeClick}
            isValidConnection={readOnly ? undefined : isValidConnection}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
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

            {!readOnly && nodes.filter(n => n.selected).length >= 2 && (
              <Panel position="top-right">
                <div className="bg-white border border-gray-200 rounded-lg shadow-md p-1.5 flex items-center gap-1 mr-2 mt-2">
                  <span className="text-[9px] font-bold text-gray-400 uppercase pr-1">Align</span>
                  {[
                    { dir: 'left',   title: 'Align Left',   label: '⇐' },
                    { dir: 'center', title: 'Align H Center', label: '↔' },
                    { dir: 'right',  title: 'Align Right',  label: '⇒' },
                    { dir: 'top',    title: 'Align Top',    label: '⇑' },
                    { dir: 'middle', title: 'Align V Middle', label: '↕' },
                    { dir: 'bottom', title: 'Align Bottom', label: '⇓' },
                  ].map(({ dir, title, label }) => (
                    <button key={dir} onClick={() => alignNodes(dir)} title={title}
                      className="w-6 h-6 text-xs rounded hover:bg-indigo-50 hover:text-indigo-600 text-gray-500 font-mono transition-colors">
                      {label}
                    </button>
                  ))}
                </div>
              </Panel>
            )}
          </ReactFlow>
        </div>

        {!readOnly && (
          <Palette jobs={jobs} workflows={workflows}
            onAddJob={j => addJobNode(j)} onAddWorkflow={w => addWorkflowNode(w)} onAddMultiple={addMultiple}
            onAddControlNode={addControlNode}
          />
        )}
      </div>
    </div>
  )
}
