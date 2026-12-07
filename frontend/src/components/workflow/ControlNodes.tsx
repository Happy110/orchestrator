/**
 * Custom React Flow node components for control-flow nodes:
 *   IfNode     — evaluates a boolean expression → true / false branches
 *   SwitchNode — matches expression against cases → per-case branches
 *   FailNode   — explicitly terminates execution with an error
 */
import { Handle, Position, useNodeId, type NodeProps } from 'reactflow'
import { GitBranch, AlertTriangle, Shuffle, Trash2, ExternalLink, Repeat, Filter, SplitSquareHorizontal, Columns, CheckSquare, Variable, Database, GitMerge, Clock, Globe, Bell, ShieldAlert, RotateCcw, UserCheck, Search, FileText, Archive, FolderOpen, HardDrive, Layers, Radio, Inbox, Hash, CheckCircle, ClipboardList, Bot, MessageSquare, Tag } from 'lucide-react'
import type { SwitchCase } from '../../types'

// ─── Shared styles ───────────────────────────────────────────────────────────

const HANDLE_TARGET = {
  background: '#6366f1', width: 12, height: 12,
  border: '2px solid white', left: -6,
  boxShadow: '0 0 0 2px #6366f1', cursor: 'crosshair' as const,
}

// ─── NodeActions bar ─────────────────────────────────────────────────────────

function NodeActions({ onConfigure, onRemove }: {
  onConfigure?: () => void
  onRemove: () => void
}) {
  return (
    <div className="node-actions absolute bottom-0 left-0 right-0 flex border-t border-gray-100 rounded-b-2xl overflow-hidden opacity-0 group-hover:opacity-100 transition-opacity duration-150">
      {onConfigure && (
        <button
          onMouseDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); onConfigure() }}
          className="flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] text-gray-500 hover:bg-blue-50 hover:text-blue-600 transition-colors bg-gray-50"
        >
          <ExternalLink className="w-2.5 h-2.5" /> Configure
        </button>
      )}
      <button
        onMouseDown={e => e.stopPropagation()}
        onClick={e => { e.stopPropagation(); onRemove() }}
        className={`flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] text-gray-500 hover:bg-rose-50 hover:text-rose-600 transition-colors bg-gray-50 ${onConfigure ? 'border-l border-gray-100' : ''}`}
      >
        <Trash2 className="w-2.5 h-2.5" /> Remove
      </button>
    </div>
  )
}

// ─── IF Node ─────────────────────────────────────────────────────────────────

export interface IfNodeData {
  label?: string
  config?: { condition?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function IfNode({ data, selected }: NodeProps<IfNodeData>) {
  const nodeId = useNodeId()
  const condition = data.config?.condition || ''

  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-amber-500 shadow-lg shadow-amber-100' : 'border-amber-400 hover:shadow-md'}`}>

      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />

      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-amber-100 text-amber-700">
          <GitBranch className="w-3 h-3" /> IF
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">
          {data.label || 'If Condition'}
        </p>
        {condition && (
          <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{condition}</p>
        )}
      </div>

      {/* TRUE output handle */}
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">TRUE</span>
        <Handle
          type="source"
          id="true"
          position={Position.Right}
          style={{ background: '#22c55e', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }}
        />
      </div>

      {/* FALSE output handle */}
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">FALSE</span>
        <Handle
          type="source"
          id="false"
          position={Position.Right}
          style={{ background: '#ef4444', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }}
        />
      </div>

      <NodeActions
        onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined}
        onRemove={() => nodeId && data.onRemove?.(nodeId)}
      />
    </div>
  )
}

// ─── SWITCH Node ─────────────────────────────────────────────────────────────

