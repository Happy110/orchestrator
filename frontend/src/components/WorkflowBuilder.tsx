/**
 * WorkflowBuilder — full DAG editor canvas.
 * Option A: Focused & Calm — indigo accent, standard Tailwind grays.
 */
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
  Layers, Radio, Inbox, Hash, ClipboardList, Bot, MessageSquare, Tag,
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

function ConditionalEdge({
  id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
  data, markerEnd, style,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition })
  const condition: EdgeCondition = data?.condition ?? 'on_success'
  const cfg = EDGE_CONDITION_CFG[condition]
  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
      <EdgeLabelRenderer>
        <div
          style={{ position: 'absolute', transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`, pointerEvents: 'all' }}
          className="nodrag nopan"
        >
          <span
            title="Click edge to change condition"
            className="text-[9px] font-bold px-1.5 py-0.5 rounded-full border cursor-pointer select-none hover:opacity-80 transition-opacity"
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
// Job type config — Option A colors
// ---------------------------------------------------------------------------
const JOB_TYPE_CFG: Record<string, { label: string; icon: React.ElementType; strip: string; badge: string }> = {
  command:    { label: 'CMD',    icon: Terminal,  strip: 'bg-indigo-600',  badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300' },
  shell:      { label: 'Shell',  icon: Code2,     strip: 'bg-purple-500', badge: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' },
  python:     { label: 'Python', icon: FileCode,  strip: 'bg-blue-500',   badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
  powershell: { label: 'PS',     icon: Cpu,       strip: 'bg-green-500',  badge: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' },
  batch:      { label: 'Batch',  icon: Zap,       strip: 'bg-orange-500', badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' },
}

const HANDLE_T   = { background: '#9CA3AF', width: 12, height: 12, border: '2px solid white', left: -6,  boxShadow: '0 0 0 2px #9CA3AF' }
const HANDLE_S   = { background: '#4F46E5', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #4F46E5' }
const HANDLE_S_OK  = { ...HANDLE_S, background: '#22c55e', boxShadow: '0 0 0 2px #22c55e' }
const HANDLE_S_ERR = { ...HANDLE_S, background: '#ef4444', boxShadow: '0 0 0 2px #ef4444' }

// ---------------------------------------------------------------------------
// Shared dual-output handles (success + failure)
// ---------------------------------------------------------------------------
function DualHandles() {
  return (
    <>
      <Handle id="success" type="source" position={Position.Right}
        style={{ ...HANDLE_S_OK, top: '35%', transition: 'transform 0.15s, box-shadow 0.15s' }}
        className="hover:scale-150 hover:shadow-[0_0_0_4px_rgba(34,197,94,0.3)]"
        title="Drag to connect — Success path"
      />
      <Handle id="failure" type="source" position={Position.Right}
        style={{ ...HANDLE_S_ERR, top: '65%', transition: 'transform 0.15s, box-shadow 0.15s' }}
        className="hover:scale-150 hover:shadow-[0_0_0_4px_rgba(239,68,68,0.3)]"
        title="Drag to connect — Failure path"
      />
    </>
  )
}

// ---------------------------------------------------------------------------
// Custom node — Job
// ---------------------------------------------------------------------------
interface JobNodeData {
  label: string
  job_type?: string
  job_id?: number
  command?: string
  onRemove?: (id: string) => void
  onEditJob?: (jobId: number) => void
}

const JOB_ICON_BG: Record<string, string> = {
  command:    'bg-indigo-600',
  shell:      'bg-purple-500',
  python:     'bg-blue-500',
  powershell: 'bg-green-600',
  batch:      'bg-orange-500',
}

function JobNode({ data, selected }: NodeProps<JobNodeData>) {
  const nodeId = useNodeId()
  const cfg = JOB_TYPE_CFG[data.job_type ?? ''] ?? { label: 'Job', icon: Zap, strip: 'bg-gray-400', badge: 'bg-gray-100 text-gray-600' }
  const Icon = cfg.icon
  const iconBg = JOB_ICON_BG[data.job_type ?? ''] ?? 'bg-gray-400'

  return (
    <div className={`group relative rounded-2xl border transition-all duration-150 w-[240px] bg-white dark:bg-gray-900 shadow-sm
      ${selected
        ? 'border-indigo-500 ring-2 ring-indigo-500/20 shadow-md'
        : 'border-gray-200 dark:border-gray-700 hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-600'
      }`}
      style={{ minHeight: 90 }}>
      {/* Top accent bar */}
      <div className={`h-1 rounded-t-2xl ${iconBg}`} />

      <Handle type="target" position={Position.Left} style={{ ...HANDLE_T, top: '50%' }} />

      <div className="px-4 py-3 pr-12">
        {/* Icon + type badge row */}
        <div className="flex items-center gap-2 mb-2">
          <div className={`w-7 h-7 rounded-lg ${iconBg} flex items-center justify-center flex-shrink-0 shadow-sm`}>
            <Icon className="w-3.5 h-3.5 text-white" />
          </div>
          <span className={`text-[10px] font-semibold uppercase tracking-wide ${cfg.badge.includes('indigo') ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400'}`}>
            {cfg.label}
          </span>
        </div>
        {/* Name */}
        <p className="text-[13px] font-semibold text-gray-900 dark:text-gray-100 leading-snug truncate">{data.label}</p>
        {/* Command preview */}
        {data.command && (
          <p className="text-[10px] text-gray-400 dark:text-gray-500 truncate mt-1 font-mono bg-gray-50 dark:bg-gray-800 rounded px-1.5 py-0.5">{data.command}</p>
        )}
      </div>

      {/* Hover action bar */}
      <div className="node-actions absolute bottom-0 left-0 right-0 flex rounded-b-2xl border-t border-gray-100 dark:border-gray-700 overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity">
        {data.job_id && (
          <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); data.onEditJob?.(data.job_id!) }}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] font-medium text-gray-500 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950 dark:hover:text-indigo-400 bg-white dark:bg-gray-900 transition-colors">
            <ExternalLink className="w-3 h-3" /> Edit
          </button>
        )}
        <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); nodeId && data.onRemove?.(nodeId) }}
          className={`flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] font-medium text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950 dark:hover:text-red-400 bg-white dark:bg-gray-900 transition-colors ${data.job_id ? 'border-l border-gray-100 dark:border-gray-700' : ''}`}>
          <Trash2 className="w-3 h-3" /> Remove
        </button>
      </div>

      <DualHandles />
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
    <div className={`group relative rounded-2xl border transition-all duration-150 w-[240px] bg-white dark:bg-gray-900 shadow-sm
      ${selected
        ? 'border-purple-500 ring-2 ring-purple-500/20 shadow-md'
        : 'border-gray-200 dark:border-gray-700 hover:shadow-md hover:border-purple-300 dark:hover:border-purple-600'
      }`}
      style={{ minHeight: 90 }}>
      {/* Top accent bar */}
      <div className="h-1 rounded-t-2xl bg-purple-500" />

      <Handle type="target" position={Position.Left} style={{ ...HANDLE_T, top: '50%' }} />

      <div className="px-4 py-3 pr-12">
        {/* Icon + type badge row */}
        <div className="flex items-center gap-2 mb-2">
          <div className="w-7 h-7 rounded-lg bg-purple-500 flex items-center justify-center flex-shrink-0 shadow-sm">
            <GitBranch className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-purple-600 dark:text-purple-400">Workflow</span>
        </div>
        {/* Name */}
        <p className="text-[13px] font-semibold text-gray-900 dark:text-gray-100 leading-snug truncate">{data.label}</p>
      </div>

      {/* Hover action bar */}
      <div className="node-actions absolute bottom-0 left-0 right-0 flex rounded-b-2xl border-t border-gray-100 dark:border-gray-700 overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity">
        {data.workflow_id && (
          <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); data.onEditWorkflow?.(data.workflow_id!) }}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] font-medium text-gray-500 hover:bg-purple-50 hover:text-purple-600 dark:hover:bg-purple-950 dark:hover:text-purple-400 bg-white dark:bg-gray-900 transition-colors">
            <ExternalLink className="w-3 h-3" /> Edit
          </button>
        )}
        <button onMouseDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); nodeId && data.onRemove?.(nodeId) }}
          className={`flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] font-medium text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950 dark:hover:text-red-400 bg-white dark:bg-gray-900 transition-colors ${data.workflow_id ? 'border-l border-gray-100 dark:border-gray-700' : ''}`}>
          <Trash2 className="w-3 h-3" /> Remove
        </button>
      </div>

      <DualHandles />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Validation toast
