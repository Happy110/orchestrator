/**
 * Side panel showing per-node results for a workflow execution.
 * Displays status, branch taken, variables set, duration, and errors.
 */
import { X, CheckCircle2, XCircle, SkipForward, Clock } from 'lucide-react'

interface NodeResult {
  node_type?: string
  status?: string
  branch?: string
  expression?: string
  variables_set?: Record<string, unknown>
  value?: unknown
  failed_rules?: Array<{ expression: string; message: string }>
  item_count?: number
  filtered_count?: number
  error?: string
  duration_ms?: number
}

interface ExecutionMonitorProps {
  executionId: string | null
  nodeResults: Record<string, NodeResult> | null
  onClose: () => void
}

function StatusBadge({ status }: { status?: string }) {
  if (status === 'failed')  return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700"><XCircle className="w-2.5 h-2.5" />Failed</span>
  if (status === 'skipped') return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-500"><SkipForward className="w-2.5 h-2.5" />Skipped</span>
  return <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-green-100 text-green-700"><CheckCircle2 className="w-2.5 h-2.5" />Success</span>
}

function NodeResultRow({ nodeId, result }: { nodeId: string; result: NodeResult }) {
  return (
    <div className="border border-gray-100 rounded-xl p-3 space-y-1.5 bg-white">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-gray-700 truncate font-mono">{nodeId}</span>
        <StatusBadge status={result.status} />
      </div>

      {result.node_type && (
        <span className="text-[10px] text-gray-400 uppercase tracking-wide">{result.node_type.replace(/_/g, ' ')}</span>
      )}

      {result.branch && (
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-gray-500">Branch:</span>
          <span className="text-[10px] font-bold text-indigo-600 font-mono">{result.branch}</span>
        </div>
      )}

      {result.expression && (
        <div className="text-[10px] text-gray-400 font-mono truncate" title={result.expression}>
          expr: {result.expression}
        </div>
      )}

      {result.variables_set && Object.keys(result.variables_set).length > 0 && (
        <div className="space-y-0.5">
          {Object.entries(result.variables_set).map(([k, v]) => (
            <div key={k} className="flex items-center gap-1 text-[10px]">
              <span className="text-violet-600 font-mono">{k}</span>
              <span className="text-gray-400">=</span>
              <span className="text-gray-600 font-mono truncate">{JSON.stringify(v)}</span>
            </div>
          ))}
        </div>
      )}

      {result.item_count !== undefined && (
        <div className="text-[10px] text-gray-500">{result.item_count} items</div>
      )}

      {result.filtered_count !== undefined && (
        <div className="text-[10px] text-gray-500">{result.filtered_count} items after filter</div>
      )}

      {result.failed_rules && result.failed_rules.length > 0 && (
        <div className="space-y-1">
          {result.failed_rules.map((r, i) => (
            <div key={i} className="text-[10px] text-red-500 bg-red-50 rounded px-2 py-1">
              {r.message}
            </div>
          ))}
        </div>
      )}

      {result.error && (
        <div className="text-[10px] text-red-500 bg-red-50 rounded px-2 py-1 truncate" title={result.error}>
          {result.error}
        </div>
      )}

      {result.duration_ms !== undefined && (
        <div className="flex items-center gap-1 text-[10px] text-gray-400">
          <Clock className="w-2.5 h-2.5" />{result.duration_ms}ms
        </div>
      )}
    </div>
  )
}

export function ExecutionMonitor({ executionId, nodeResults, onClose }: ExecutionMonitorProps) {
  const entries = nodeResults ? Object.entries(nodeResults) : []

  return (
    <div className="flex flex-col h-full bg-white border-l border-gray-200 w-72 shadow-xl z-10">
      {/* Header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-100 bg-gray-50 flex-shrink-0">
        <Clock className="w-4 h-4 text-indigo-500" />
        <div className="flex-1 min-w-0">
          <span className="text-sm font-semibold text-gray-800">Node Results</span>
          {executionId && (
            <p className="text-[10px] text-gray-400 font-mono">exec #{executionId}</p>
          )}
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {!nodeResults && (
          <div className="text-center py-8 text-gray-400 text-sm">No execution data</div>
        )}
        {nodeResults && entries.length === 0 && (
          <div className="text-center py-8 text-gray-400 text-sm">No control-flow nodes executed</div>
        )}
        {entries.map(([nodeId, result]) => (
          <NodeResultRow key={nodeId} nodeId={nodeId} result={result} />
        ))}
      </div>
    </div>
  )
}