export interface SwitchNodeData {
  label?: string
  config?: { expression?: string; cases?: SwitchCase[] }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function SwitchNode({ data, selected }: NodeProps<SwitchNodeData>) {
  const nodeId = useNodeId()
  const expression = data.config?.expression || ''
  const cases: SwitchCase[] = data.config?.cases ?? []

  // Calculate handle positions (evenly spaced, leaving room for default)
  const totalHandles = cases.length + 1 // +1 for default
  const getHandleTop = (i: number) => `${((i + 1) / (totalHandles + 1)) * 100}%`

  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-purple-500 shadow-lg shadow-purple-100' : 'border-purple-400 hover:shadow-md'}`}>

      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />

      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-purple-100 text-purple-700">
          <Shuffle className="w-3 h-3" /> SWITCH
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">
          {data.label || 'Switch'}
        </p>
        {expression && (
          <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{expression}</p>
        )}
        <p className="text-[10px] text-gray-400 mt-1">
          {cases.length} case{cases.length !== 1 ? 's' : ''} + default
        </p>
      </div>

      {/* Case handles */}
      {cases.map((c, i) => (
        <div key={c.id} className="absolute right-0 flex flex-col items-end" style={{ top: getHandleTop(i) }}>
          <span className="text-[9px] text-purple-500 mr-4 truncate max-w-[80px] leading-none">{c.label || c.value}</span>
          <Handle
            type="source"
            id={c.id}
            position={Position.Right}
            style={{ background: '#a855f7', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #a855f7', cursor: 'crosshair', top: 0, transform: 'none' }}
          />
        </div>
      ))}

      {/* Default handle */}
      <div className="absolute right-0 flex flex-col items-end" style={{ top: getHandleTop(cases.length) }}>
        <span className="text-[9px] text-gray-400 mr-4 leading-none">default</span>
        <Handle
          type="source"
          id="default"
          position={Position.Right}
          style={{ background: '#94a3b8', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #94a3b8', cursor: 'crosshair', top: 0, transform: 'none' }}
        />
      </div>

      <NodeActions
        onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined}
        onRemove={() => nodeId && data.onRemove?.(nodeId)}
      />
    </div>
  )
}

// ─── FAIL Node ───────────────────────────────────────────────────────────────

export interface FailNodeData {
  label?: string
  config?: { error_message?: string; error_code?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function FailNode({ data, selected }: NodeProps<FailNodeData>) {
  const nodeId = useNodeId()
  const errorMsg = data.config?.error_message || ''

  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-red-600 shadow-lg shadow-red-100' : 'border-red-400 hover:shadow-md'}`}>

      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />

      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-red-100 text-red-700">
          <AlertTriangle className="w-3 h-3" /> FAIL
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">
          {data.label || 'Fail / Terminate'}
        </p>
        {errorMsg && (
          <p className="text-[10px] text-red-400 mt-1 truncate">{errorMsg}</p>
        )}
      </div>

      {/* No source handles — this is a terminal node */}

      <NodeActions
        onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined}
        onRemove={() => nodeId && data.onRemove?.(nodeId)}
      />
    </div>
  )
}

// ─── FOREACH Node ────────────────────────────────────────────────────────────

export interface ForEachNodeData {
  label?: string
  config?: { items_var?: string; item_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function ForEachNode({ data, selected }: NodeProps<ForEachNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-green-600 shadow-lg shadow-green-100' : 'border-green-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-green-100 text-green-700">
          <Repeat className="w-3 h-3" /> FOREACH
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'ForEach'}</p>
        {data.config?.items_var && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.items_var} → {data.config.item_var}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#22c55e', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── UNTIL Node ──────────────────────────────────────────────────────────────

export interface UntilNodeData {
  label?: string
  config?: { condition?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function UntilNode({ data, selected }: NodeProps<UntilNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-cyan-600 shadow-lg shadow-cyan-100' : 'border-cyan-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-cyan-100 text-cyan-700">
          <Repeat className="w-3 h-3" /> UNTIL
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Until Loop'}</p>
        {data.config?.condition && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.condition}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-cyan-600 mr-4 leading-none">LOOP</span>
        <Handle type="source" id="loop" position={Position.Right}
          style={{ background: '#06b6d4', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #06b6d4', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">EXIT</span>
        <Handle type="source" id="exit" position={Position.Right}
          style={{ background: '#22c55e', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── FILTER Node ─────────────────────────────────────────────────────────────

export interface FilterNodeData {
  label?: string
  config?: { input_var?: string; output_var?: string; condition?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function FilterNode({ data, selected }: NodeProps<FilterNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-teal-600 shadow-lg shadow-teal-100' : 'border-teal-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-teal-100 text-teal-700">
          <Filter className="w-3 h-3" /> FILTER
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Filter'}</p>
        {data.config?.input_var && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.input_var} → {data.config.output_var}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#14b8a6', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #14b8a6', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── SPLIT Node ──────────────────────────────────────────────────────────────

export interface SplitNodeData {
  label?: string
  config?: { condition?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function SplitNode({ data, selected }: NodeProps<SplitNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-orange-600 shadow-lg shadow-orange-100' : 'border-orange-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-orange-100 text-orange-700">
          <SplitSquareHorizontal className="w-3 h-3" /> SPLIT
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Conditional Split'}</p>
        {data.config?.condition && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.condition}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">TRUE</span>
        <Handle type="source" id="true" position={Position.Right}
          style={{ background: '#22c55e', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">FALSE</span>
        <Handle type="source" id="false" position={Position.Right}
          style={{ background: '#ef4444', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── DERIVE Node ─────────────────────────────────────────────────────────────

export interface DeriveNodeData {
  label?: string
  config?: { expression?: string; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function DeriveNode({ data, selected }: NodeProps<DeriveNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-sky-600 shadow-lg shadow-sky-100' : 'border-sky-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-sky-100 text-sky-700">
          <Columns className="w-3 h-3" /> DERIVE
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Derive Column'}</p>
        {data.config?.output_var && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">→ {data.config.output_var}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#0ea5e9', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #0ea5e9', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── VALIDATE Node ───────────────────────────────────────────────────────────

export interface ValidateNodeData {
  label?: string
  config?: { rules?: Array<{ expression: string; message: string }> }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function ValidateNode({ data, selected }: NodeProps<ValidateNodeData>) {
  const nodeId = useNodeId()
  const ruleCount = data.config?.rules?.length ?? 0
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-indigo-600 shadow-lg shadow-indigo-100' : 'border-indigo-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-indigo-100 text-indigo-700">
          <CheckSquare className="w-3 h-3" /> VALIDATE
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Validate'}</p>
        <p className="text-[10px] text-gray-400 mt-1">{ruleCount} rule{ruleCount !== 1 ? 's' : ''}</p>
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">VALID</span>
        <Handle type="source" id="valid" position={Position.Right}
          style={{ background: '#22c55e', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">INVALID</span>
        <Handle type="source" id="invalid" position={Position.Right}
          style={{ background: '#ef4444', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── SET VAR Node ────────────────────────────────────────────────────────────

export interface SetVarNodeData {
  label?: string
  config?: { var_name?: string; value_expr?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function SetVarNode({ data, selected }: NodeProps<SetVarNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-violet-600 shadow-lg shadow-violet-100' : 'border-violet-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-violet-100 text-violet-700">
          <Variable className="w-3 h-3" /> SET VAR
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Set Variable'}</p>
        {data.config?.var_name && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.var_name} = ...</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#7c3aed', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #7c3aed', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── GET VAR Node ────────────────────────────────────────────────────────────

export interface GetVarNodeData {
  label?: string
  config?: { var_name?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function GetVarNode({ data, selected }: NodeProps<GetVarNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-pink-600 shadow-lg shadow-pink-100' : 'border-pink-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-pink-100 text-pink-700">
          <Database className="w-3 h-3" /> GET VAR
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Get Variable'}</p>
        {data.config?.var_name && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.var_name}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#ec4899', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #ec4899', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── FORK Node ───────────────────────────────────────────────────────────────

export interface ForkNodeData {
  label?: string
  config?: { branches?: Array<{ id: string; label: string }> }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function ForkNode({ data, selected }: NodeProps<ForkNodeData>) {
  const nodeId = useNodeId()
  const branches = data.config?.branches ?? [{ id: 'b1', label: 'Branch A' }, { id: 'b2', label: 'Branch B' }]
  const getHandleTop = (i: number) => `${((i + 1) / (branches.length + 1)) * 100}%`

  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-blue-600 shadow-lg shadow-blue-100' : 'border-blue-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-blue-100 text-blue-700">
          <GitBranch className="w-3 h-3" /> FORK
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Fork'}</p>
        <p className="text-[10px] text-gray-400 mt-1">{branches.length} parallel branch{branches.length !== 1 ? 'es' : ''}</p>
      </div>
      {branches.map((b, i) => (
        <div key={b.id} className="absolute right-0 flex flex-col items-end" style={{ top: getHandleTop(i) }}>
          <span className="text-[9px] text-blue-500 mr-4 truncate max-w-[80px] leading-none">{b.label || b.id}</span>
          <Handle type="source" id={b.id} position={Position.Right}
            style={{ background: '#3b82f6', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #3b82f6', cursor: 'crosshair', top: 0, transform: 'none' }} />
        </div>
      ))}
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── JOIN Node ───────────────────────────────────────────────────────────────

export interface JoinNodeData {
  label?: string
  config?: { required_branches?: string[]; join_mode?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function JoinNode({ data, selected }: NodeProps<JoinNodeData>) {
  const nodeId = useNodeId()
  const mode = data.config?.join_mode ?? 'all'

  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-blue-600 shadow-lg shadow-blue-100' : 'border-blue-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-blue-100 text-blue-700">
          <GitMerge className="w-3 h-3" /> JOIN
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Join'}</p>
        <p className="text-[10px] text-gray-400 mt-1">Wait for {mode === 'all' ? 'all' : 'any'} branches</p>
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#3b82f6', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #3b82f6', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── DELAY Node ──────────────────────────────────────────────────────────────

export interface DelayNodeData {
  label?: string
  config?: { duration_seconds?: number }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function DelayNode({ data, selected }: NodeProps<DelayNodeData>) {
  const nodeId = useNodeId()
  const duration = data.config?.duration_seconds
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-gray-500 shadow-lg shadow-gray-100' : 'border-gray-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-gray-100 text-gray-700">
          <Clock className="w-3 h-3" /> DELAY
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Delay'}</p>
        {duration != null && <p className="text-[10px] text-gray-400 mt-1">{duration}s wait</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#6b7280', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #6b7280', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── WEBHOOK Node ─────────────────────────────────────────────────────────────

export interface WebhookNodeData {
  label?: string
  config?: { url?: string; method?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function WebhookNode({ data, selected }: NodeProps<WebhookNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-slate-600 shadow-lg shadow-slate-100' : 'border-slate-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-slate-100 text-slate-700">
          <Globe className="w-3 h-3" /> WEBHOOK
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Webhook'}</p>
        {data.config?.url && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.method ?? 'POST'} {data.config.url}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">SUCCESS</span>
        <Handle type="source" id="success" position={Position.Right}
          style={{ background: '#22c55e', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">ERROR</span>
        <Handle type="source" id="error" position={Position.Right}
          style={{ background: '#ef4444', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── NOTIFY Node ─────────────────────────────────────────────────────────────

export interface NotifyNodeData {
  label?: string
  config?: { message_expr?: string; channel?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function NotifyNode({ data, selected }: NodeProps<NotifyNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-yellow-500 shadow-lg shadow-yellow-100' : 'border-yellow-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-yellow-100 text-yellow-700">
          <Bell className="w-3 h-3" /> NOTIFY
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Notify'}</p>
        {data.config?.channel && <p className="text-[10px] text-gray-400 mt-1">via {data.config.channel}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#eab308', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #eab308', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── TRY/CATCH Node ───────────────────────────────────────────────────────────

export interface TryCatchNodeData {
  label?: string
  config?: { watch_nodes?: string[]; catch_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function TryCatchNode({ data, selected }: NodeProps<TryCatchNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-orange-600 shadow-lg shadow-orange-100' : 'border-orange-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-orange-100 text-orange-700">
          <ShieldAlert className="w-3 h-3" /> TRY/CATCH
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Try/Catch'}</p>
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '22%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">TRY</span>
        <Handle type="source" id="try" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '48%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">CATCH</span>
        <Handle type="source" id="catch" position={Position.Right}
          style={{ background: '#ef4444', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '72%' }}>
        <span className="text-[9px] font-bold text-gray-500 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#6b7280', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #6b7280', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── RETRY WRAPPER Node ───────────────────────────────────────────────────────

export interface RetryWrapperNodeData {
  label?: string
  config?: { max_retries?: number; retry_delay?: number; watch_node?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function RetryWrapperNode({ data, selected }: NodeProps<RetryWrapperNodeData>) {
  const nodeId = useNodeId()
  const maxRetries = data.config?.max_retries ?? 3
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-amber-600 shadow-lg shadow-amber-100' : 'border-amber-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-amber-100 text-amber-700">
          <RotateCcw className="w-3 h-3" /> RETRY
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Retry Wrapper'}</p>
        <p className="text-[10px] text-gray-400 mt-1">max {maxRetries} retries</p>
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '22%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '48%' }}>
        <span className="text-[9px] font-bold text-amber-500 mr-4 leading-none">RETRY</span>
        <Handle type="source" id="retry" position={Position.Right}
          style={{ background: '#f59e0b', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #f59e0b', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '72%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">EXCEEDED</span>
        <Handle type="source" id="exceeded" position={Position.Right}
          style={{ background: '#ef4444', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── APPROVE Node ─────────────────────────────────────────────────────────────

export interface ApproveNodeData {
  label?: string
  config?: { approvers?: string[]; timeout_hours?: number; auto_approve_on_timeout?: boolean }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function ApproveNode({ data, selected }: NodeProps<ApproveNodeData>) {
  const nodeId = useNodeId()
  const approvers = data.config?.approvers ?? []
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-yellow-600 shadow-lg shadow-yellow-100' : 'border-yellow-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-yellow-100 text-yellow-700">
          <UserCheck className="w-3 h-3" /> APPROVE
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Approval Gate'}</p>
        {approvers.length > 0 && <p className="text-[10px] text-gray-400 mt-1 truncate">{approvers.join(', ')}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">APPROVED</span>
        <Handle type="source" id="approved" position={Position.Right}
          style={{ background: '#22c55e', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">REJECTED</span>
        <Handle type="source" id="rejected" position={Position.Right}
          style={{ background: '#ef4444', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── MERGE Node ───────────────────────────────────────────────────────────────

export interface MergeNodeData {
  label?: string
  config?: { source_vars?: string[]; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function MergeNode({ data, selected }: NodeProps<MergeNodeData>) {
  const nodeId = useNodeId()
  const sources = data.config?.source_vars ?? []
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-slate-600 shadow-lg shadow-slate-100' : 'border-slate-500 hover:shadow-md'}`}>
      {sources.length > 0
        ? sources.map((_, i) => (
            <Handle key={i} type="target" position={Position.Left}
              style={{ ...HANDLE_TARGET, top: `${((i + 1) / (sources.length + 1)) * 100}%` }} />
          ))
        : <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      }
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-slate-100 text-slate-700">
          <GitMerge className="w-3 h-3" /> MERGE
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Merge'}</p>
        {sources.length > 0 && <p className="text-[10px] text-gray-400 mt-1 truncate">{sources.length} sources &#8594; {data.config?.output_var || '?'}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#64748b', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #64748b', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── TIMER Node ───────────────────────────────────────────────────────────────

export interface TimerNodeData {
  label?: string
  config?: { wait_until_expr?: string; poll_interval?: number }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function TimerNode({ data, selected }: NodeProps<TimerNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-indigo-600 shadow-lg shadow-indigo-100' : 'border-indigo-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-indigo-100 text-indigo-700">
          <Clock className="w-3 h-3" /> TIMER
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Timer'}</p>
        {data.config?.wait_until_expr && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.wait_until_expr}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#6366f1', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #6366f1', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── JSONPATH Node ────────────────────────────────────────────────────────────

export interface JSONPathNodeData {
  label?: string
  config?: { input_var?: string; path?: string; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function JSONPathNode({ data, selected }: NodeProps<JSONPathNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-cyan-600 shadow-lg shadow-cyan-100' : 'border-cyan-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-cyan-100 text-cyan-700">
          <Search className="w-3 h-3" /> JSONPATH
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'JSONPath'}</p>
        {data.config?.path && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.path}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#06b6d4', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #06b6d4', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── TEMPLATE Node ────────────────────────────────────────────────────────────

export interface TemplateNodeData {
  label?: string
  config?: { template_expr?: string; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function TemplateNode({ data, selected }: NodeProps<TemplateNodeData>) {
  const nodeId = useNodeId()
  const tmpl = data.config?.template_expr ?? ''
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-lime-600 shadow-lg shadow-lime-100' : 'border-lime-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-lime-100 text-lime-700">
          <FileText className="w-3 h-3" /> TEMPLATE
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Template'}</p>
        {tmpl && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{tmpl.slice(0, 30)}{tmpl.length > 30 ? '...' : ''}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#84cc16', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #84cc16', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── MAP TRANSFORM Node ───────────────────────────────────────────────────────

export interface MapTransformNodeData {
  label?: string
  config?: { input_var?: string; item_expr?: string; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function MapTransformNode({ data, selected }: NodeProps<MapTransformNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-emerald-600 shadow-lg shadow-emerald-100' : 'border-emerald-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-emerald-100 text-emerald-700">
          <Shuffle className="w-3 h-3" /> MAP
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Map Transform'}</p>
        {data.config?.input_var && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">{data.config.input_var} &#8594; {data.config.output_var}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#10b981', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #10b981', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── REDUCE TRANSFORM Node ────────────────────────────────────────────────────

export interface ReduceTransformNodeData {
  label?: string
  config?: { input_var?: string; accumulator_expr?: string; initial_value?: unknown; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function ReduceTransformNode({ data, selected }: NodeProps<ReduceTransformNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-teal-700 shadow-lg shadow-teal-100' : 'border-teal-600 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-teal-100 text-teal-700">
          <Archive className="w-3 h-3" /> REDUCE
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Reduce Transform'}</p>
        {data.config?.output_var && <p className="text-[10px] text-gray-400 mt-1 truncate font-mono">&#8594; {data.config.output_var}</p>}
      </div>
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#0d9488', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #0d9488', cursor: 'crosshair' }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── DB QUERY Node ────────────────────────────────────────────────────────────

export interface DBQueryNodeData {
  label?: string
  config?: { query_expr?: string; mode?: string; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function DBQueryNode({ data, selected }: NodeProps<DBQueryNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-blue-800 shadow-lg shadow-blue-100' : 'border-blue-700 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-blue-100 text-blue-800">
          <Database className="w-3 h-3" /> DB QUERY
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'DB Query'}</p>
        {data.config?.mode && <p className="text-[10px] text-gray-400 mt-1 truncate">{data.config.mode}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">ERROR</span>
        <Handle type="source" id="error" position={Position.Right}
          style={{ background: '#ef4444', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── FILE OP Node ─────────────────────────────────────────────────────────────

export interface FileOpNodeData {
  label?: string
  config?: { operation?: string; path_expr?: string; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function FileOpNode({ data, selected }: NodeProps<FileOpNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-stone-600 shadow-lg shadow-stone-100' : 'border-stone-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-stone-100 text-stone-700">
          <FolderOpen className="w-3 h-3" /> FILE OP
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'File Op'}</p>
        {data.config?.operation && <p className="text-[10px] text-gray-400 mt-1 truncate">{data.config.operation}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">ERROR</span>
        <Handle type="source" id="error" position={Position.Right}
          style={{ background: '#ef4444', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── CACHE OP Node ────────────────────────────────────────────────────────────

export interface CacheOpNodeData {
  label?: string
  config?: { operation?: string; key_expr?: string; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function CacheOpNode({ data, selected }: NodeProps<CacheOpNodeData>) {
  const nodeId = useNodeId()
  const op = data.config?.operation ?? 'get'
  const isGet = op === 'get'
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-purple-600 shadow-lg shadow-purple-100' : 'border-purple-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-purple-100 text-purple-700">
          <HardDrive className="w-3 h-3" /> CACHE
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Cache Op'}</p>
        {op && <p className="text-[10px] text-gray-400 mt-1 truncate">{op}</p>}
      </div>
      {isGet ? (
        <>
          <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
            <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">HIT</span>
            <Handle type="source" id="hit" position={Position.Right}
              style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
          </div>
          <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
            <span className="text-[9px] font-bold text-gray-400 mr-4 leading-none">MISS</span>
            <Handle type="source" id="miss" position={Position.Right}
              style={{ background: '#94a3b8', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #94a3b8', cursor: 'crosshair', top: 0, transform: 'none' }} />
          </div>
        </>
      ) : (
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#a855f7', width: 12, height: 12, border: '2px solid white', right: -6, boxShadow: '0 0 0 2px #a855f7', cursor: 'crosshair' }} />
      )}
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── SUBFLOW Node ─────────────────────────────────────────────────────────────

export interface SubflowNodeData {
  label?: string
  config?: { workflow_id?: number; output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function SubflowNode({ data, selected }: NodeProps<SubflowNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-blue-700 shadow-lg shadow-blue-100' : 'border-blue-600 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-blue-100 text-blue-800">
          <Layers className="w-3 h-3" /> SUB-WORKFLOW
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Sub-Workflow'}</p>
        {data.config?.workflow_id && <p className="text-[10px] text-gray-400 mt-1">WF #{data.config.workflow_id}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">ERROR</span>
        <Handle type="source" id="error" position={Position.Right}
          style={{ background: '#ef4444', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── EMIT EVENT Node ──────────────────────────────────────────────────────────

export interface EmitEventNodeData {
  label?: string
  config?: { event_name_expr?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function EmitEventNode({ data, selected }: NodeProps<EmitEventNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-fuchsia-600 shadow-lg shadow-fuchsia-100' : 'border-fuchsia-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-fuchsia-100 text-fuchsia-700">
          <Radio className="w-3 h-3" /> EMIT EVENT
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Emit Event'}</p>
        {data.config?.event_name_expr && <p className="text-[10px] text-gray-400 mt-1 font-mono truncate">{data.config.event_name_expr}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '45%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── WAIT EVENT Node ──────────────────────────────────────────────────────────

export interface WaitEventNodeData {
  label?: string
  config?: { event_name_expr?: string; timeout_seconds?: number }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function WaitEventNode({ data, selected }: NodeProps<WaitEventNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-fuchsia-600 shadow-lg shadow-fuchsia-100' : 'border-fuchsia-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-fuchsia-100 text-fuchsia-700">
          <Inbox className="w-3 h-3" /> WAIT EVENT
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Wait Event'}</p>
        {data.config?.timeout_seconds && <p className="text-[10px] text-gray-400 mt-1">timeout {data.config.timeout_seconds}s</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">RECEIVED</span>
        <Handle type="source" id="received" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-amber-500 mr-4 leading-none">TIMEOUT</span>
        <Handle type="source" id="timeout" position={Position.Right}
          style={{ background: '#f59e0b', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #f59e0b', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── COUNTER Node ─────────────────────────────────────────────────────────────

export interface CounterNodeData {
  label?: string
  config?: { counter_name_expr?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function CounterNode({ data, selected }: NodeProps<CounterNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-rose-600 shadow-lg shadow-rose-100' : 'border-rose-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-rose-100 text-rose-700">
          <Hash className="w-3 h-3" /> COUNTER
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Counter'}</p>
        {data.config?.counter_name_expr && <p className="text-[10px] text-gray-400 mt-1 font-mono truncate">{data.config.counter_name_expr}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '45%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── CHECKPOINT Node ──────────────────────────────────────────────────────────

export interface CheckpointNodeData {
  label?: string
  config?: { label_expr?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function CheckpointNode({ data, selected }: NodeProps<CheckpointNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 border-dashed transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-green-600 shadow-lg shadow-green-100' : 'border-green-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-green-100 text-green-700">
          <CheckCircle className="w-3 h-3" /> CHECKPOINT
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Checkpoint'}</p>
        {data.config?.label_expr && <p className="text-[10px] text-gray-400 mt-1 font-mono truncate">{data.config.label_expr}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '45%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── AUDIT LOG Node ───────────────────────────────────────────────────────────

export interface AuditLogNodeData {
  label?: string
  config?: { level?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function AuditLogNode({ data, selected }: NodeProps<AuditLogNodeData>) {
  const nodeId = useNodeId()
  const level = data.config?.level || 'info'
  const levelColor = level === 'error' ? 'text-red-600 bg-red-100' : level === 'warning' ? 'text-amber-600 bg-amber-100' : 'text-blue-600 bg-blue-100'
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-slate-500 shadow-lg shadow-slate-100' : 'border-slate-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-slate-100 text-slate-700">
          <ClipboardList className="w-3 h-3" /> AUDIT LOG
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Audit Log'}</p>
        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${levelColor}`}>{level.toUpperCase()}</span>
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '45%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── LLM CALL Node ────────────────────────────────────────────────────────────

export interface LLMCallNodeData {
  label?: string
  config?: { model?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function LLMCallNode({ data, selected }: NodeProps<LLMCallNodeData>) {
  const nodeId = useNodeId()
  const model = data.config?.model || 'claude-haiku-5-5'
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-purple-600 shadow-lg shadow-purple-100' : 'border-purple-500 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-purple-100 text-purple-800">
          <Bot className="w-3 h-3" /> LLM CALL
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'LLM Call'}</p>
        <p className="text-[10px] text-gray-400 mt-1 truncate">{model}</p>
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '30%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '62%' }}>
        <span className="text-[9px] font-bold text-red-500 mr-4 leading-none">ERROR</span>
        <Handle type="source" id="error" position={Position.Right}
          style={{ background: '#ef4444', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #ef4444', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── PROMPT TEMPLATE Node ─────────────────────────────────────────────────────

export interface PromptTemplateNodeData {
  label?: string
  config?: { output_var?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function PromptTemplateNode({ data, selected }: NodeProps<PromptTemplateNodeData>) {
  const nodeId = useNodeId()
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-violet-600 shadow-lg shadow-violet-100' : 'border-violet-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-violet-100 text-violet-700">
          <MessageSquare className="w-3 h-3" /> PROMPT TEMPLATE
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Prompt Template'}</p>
        {data.config?.output_var && <p className="text-[10px] text-gray-400 mt-1">{'-> '}{data.config.output_var}</p>}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '45%' }}>
        <span className="text-[9px] font-bold text-green-600 mr-4 leading-none">DONE</span>
        <Handle type="source" id="done" position={Position.Right}
          style={{ background: '#22c55e', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #22c55e', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── CLASSIFIER Node ──────────────────────────────────────────────────────────

export interface ClassifierNodeData {
  label?: string
  config?: { classes?: Array<{ label: string; condition_expr: string }>; default_class?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function ClassifierNode({ data, selected }: NodeProps<ClassifierNodeData>) {
  const nodeId = useNodeId()
  const classes = data.config?.classes ?? []
  const defaultClass = data.config?.default_class || 'default'
  const totalHandles = classes.length + 1
  const getHandleTop = (i: number) => `${((i + 1) / (totalHandles + 1)) * 100}%`
  return (
    <div className={`group relative bg-white rounded-2xl border-2 transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-purple-600 shadow-lg shadow-purple-100' : 'border-purple-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-purple-100 text-purple-700">
          <Tag className="w-3 h-3" /> CLASSIFIER
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{data.label || 'Classifier'}</p>
        <p className="text-[10px] text-gray-400 mt-1">{classes.length} class{classes.length !== 1 ? 'es' : ''} + default</p>
      </div>
      {classes.map((c, i) => (
        <div key={c.label} className="absolute right-0 flex flex-col items-end" style={{ top: getHandleTop(i) }}>
          <span className="text-[9px] text-purple-500 mr-4 truncate max-w-[80px] leading-none">{c.label}</span>
          <Handle type="source" id={c.label} position={Position.Right}
            style={{ background: '#a855f7', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #a855f7', cursor: 'crosshair', top: 0, transform: 'none' }} />
        </div>
      ))}
      <div className="absolute right-0 flex flex-col items-end" style={{ top: getHandleTop(classes.length) }}>
        <span className="text-[9px] text-gray-400 mr-4 leading-none">{defaultClass}</span>
        <Handle type="source" id={defaultClass} position={Position.Right}
          style={{ background: '#94a3b8', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #94a3b8', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

// ─── Phase 15: Canvas Enhancement Nodes ──────────────────────────────────────

export interface GroupNodeData {
  label?: string
  config?: { label?: string; color?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

const GROUP_COLORS: Record<string, { bg: string; border: string }> = {
  blue:   { bg: 'bg-blue-50',   border: 'border-blue-300' },
  green:  { bg: 'bg-green-50',  border: 'border-green-300' },
  purple: { bg: 'bg-purple-50', border: 'border-purple-300' },
  amber:  { bg: 'bg-amber-50',  border: 'border-amber-300' },
  red:    { bg: 'bg-red-50',    border: 'border-red-300' },
  gray:   { bg: 'bg-gray-50',   border: 'border-gray-300' },
}

export function GroupNode({ data, selected }: NodeProps<GroupNodeData>) {
  const nodeId = useNodeId()
  const color = data.config?.color || 'blue'
  const { bg, border } = GROUP_COLORS[color] || GROUP_COLORS.blue
  const groupLabel = data.config?.label || data.label || 'Group'
  return (
    <div className={`group relative ${bg} rounded-xl border-2 border-dashed opacity-90 transition-all duration-150 w-64 min-h-[160px] pb-6 ${border} ${selected ? 'shadow-lg' : 'hover:shadow-md'}`}>
      <div className="px-3 pt-2 pb-1">
        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wide">{groupLabel}</span>
      </div>
      <Handle type="target" position={Position.Left} style={{ ...HANDLE_TARGET, opacity: 0.5 }} />
      <Handle type="source" id="done" position={Position.Right}
        style={{ background: '#94a3b8', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #94a3b8', cursor: 'crosshair', opacity: 0.5 }} />
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}

export interface StickyNodeData {
  label?: string
  config?: { text?: string; color?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

const STICKY_COLORS: Record<string, string> = {
  yellow: 'bg-yellow-100 border-yellow-300',
  blue:   'bg-blue-100 border-blue-300',
  green:  'bg-green-100 border-green-300',
  pink:   'bg-pink-100 border-pink-300',
}

export function StickyNode({ data, selected }: NodeProps<StickyNodeData>) {
  const nodeId = useNodeId()
  const colorCls = STICKY_COLORS[data.config?.color || 'yellow'] || STICKY_COLORS.yellow
  const text = data.config?.text || data.label || 'Note…'
  return (
    <div className={`group relative ${colorCls} border rounded-lg shadow-sm p-3 w-48 min-h-[80px] pb-8 ${selected ? 'shadow-md' : ''}`}>
      <p className="text-xs text-gray-700 whitespace-pre-wrap leading-relaxed">{text}</p>
      <NodeActions onRemove={() => nodeId && data.onRemove?.(nodeId)} onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} />
    </div>
  )
}

export interface BreakpointNodeData {
  label?: string
  config?: { label?: string; condition_expr?: string }
  onRemove?: (id: string) => void
  onConfigure?: (id: string) => void
}

export function BreakpointNode({ data, selected }: NodeProps<BreakpointNodeData>) {
  const nodeId = useNodeId()
  const bpLabel = data.config?.label || data.label || 'Breakpoint'
  return (
    <div className={`group relative bg-white rounded-2xl border-2 border-dashed transition-all duration-150 min-w-[180px] max-w-[220px] pb-6
      ${selected ? 'border-red-600 shadow-lg shadow-red-100' : 'border-red-400 hover:shadow-md'}`}>
      <Handle type="target" position={Position.Left} style={HANDLE_TARGET} />
      <div className="px-4 pt-3 pb-1">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold mb-2 bg-red-100 text-red-700">
          ⏸ BREAKPOINT
        </div>
        <p className="text-sm font-semibold text-gray-800 leading-tight truncate">{bpLabel}</p>
        {data.config?.condition_expr && (
          <p className="text-[10px] text-gray-400 mt-1 font-mono truncate">{data.config.condition_expr}</p>
        )}
      </div>
      <div className="absolute right-0 flex flex-col items-end gap-0.5" style={{ top: '45%' }}>
        <span className="text-[9px] font-bold text-blue-600 mr-4 leading-none">CONTINUE</span>
        <Handle type="source" id="continue" position={Position.Right}
          style={{ background: '#3b82f6', width: 10, height: 10, border: '2px solid white', right: -5, boxShadow: '0 0 0 2px #3b82f6', cursor: 'crosshair', top: 0, transform: 'none' }} />
      </div>
      <NodeActions onConfigure={nodeId ? () => data.onConfigure?.(nodeId) : undefined} onRemove={() => nodeId && data.onRemove?.(nodeId)} />
    </div>
  )
}
