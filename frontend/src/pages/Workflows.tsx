import React, { useCallback, useEffect, useState } from 'react'
import { workflowsApi } from '../api/workflows'
import { Button } from '../components/ui/Button'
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

function WorkflowRowSkeleton() {
  return (
    <>
      {Array.from({ length: 4 }).map((_, i) => (
        <tr key={i} className="border-b border-[#d1d9e0]">
          <td className="px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="animate-pulse bg-[#eff2f5] rounded-md w-9 h-9 flex-shrink-0" />
              <div className="space-y-1.5">
                <div className="animate-pulse bg-[#eff2f5] rounded h-3.5 w-36" />
                <div className="animate-pulse bg-[#eff2f5] rounded h-3 w-24" />
              </div>
            </div>
          </td>
          {[1,2,3,4,5].map(j => (
            <td key={j} className="px-4 py-4">
              <div className="animate-pulse bg-[#eff2f5] rounded h-3.5 w-16" />
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}

function WorkflowRow({
  w, colorCls, onRun, onAbort, onToggle, onDelete, onEdit, running, toggling,
}: {
  w: Workflow; colorCls: string
  onRun: () => void; onAbort: () => void; onToggle: () => void
  onDelete: () => void; onEdit: () => void
  running: boolean; toggling: boolean
}) {
  const lastExec = w.last_execution
  const isRunning = lastExec && RUNNING.has(lastExec.status)

  return (
    <tr className="border-b border-[#d1d9e0] last:border-0 hover:bg-[#f6f8fa] transition-colors">
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-md ${colorCls} flex items-center justify-center flex-shrink-0`}>
            <GitBranch className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#1f2328]">{w.name}</p>
            {w.description && (
              <p className="text-xs text-[#818b98] mt-0.5 max-w-xs truncate">{w.description}</p>
            )}
          </div>
        </div>
      </td>

      <td className="px-4 py-3.5">
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full ${
          w.is_active ? 'bg-[#dafbe1] text-[#1f883d]' : 'bg-[#eff2f5] text-[#59636e]'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${w.is_active ? 'bg-[#1f883d]' : 'bg-[#818b98]'}`} />
          {w.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>

      <td className="px-4 py-3.5">
        {lastExec ? (
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full ${
            lastExec.status === 'success' ? 'bg-[#dafbe1] text-[#1f883d]' :
            lastExec.status === 'failed'  ? 'bg-[#ffebe9] text-[#cf222e]' :
            RUNNING.has(lastExec.status)  ? 'bg-[#ddf4ff] text-[#0969da]' :
            'bg-[#eff2f5] text-[#59636e]'
          }`}>
            {RUNNING.has(lastExec.status) && <Loader2 className="w-3 h-3 animate-spin" />}
            {lastExec.status}
          </span>
        ) : (
          <span className="text-xs text-[#818b98]">Never run</span>
        )}
      </td>

      <td className="px-4 py-3.5">
        <div className="flex items-center gap-1.5 text-sm text-[#1f2328]">
          <Layers className="w-3.5 h-3.5 text-[#0969da]" />
          <span className="font-semibold">{w.definition.nodes.length}</span>
          <span className="text-[#59636e] text-xs">nodes</span>
        </div>
      </td>

      <td className="px-4 py-3.5">
        <div className="flex items-center gap-1.5 text-sm text-[#1f2328]">
          <Link2 className="w-3.5 h-3.5 text-[#8250df]" />
          <span className="font-semibold">{w.definition.edges.length}</span>
          <span className="text-[#59636e] text-xs">deps</span>
        </div>
      </td>

      <td className="px-4 py-3.5">
        <div className="flex items-center gap-1.5 text-xs text-[#59636e]">
          <Clock className="w-3.5 h-3.5" />
          {w.created_at ? format(new Date(w.created_at), 'MMM d, HH:mm') : '—'}
        </div>
      </td>

      <td className="px-4 py-3.5" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={onEdit}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#d1d9e0] text-[#59636e] hover:bg-[#eff2f5] transition-colors"
            title="Edit DAG"
          >
            <Pencil className="w-3 h-3" /> Edit
          </button>

          {isRunning ? (
            <button
              onClick={onAbort}
              disabled={running}
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-[#fff8c5] text-[#9a6700] hover:bg-[#fae17d]/30 transition-colors disabled:opacity-50"
              title="Cancel running execution"
            >
              <StopCircle className="w-3 h-3" /> Abort
            </button>
          ) : (
            <button
              onClick={onRun}
              disabled={running || !w.is_active}
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-[#0969da] hover:bg-[#0550ae] text-white transition-colors disabled:opacity-40"
              title={!w.is_active ? 'Enable workflow to run' : 'Run now'}
            >
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Run
            </button>
          )}

          <button
            onClick={onToggle}
            disabled={toggling}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#d1d9e0] text-[#59636e] hover:bg-[#eff2f5] transition-colors disabled:opacity-50"
            title={w.is_active ? 'Disable' : 'Enable'}
          >
            {toggling
              ? <Loader2 className="w-3 h-3 animate-spin" />
              : w.is_active
              ? <ToggleRight className="w-3.5 h-3.5 text-[#1f883d]" />
              : <ToggleLeft className="w-3.5 h-3.5 text-[#818b98]" />}
          </button>

          <button
            onClick={onDelete}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#ffcecb] text-[#cf222e] hover:bg-[#ffebe9] transition-colors"
            title="Delete"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </td>
    </tr>
  )
}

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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#59636e]">
          {loading ? '…' : `${workflows.length} workflow${workflows.length !== 1 ? 's' : ''}`}
        </p>
        <Button icon={<Plus className="w-3.5 h-3.5" />} onClick={openNew}>New Workflow</Button>
      </div>

      <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
        {!loading && workflows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-12 h-12 rounded-md bg-[#ddf4ff] flex items-center justify-center mb-4">
              <GitBranch className="w-6 h-6 text-[#0969da]" />
            </div>
            <p className="text-sm font-semibold text-[#1f2328] mb-1">No workflows yet</p>
            <p className="text-xs text-[#59636e] mb-5">Chain jobs into a DAG with run-order dependencies.</p>
            <Button icon={<Plus className="w-3.5 h-3.5" />} onClick={openNew}>Create your first workflow</Button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#d1d9e0] bg-[#f6f8fa]">
                {['Workflow', 'Status', 'Last Run', 'Nodes', 'Deps', 'Created', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e] uppercase tracking-wide first:pl-5">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <WorkflowRowSkeleton />
              ) : (
                workflows.map((w, i) => (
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
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