// ---------------------------------------------------------------------------
function ValidationToast({ message, type }: { message: string; type: 'error' | 'success' }) {
  return (
    <div className={`flex items-center gap-2 px-4 py-2.5 rounded-[20px] shadow-lg text-sm font-medium border
      ${type === 'error'
        ? 'bg-white dark:bg-gray-900 text-red-700 dark:text-red-400 border-red-300 dark:border-red-800'
        : 'bg-white dark:bg-gray-900 text-green-700 dark:text-green-400 border-green-300 dark:border-green-800'
      }`}>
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

const DRAG_JOB = 'application/reactflow-job'
const DRAG_WF  = 'application/reactflow-workflow'
const DRAG_CF  = 'application/reactflow-cf'

type StepsGroup = 'Logic' | 'Data' | 'Variables' | 'AI' | 'Canvas'

const CONTROL_FLOW_ITEMS: { type: string; label: string; desc: string; icon: React.ElementType; color: string; group: StepsGroup }[] = [
  { type: 'if',                label: 'If Condition',      desc: 'TRUE / FALSE branch',    icon: GitBranch,            color: 'bg-amber-100 text-amber-700',    group: 'Logic'     },
  { type: 'switch',            label: 'Switch',            desc: 'Multi-case routing',     icon: Shuffle,              color: 'bg-purple-100 text-purple-700',  group: 'Logic'     },
  { type: 'fail',              label: 'Fail',              desc: 'Terminate workflow',     icon: AlertTriangle,        color: 'bg-red-100 text-red-700',        group: 'Logic'     },
  { type: 'foreach',           label: 'ForEach',           desc: 'Iterate over a list',    icon: Repeat,               color: 'bg-green-100 text-green-700',    group: 'Logic'     },
  { type: 'until',             label: 'Until Loop',        desc: 'Loop / Exit branches',   icon: Repeat,               color: 'bg-cyan-100 text-cyan-700',      group: 'Logic'     },
  { type: 'fork',              label: 'Fork',              desc: 'Start parallel branches', icon: GitBranch,            color: 'bg-blue-100 text-blue-700',      group: 'Logic'     },
  { type: 'join',              label: 'Join',              desc: 'Merge parallel branches', icon: GitMerge,             color: 'bg-blue-100 text-blue-700',      group: 'Logic'     },
  { type: 'try_catch',         label: 'Try/Catch',         desc: 'Catch node failures',    icon: ShieldAlert,          color: 'bg-orange-100 text-orange-700',  group: 'Logic'     },
  { type: 'retry_wrapper',     label: 'Retry',             desc: 'Retry on failure',       icon: RotateCcw,            color: 'bg-amber-100 text-amber-700',    group: 'Logic'     },
  { type: 'approve',           label: 'Approval Gate',     desc: 'Human-in-the-loop',      icon: UserCheck,            color: 'bg-yellow-100 text-yellow-700',  group: 'Logic'     },
  { type: 'merge',             label: 'Merge',             desc: 'Collect multiple vars',  icon: GitMerge,             color: 'bg-slate-100 text-slate-700',    group: 'Logic'     },
  { type: 'timer',             label: 'Timer',             desc: 'Wait until datetime',    icon: Clock,                color: 'bg-indigo-100 text-indigo-700',  group: 'Logic'     },
  { type: 'delay',             label: 'Delay',             desc: 'Wait N seconds',         icon: Clock,                color: 'bg-gray-100 text-gray-700',      group: 'Logic'     },
  { type: 'webhook',           label: 'Webhook',           desc: 'HTTP call',              icon: Globe,                color: 'bg-slate-100 text-slate-700',    group: 'Logic'     },
  { type: 'notify',            label: 'Notify',            desc: 'Send notification',      icon: Bell,                 color: 'bg-yellow-100 text-yellow-700',  group: 'Logic'     },
  { type: 'subflow',           label: 'Sub-Workflow',      desc: 'Invoke another workflow', icon: Layers,              color: 'bg-blue-100 text-blue-800',      group: 'Logic'     },
  { type: 'emit_event',        label: 'Emit Event',        desc: 'Publish to event bus',   icon: Radio,               color: 'bg-fuchsia-100 text-fuchsia-700', group: 'Logic'    },
  { type: 'wait_event',        label: 'Wait Event',        desc: 'Wait for event',         icon: Inbox,               color: 'bg-fuchsia-100 text-fuchsia-700', group: 'Logic'    },
  { type: 'breakpoint',        label: 'Breakpoint',        desc: 'Debug pause point',      icon: AlertTriangle,       color: 'bg-red-100 text-red-700',         group: 'Logic'    },
  { type: 'filter',            label: 'Filter',            desc: 'Filter list by expr',    icon: Filter,               color: 'bg-teal-100 text-teal-700',      group: 'Data'      },
  { type: 'conditional_split', label: 'Cond. Split',       desc: 'Split on condition',     icon: SplitSquareHorizontal, color: 'bg-orange-100 text-orange-700', group: 'Data'      },
  { type: 'derived_column',    label: 'Derive Column',     desc: 'Compute & store value',  icon: Columns,              color: 'bg-sky-100 text-sky-700',        group: 'Data'      },
  { type: 'validate',          label: 'Validate',          desc: 'Check rules',            icon: CheckSquare,          color: 'bg-indigo-100 text-indigo-700',  group: 'Data'      },
  { type: 'jsonpath',          label: 'JSONPath',          desc: 'Extract from JSON',      icon: Search,               color: 'bg-cyan-100 text-cyan-700',      group: 'Data'      },
  { type: 'template',          label: 'Template',          desc: 'Render string template', icon: FileText,             color: 'bg-lime-100 text-lime-700',      group: 'Data'      },
  { type: 'map_transform',     label: 'Map Transform',     desc: 'Map list items',         icon: Shuffle,              color: 'bg-emerald-100 text-emerald-700', group: 'Data'     },
  { type: 'reduce_transform',  label: 'Reduce Transform',  desc: 'Reduce list to value',   icon: Archive,              color: 'bg-teal-100 text-teal-700',      group: 'Data'      },
  { type: 'db_query',          label: 'DB Query',          desc: 'Run database query',     icon: Database,             color: 'bg-blue-100 text-blue-800',      group: 'Data'      },
  { type: 'file_op',           label: 'File Op',           desc: 'Read / write files',     icon: FolderOpen,           color: 'bg-stone-100 text-stone-700',    group: 'Data'      },
  { type: 'cache_op',          label: 'Cache Op',          desc: 'Get / set cache',        icon: HardDrive,            color: 'bg-purple-100 text-purple-700',  group: 'Data'      },
  { type: 'set_var',           label: 'Set Variable',      desc: 'Assign a variable',      icon: Variable,             color: 'bg-violet-100 text-violet-700',  group: 'Variables' },
  { type: 'get_var',           label: 'Get Variable',      desc: 'Read a variable',        icon: Database,             color: 'bg-pink-100 text-pink-700',      group: 'Variables' },
  { type: 'counter',           label: 'Counter',           desc: 'Increment a counter',    icon: Hash,                 color: 'bg-rose-100 text-rose-700',      group: 'Variables' },
  { type: 'checkpoint',        label: 'Checkpoint',        desc: 'Snapshot variables',     icon: CheckCircle2,         color: 'bg-green-100 text-green-700',    group: 'Variables' },
  { type: 'audit_log',         label: 'Audit Log',         desc: 'Log with level',         icon: ClipboardList,        color: 'bg-slate-100 text-slate-700',    group: 'Variables' },
  { type: 'llm_call',          label: 'LLM Call',          desc: 'Call Anthropic Claude',  icon: Bot,                  color: 'bg-purple-100 text-purple-800',  group: 'AI'        },
  { type: 'prompt_template',   label: 'Prompt Template',   desc: 'Build prompt string',    icon: MessageSquare,        color: 'bg-violet-100 text-violet-700',  group: 'AI'        },
  { type: 'classifier',        label: 'Classifier',        desc: 'Rule-based classifier',  icon: Tag,                  color: 'bg-purple-100 text-purple-700',  group: 'AI'        },
  { type: 'group',             label: 'Group',             desc: 'Visual grouping box',    icon: Layers,               color: 'bg-blue-100 text-blue-600',      group: 'Canvas'    },
  { type: 'sticky',            label: 'Sticky Note',       desc: 'Annotation / comment',   icon: FileText,             color: 'bg-yellow-100 text-yellow-700',  group: 'Canvas'    },
]

// ---------------------------------------------------------------------------
// Steps panel — left side, searchable groups
// ---------------------------------------------------------------------------
function StepsPanel({ jobs, workflows, onAddJob, onAddWorkflow, onAddControlNode }: {
  jobs: Job[]
  workflows: Workflow[]
  onAddJob: (job: Job) => void
  onAddWorkflow: (wf: Workflow) => void
  onAddControlNode: (type: string) => void
}) {
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [recentTypes, setRecentTypes] = useState<string[]>([])

  const q = search.toLowerCase()

  const toggleGroup = (g: string) =>
    setCollapsed(s => { const n = new Set(s); n.has(g) ? n.delete(g) : n.add(g); return n })

  const addCfNode = (type: string) => {
    onAddControlNode(type)
    setRecentTypes(prev => [type, ...prev.filter(t => t !== type)].slice(0, 5))
  }

  const filteredJobs = jobs.filter(j => !q || j.name.toLowerCase().includes(q) || j.job_type.includes(q))
  const filteredWfs  = workflows.filter(w => !q || w.name.toLowerCase().includes(q))

  const groups: { key: string; label: string; items: typeof CONTROL_FLOW_ITEMS }[] = [
    { key: 'Logic',     label: 'Logic',     items: CONTROL_FLOW_ITEMS.filter(i => i.group === 'Logic'     && (!q || i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q))) },
    { key: 'Data',      label: 'Data',      items: CONTROL_FLOW_ITEMS.filter(i => i.group === 'Data'      && (!q || i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q))) },
    { key: 'Variables', label: 'Variables', items: CONTROL_FLOW_ITEMS.filter(i => i.group === 'Variables' && (!q || i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q))) },
    { key: 'AI',        label: 'AI',        items: CONTROL_FLOW_ITEMS.filter(i => i.group === 'AI'        && (!q || i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q))) },
    { key: 'Canvas',    label: 'Canvas',    items: CONTROL_FLOW_ITEMS.filter(i => i.group === 'Canvas'    && (!q || i.label.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q))) },
  ]

  const recentItems = recentTypes
    .map(t => CONTROL_FLOW_ITEMS.find(i => i.type === t))
    .filter(Boolean) as typeof CONTROL_FLOW_ITEMS

  const SectionItem = ({ item }: { item: typeof CONTROL_FLOW_ITEMS[0] }) => {
    const Icon = item.icon
    return (
      <button type="button" onClick={() => addCfNode(item.type)}
        draggable
        onDragStart={e => { e.dataTransfer.setData(DRAG_CF, item.type); e.dataTransfer.effectAllowed = 'copy' }}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left group/item">
        <div className={`w-6 h-6 rounded-md flex-shrink-0 flex items-center justify-center ${item.color}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">{item.label}</p>
          <p className="text-[10px] text-gray-400 truncate">{item.desc}</p>
        </div>
        <span className="text-[9px] text-gray-400 opacity-0 group-hover/item:opacity-100 font-medium transition-opacity pr-1">+</span>
      </button>
    )
  }

  return (
    <div className="flex-shrink-0 w-64 flex flex-col border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden">
      {/* Search */}
      <div className="px-3 py-2.5 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search steps…"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {/* Recent */}
        {!q && recentItems.length > 0 && (
          <div className="px-2 py-1">
            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest px-2 pb-1">Recent</p>
            {recentItems.map(item => <SectionItem key={item.type} item={item} />)}
          </div>
        )}

        {/* Jobs */}
        {(!q || filteredJobs.length > 0) && (
          <div className="px-2 py-1">
            <button onClick={() => toggleGroup('Jobs')}
              className="w-full flex items-center justify-between px-2 py-1 text-[9px] font-bold text-gray-400 uppercase tracking-widest hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
              <span>Jobs {filteredJobs.length > 0 && <span className="normal-case font-normal ml-1">({filteredJobs.length})</span>}</span>
              <ChevronLeft className={`w-3 h-3 transition-transform ${collapsed.has('Jobs') ? 'rotate-90' : '-rotate-90'}`} />
            </button>
            {!collapsed.has('Jobs') && (
              filteredJobs.length === 0
                ? <p className="text-[10px] text-gray-400 px-2 py-1">No jobs found</p>
                : filteredJobs.map(job => {
                    const cfg = JOB_TYPE_CFG[job.job_type ?? ''] ?? { label: 'Job', icon: Zap, strip: 'bg-gray-400', badge: 'bg-gray-100 text-gray-600' }
                    const Icon = cfg.icon
                    return (
                      <button key={job.id} type="button"
                        onClick={() => onAddJob(job)}
                        draggable
                        onDragStart={e => { e.dataTransfer.setData(DRAG_JOB, String(job.id)); e.dataTransfer.effectAllowed = 'copy' }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left group/item">
                        <div className={`w-6 h-6 rounded-md flex-shrink-0 flex items-center justify-center ${cfg.badge}`}>
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">{job.name}</p>
                          <p className="text-[10px] text-gray-400">{cfg.label}</p>
                        </div>
                        <span className="text-[9px] text-gray-400 opacity-0 group-hover/item:opacity-100 font-medium transition-opacity pr-1">+</span>
                      </button>
                    )
                  })
            )}
          </div>
        )}

        {/* Flows */}
        {(!q || filteredWfs.length > 0) && (
          <div className="px-2 py-1">
            <button onClick={() => toggleGroup('Flows')}
              className="w-full flex items-center justify-between px-2 py-1 text-[9px] font-bold text-gray-400 uppercase tracking-widest hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
              <span>Flows {filteredWfs.length > 0 && <span className="normal-case font-normal ml-1">({filteredWfs.length})</span>}</span>
              <ChevronLeft className={`w-3 h-3 transition-transform ${collapsed.has('Flows') ? 'rotate-90' : '-rotate-90'}`} />
            </button>
            {!collapsed.has('Flows') && (
              filteredWfs.length === 0
                ? <p className="text-[10px] text-gray-400 px-2 py-1">No flows found</p>
                : filteredWfs.map(wf => (
                    <button key={wf.id} type="button"
                      onClick={() => onAddWorkflow(wf)}
                      draggable
                      onDragStart={e => { e.dataTransfer.setData(DRAG_WF, String(wf.id)); e.dataTransfer.effectAllowed = 'copy' }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-left group/item">
                      <div className="w-6 h-6 rounded-md flex-shrink-0 flex items-center justify-center bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300">
                        <GitBranch className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">{wf.name}</p>
                        <p className="text-[10px] text-gray-400">{wf.definition?.nodes?.length ?? 0} steps</p>
                      </div>
                      <span className="text-[9px] text-gray-400 opacity-0 group-hover/item:opacity-100 font-medium transition-opacity pr-1">+</span>
                    </button>
                  ))
            )}
          </div>
        )}

        {/* Control-flow groups */}
        {groups.map(g => ((!q || g.items.length > 0) && (
          <div key={g.key} className="px-2 py-1">
            <button onClick={() => toggleGroup(g.key)}
              className="w-full flex items-center justify-between px-2 py-1 text-[9px] font-bold text-gray-400 uppercase tracking-widest hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
              <span>{g.label} {g.items.length > 0 && <span className="normal-case font-normal ml-1">({g.items.length})</span>}</span>
              <ChevronLeft className={`w-3 h-3 transition-transform ${collapsed.has(g.key) ? 'rotate-90' : '-rotate-90'}`} />
            </button>
            {!collapsed.has(g.key) && g.items.map(item => <SectionItem key={item.type} item={item} />)}
          </div>
        )))}
      </div>

      <div className="px-3 py-2 border-t border-gray-200 dark:border-gray-700 text-[9px] text-gray-400 text-center flex-shrink-0">
        Click to add · Drag to place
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

  const [configPanel, setConfigPanel] = useState<{
    nodeId: string; nodeType: string; label: string; config: Record<string, any>
  } | null>(null)

  const [showMonitor, setShowMonitor] = useState(false)

  const showToast = (message: string, type: 'error' | 'success') => {
    setToast({ message, type })
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 3000)
  }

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
    const condition: EdgeCondition = connection.sourceHandle === 'failure' ? 'on_failure' : 'on_success'
    const cfg = EDGE_CONDITION_CFG[condition]
    setEdges(eds => addEdge({
      ...connection,
      animated: condition === 'on_success',
      type: 'conditional',
      style: getEdgeStyle(condition),
      markerEnd: { type: MarkerType.ArrowClosed, color: cfg.color },
      data: { condition },
    }, eds))
    showToast(`Connection set to: ${cfg.label}.`, 'success')
  }, [setEdges])

  const CONDITIONS: EdgeCondition[] = ['on_success', 'on_failure', 'on_completion', 'on_skipped']
  const onEdgeClick = useCallback((_: React.MouseEvent, edge: Edge) => {
    setEdges(eds => eds.map(e => {
      if (e.id !== edge.id) return e
      const current: EdgeCondition = (e.data?.condition as EdgeCondition) ?? 'on_success'
      const next = CONDITIONS[(CONDITIONS.indexOf(current) + 1) % CONDITIONS.length]
      const cfg = EDGE_CONDITION_CFG[next]
      return { ...e, data: { condition: next }, style: getEdgeStyle(next), animated: next === 'on_success', markerEnd: { type: MarkerType.ArrowClosed, color: cfg.color } }
    }))
    showToast(`Connection set to: ${EDGE_CONDITION_CFG[next].label}. Click again to cycle.`, 'success')
  }, [setEdges])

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

  const addControlNode = useCallback((type: string, position?: { x: number; y: number }) => {
    setNodes(ns => [...ns, {
      id: `cf-${type}-${Date.now()}`,
      type: CF_NODE_TYPE_MAP[type] ?? 'ifNode',
      position: position ?? nextPos(ns.length),
      data: { label: CF_NODE_DEFAULT_LABEL[type] ?? type, node_type: type, config: {} },
    }])
  }, [setNodes]) // eslint-disable-line react-hooks/exhaustive-deps

  const [layoutTick, setLayoutTick] = useState(0)
  const triggerLayout = () => {
    setNodes(ns => autoLayout(ns, edgesRef.current))
    setLayoutTick(t => t + 1)
  }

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

  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (!rfInstance.current) return
    const pos = rfInstance.current.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const jobId = Number(e.dataTransfer.getData(DRAG_JOB))
    if (jobId) { const job = jobs.find(j => j.id === jobId); if (job) addJobNode(job, pos); return }
    const wfId = Number(e.dataTransfer.getData(DRAG_WF))
    if (wfId) { const wf = workflows.find(w => w.id === wfId); if (wf) addWorkflowNode(wf, pos); return }
    const cfType = e.dataTransfer.getData(DRAG_CF)
    if (cfType) { addControlNode(cfType, pos) }
  }, [jobs, workflows, addJobNode, addWorkflowNode])

  const onDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy'
  }, [])

  const canvasHeight = fullScreen ? 'calc(100vh - 120px)' : 500

  const [bottomTab, setBottomTab] = useState<'timeline' | 'problems' | 'logs'>('timeline')
  const [bottomOpen, setBottomOpen] = useState(false)

  return (
    <div className="flex flex-col h-full bg-gray-50 dark:bg-gray-950">
      <style>{`
        .react-flow__node:focus { outline: none !important; }
        .react-flow__nodesselection { display: none !important; }
        .node-actions { pointer-events: auto; }
        .react-flow__controls { border-radius: 10px !important; border: 1px solid #E5E7EB !important; box-shadow: 0 2px 8px rgba(0,0,0,0.06) !important; }
        .react-flow__controls button { background: white !important; border-bottom-color: #E5E7EB !important; color: #6B7280 !important; }
        .react-flow__controls button:hover { background: #F9FAFB !important; }
        .dark .react-flow__controls { border-color: #374151 !important; }
        .dark .react-flow__controls button { background: #111827 !important; border-bottom-color: #374151 !important; color: #9CA3AF !important; }
        .dark .react-flow__controls button:hover { background: #1F2937 !important; }
        .react-flow__handle { cursor: grab !important; }
        .react-flow__handle:hover { transform: scale(1.5) !important; cursor: grab !important; }
        .react-flow__handle:active { cursor: grabbing !important; }
        .react-flow__handle-source { cursor: grab !important; }
        .react-flow__handle-target { cursor: grab !important; }
      `}</style>

      {/* Toolbar */}
      {!readOnly && (
        <div className="flex items-center gap-2 flex-wrap px-3 py-2 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
          <div className="flex items-center gap-3 mr-auto">
            <span className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />{nodes.length} node{nodes.length !== 1 ? 's' : ''}
            </span>
            <span className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
              <span className="w-2 h-2 rounded-full bg-green-500" />{edges.length} edge{edges.length !== 1 ? 's' : ''}
            </span>
          </div>

          <button onClick={triggerLayout} title="Auto-arrange and fit view"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
            <LayoutDashboard className="w-3.5 h-3.5" /> Arrange
          </button>

          <div className="w-px h-5 bg-gray-200 dark:bg-gray-700" />

          {lastNodeResults && (
            <button onClick={() => setShowMonitor(v => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors
                ${showMonitor
                  ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-500 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                  : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
              Last Run
            </button>
          )}

          {onRun && (
            <button onClick={onRun}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white text-xs font-semibold hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-colors">
              ▶ Run
            </button>
          )}

          {(() => {
            const disabled = saving || nodes.length === 0 || canSave === false
            const title = canSave === false ? 'Enter a workflow name' : nodes.length === 0 ? 'Add at least one node' : undefined
            return (
              <button onClick={handleSave} disabled={disabled} title={title}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity">
                {saving && <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />}
                Save
              </button>
            )
          })()}
        </div>
      )}

      {/* Body */}
      <div className="flex flex-1 overflow-hidden" style={{ height: canvasHeight }}>
        {/* Steps panel — LEFT */}
        {!readOnly && (
          <StepsPanel
            jobs={jobs}
            workflows={workflows}
            onAddJob={j => addJobNode(j)}
            onAddWorkflow={w => addWorkflowNode(w)}
            onAddControlNode={addControlNode}
          />
        )}

        {/* Canvas */}
        <div className="flex flex-col flex-1 overflow-hidden">
          <div
            ref={reactFlowWrapper}
            className="flex-1 relative bg-gray-50 dark:bg-gray-950"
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
              <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#E5E7EB" />
              <Controls showInteractive={!readOnly} onFitView={!readOnly ? triggerLayout : undefined} />
              <MiniMap
                maskColor="rgba(249,250,251,0.8)"
                style={{ borderRadius: 10, border: '1px solid #E5E7EB' }}
              />

              <FitViewOnLayout layoutTick={layoutTick} />

              {toast && (
                <Panel position="top-center">
                  <ValidationToast message={toast.message} type={toast.type} />
                </Panel>
              )}

              {nodes.length === 0 && !readOnly && (
                <Panel position="top-center">
                  <div className="mt-24 text-center pointer-events-none select-none">
                    <GitBranch className="w-10 h-10 text-gray-200 dark:text-gray-700 mx-auto mb-3" />
                    <p className="text-sm font-medium text-gray-400">Canvas is empty</p>
                    <p className="text-xs text-gray-400 mt-1 opacity-70">Click a step in the left panel or drag it here</p>
                  </div>
                </Panel>
              )}

              {!readOnly && nodes.filter(n => n.selected).length >= 2 && (
                <Panel position="top-right">
                  <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-md p-1.5 flex items-center gap-1 mr-2 mt-2">
                    <span className="text-[9px] font-bold text-gray-400 uppercase pr-1">Align</span>
                    {[
                      { dir: 'left',   title: 'Align Left',      label: '⇐' },
                      { dir: 'center', title: 'Align H Center',  label: '↔' },
                      { dir: 'right',  title: 'Align Right',     label: '⇒' },
                      { dir: 'top',    title: 'Align Top',       label: '⇑' },
                      { dir: 'middle', title: 'Align V Middle',  label: '↕' },
                      { dir: 'bottom', title: 'Align Bottom',    label: '⇓' },
                    ].map(({ dir, title, label }) => (
                      <button key={dir} onClick={() => alignNodes(dir)} title={title}
                        className="w-6 h-6 text-xs rounded hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-indigo-600 dark:hover:text-indigo-400 text-gray-400 font-mono transition-colors">
                        {label}
                      </button>
                    ))}
                  </div>
                </Panel>
              )}
            </ReactFlow>
          </div>

          {/* Bottom collapsible panel */}
          {!readOnly && (
            <div className={`flex-shrink-0 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 transition-all duration-200 ${bottomOpen ? 'h-48' : 'h-9'}`}>
              <div className="flex items-center px-3 h-9 gap-1">
                {(['timeline', 'problems', 'logs'] as const).map(tab => (
                  <button key={tab} onClick={() => { setBottomTab(tab); setBottomOpen(true) }}
                    className={`px-3 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors
                      ${bottomTab === tab && bottomOpen
                        ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                        : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'}`}>
                    {tab}
                  </button>
                ))}
                <button onClick={() => setBottomOpen(v => !v)}
                  className="ml-auto text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
                  <ChevronLeft className={`w-4 h-4 transition-transform ${bottomOpen ? '-rotate-90' : 'rotate-90'}`} />
                </button>
              </div>
              {bottomOpen && (
                <div className="px-3 pb-3 overflow-auto h-[calc(100%-2.25rem)] text-xs text-gray-400">
                  {bottomTab === 'timeline' && (
                    nodes.length === 0
                      ? <p className="pt-2">No nodes yet — add steps to see execution order.</p>
                      : <ol className="space-y-1 pt-1">
                          {nodes.map((n, i) => (
                            <li key={n.id} className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 flex items-center justify-center text-[9px] font-bold flex-shrink-0">{i + 1}</span>
                              <span className="text-gray-900 dark:text-gray-100 font-medium">{(n.data as WorkflowNodeData | JobNodeData).label || n.id}</span>
                              <span className="text-gray-400">{n.type}</span>
                            </li>
                          ))}
                        </ol>
                  )}
                  {bottomTab === 'problems' && (
                    <p className="pt-2">No problems detected.</p>
                  )}
                  {bottomTab === 'logs' && (
                    <p className="pt-2">Logs will appear here during execution.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Config panel — RIGHT */}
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

        {/* Execution monitor panel — RIGHT */}
        {showMonitor && (
          <ExecutionMonitor
            executionId={lastExecutionId}
            nodeResults={lastNodeResults}
            onClose={() => setShowMonitor(false)}
          />
        )}
      </div>
    </div>
  )
}
