import React, { useCallback, useEffect, useState } from 'react'
import { workflowsApi } from '../api/workflows'
import { Button } from '../components/ui/Button'
import { Spinner } from '../components/ui/Spinner'
import type { Workflow } from '../types'
import {
  Plus, Play, Trash2, GitBranch, Link2, Layers, Clock,
  ToggleLeft, ToggleRight, StopCircle, Pencil, Loader2,
} from 'lucide-react'
import { format } from 'date-fns'

const TYPE_COLORS = [
  'bg-indigo-500', 'bg-violet-500', 'bg-blue-500',
  'bg-teal-500', 'bg-pink-500', 'bg-amber-500',
]

const RUNNING = new Set(['pending', 'running'])

// ─── Workflow Row ─────────────────────────────────────────────────────────────
function WorkflowRow({
  w,
  colorCls,
  onRun,
  onAbort,
  onToggle,
  onDelete,
  onEdit,
  running,
  toggling,
}: {
  w: Workflow
  colorCls: string
  onRun: () => void
  onAbort: () => void
  onToggle: () => void
  onDelete: () => void
  onEdit: () => void
  running: boolean
  toggling: boolean
}) {
  const lastExec = w.last_execution
  const isRunning = lastExec && RUNNING.has(lastExec.status)

  return (
    <tr className="border-b border-gray-100 hover:bg-gray-50 transition-colors group">
      {/* Name */}
      <td className="px-5 py-4">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-xl ${colorCls} flex items-center justify-center flex-shrink-0`}>
            <GitBranch className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">{w.name}</p>
            {w.description && (
              <p className="text-xs text-gray-400 mt-0.5 max-w-xs truncate">{w.description}</p>
            )}
          </div>
        </div>
      </td>

      {/* Status */}
      <td className="px-4 py-4">
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
          w.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${w.is_active ? 'bg-emerald-500' : 'bg-gray-400'}`} />
          {w.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>

      {/* Last execution */}
      <td className="px-4 py-4">
        {lastExec ? (
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full ${
            lastExec.status === 'success' ? 'bg-emerald-50 text-emerald-700' :
            lastExec.status === 'failed' ? 'bg-rose-50 text-rose-600' :
            RUNNING.has(lastExec.status) ? 'bg-blue-50 text-blue-600' :
            'bg-gray-100 text-gray-500'
          }`}>
            {RUNNING.has(lastExec.status) && <Loader2 className="w-3 h-3 animate-spin" />}
            {lastExec.status}
          </span>
        ) : (
          <span className="text-xs text-gray-300">Never run</span>
        )}
      </td>

      {/* Nodes */}
      <td className="px-4 py-4">
        <div className="flex items-center gap-1.5 text-sm text-gray-700">
          <Layers className="w-4 h-4 text-indigo-400" />
          <span className="font-semibold">{w.definition.nodes.length}</span>
          <span className="text-gray-400">nodes</span>
        </div>
      </td>

      {/* Edges */}
      <td className="px-4 py-4">
        <div className="flex items-center gap-1.5 text-sm text-gray-700">
          <Link2 className="w-4 h-4 text-purple-400" />
          <span className="font-semibold">{w.definition.edges.length}</span>
          <span className="text-gray-400">deps</span>
        </div>
      </td>

      {/* Created */}
      <td className="px-4 py-4">
        <div className="flex items-center gap-1.5 text-xs text-gray-400">
          <Clock className="w-3.5 h-3.5" />
          {w.created_at ? format(new Date(w.created_at), 'MMM d, HH:mm') : '—'}
        </div>
      </td>

      {/* Actions */}
      <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Edit */}
          <button
            onClick={onEdit}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 transition-colors"
            title="Edit DAG"
          >
            <Pencil className="w-3 h-3" /> Edit
          </button>

          {/* Run / Abort */}
          {isRunning ? (
            <button
              onClick={onAbort}
              disabled={running}
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-700 hover:bg-amber-200 transition-colors disabled:opacity-50"
              title="Cancel running execution"
            >
              <StopCircle className="w-3 h-3" /> Abort
            </button>
          ) : (
            <button
              onClick={onRun}
              disabled={running || !w.is_active}
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-40"
              title={!w.is_active ? 'Enable workflow to run' : 'Run now'}
            >
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Run
            </button>
          )}

          {/* Enable/Disable */}
          <button
            onClick={onToggle}
            disabled={toggling}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-50"
            title={w.is_active ? 'Disable' : 'Enable'}
          >
            {toggling
              ? <Loader2 className="w-3 h-3 animate-spin" />
              : w.is_active
              ? <ToggleRight className="w-3.5 h-3.5 text-emerald-600" />
              : <ToggleLeft className="w-3.5 h-3.5 text-gray-400" />}
          </button>

          {/* Delete */}
          <button
            onClick={onDelete}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 transition-colors"
            title="Delete"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </td>
    </tr>
  )
}

// ─── Workflows Page ───────────────────────────────────────────────────────────
export function Workflows() {
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading] = useState(true)
  const [runningIds, setRunningIds]   = useState<Set<number>>(new Set())
  const [togglingIds, setTogglingIds] = useState<Set<number>>(new Set())

  const fetchData = useCallback(async () => {
    setLoading(true)
    const w = await workflowsApi.list({ size: 200 })
    setWorkflows(w.items)
    setLoading(false)
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const handleRun = async (w: Workflow) => {
    setRunningIds(s => new Set(s).add(w.id))
    try {
      await workflowsApi.run(w.id)
      await fetchData()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      alert(msg ?? 'Failed to run workflow')
    } finally {
      setRunningIds(s => { const n = new Set(s); n.delete(w.id); return n })
    }
  }

  const handleAbort = async (w: Workflow) => {
    const execId = w.last_execution?.id
    if (!execId) return
    setRunningIds(s => new Set(s).add(w.id))
    try {
      await workflowsApi.cancelExecution(execId)
      await fetchData()
    } finally {
      setRunningIds(s => { const n = new Set(s); n.delete(w.id); return n })
    }
  }

  const handleToggle = async (w: Workflow) => {
    setTogglingIds(s => new Set(s).add(w.id))
    try {
      await (w.is_active ? workflowsApi.disable(w.id) : workflowsApi.enable(w.id))
      await fetchData()
    } finally {
      setTogglingIds(s => { const n = new Set(s); n.delete(w.id); return n })
    }
  }

  const handleDelete = async (w: Workflow) => {
    if (!confirm(`Delete workflow "${w.name}"?`)) return
    await workflowsApi.delete(w.id)
    await fetchData()
  }

  const openNew = () => window.open('/workflows/new', '_blank', 'noopener')

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            {workflows.length} workflow{workflows.length !== 1 ? 's' : ''}
          </p>
          <Button icon={<Plus className="w-4 h-4" />} onClick={openNew}>
            New Workflow
          </Button>
        </div>

        {/* Table */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {workflows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center mb-4">
                <GitBranch className="w-7 h-7 text-indigo-400" />
              </div>
              <p className="text-base font-semibold text-gray-700 mb-1">No workflows yet</p>
              <p className="text-sm text-gray-400 mb-5">
                Chain jobs into a DAG with run-order dependencies.
              </p>
              <Button icon={<Plus className="w-4 h-4" />} onClick={openNew}>
                Create your first workflow
              </Button>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  {['Workflow', 'Status', 'Last Run', 'Nodes', 'Deps', 'Created', 'Actions'].map(h => (
                    <th
                      key={h}
                      className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide first:pl-5"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {workflows.map((w, i) => (
                  <WorkflowRow
                    key={w.id}
                    w={w}
                    colorCls={TYPE_COLORS[i % TYPE_COLORS.length]}
                    running={runningIds.has(w.id)}
                    toggling={togglingIds.has(w.id)}
                    onEdit={() => window.open(`/workflows/${w.id}/edit`, '_blank', 'noopener')}
                    onRun={() => handleRun(w)}
                    onAbort={() => handleAbort(w)}
                    onToggle={() => handleToggle(w)}
                    onDelete={() => handleDelete(w)}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  )
}
