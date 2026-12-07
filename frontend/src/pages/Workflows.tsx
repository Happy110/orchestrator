import React, { useCallback, useEffect, useRef, useState } from 'react'
import { workflowsApi } from '../api/workflows'
import { useHasPermission } from '../hooks/usePermissions'
import { Button } from '../components/ui/Button'
import type { Workflow } from '../types'
import {
  Plus, Play, Trash2, GitBranch, Link2, Layers, Clock,
  ToggleLeft, ToggleRight, StopCircle, Pencil, Loader2,
  Bookmark, Copy, Download, Upload, X,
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
  w, colorCls, onRun, onAbort, onToggle, onDelete, onEdit, onSaveTemplate, onClone, onExport, running, toggling, canEdit, canDelete,
}: {
  w: Workflow; colorCls: string
  onRun: () => void; onAbort: () => void; onToggle: () => void
  onDelete: () => void; onEdit: () => void
  onSaveTemplate: () => void; onClone: () => void; onExport: () => void
  running: boolean; toggling: boolean
  canEdit: boolean; canDelete: boolean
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
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-[#1f2328]">{w.name}</p>
              {w.is_template && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#fff8c5] text-[#9a6700]">
                  <Bookmark className="w-2.5 h-2.5" /> Template
                </span>
              )}
            </div>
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
            disabled={!canEdit}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#d1d9e0] text-[#59636e] hover:bg-[#eff2f5] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            title="Edit DAG"
          >
            <Pencil className="w-3 h-3" /> Edit
          </button>

          {isRunning ? (
            <button
              onClick={onAbort}
              disabled={running || !canEdit}
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-[#fff8c5] text-[#9a6700] hover:bg-[#fae17d]/30 transition-colors disabled:opacity-50"
              title="Cancel running execution"
            >
              <StopCircle className="w-3 h-3" /> Abort
            </button>
          ) : (
            <button
              onClick={onRun}
              disabled={running || !w.is_active || !canEdit}
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-[#0969da] hover:bg-[#0550ae] text-white transition-colors disabled:opacity-40"
              title={!w.is_active ? 'Enable workflow to run' : 'Run now'}
            >
              {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Run
            </button>
          )}

          <button
            onClick={onToggle}
            disabled={toggling || !canEdit}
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
            onClick={onSaveTemplate}
            disabled={!canEdit}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#d1d9e0] text-[#59636e] hover:bg-[#eff2f5] transition-colors disabled:opacity-30"
            title={w.is_template ? 'Remove template' : 'Save as template'}
          >
            <Bookmark className={`w-3 h-3 ${w.is_template ? 'fill-current text-amber-500' : ''}`} />
          </button>

          <button
            onClick={onClone}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#d1d9e0] text-[#59636e] hover:bg-[#eff2f5] transition-colors"
            title="Clone workflow"
          >
            <Copy className="w-3 h-3" />
          </button>

          <button
            onClick={onExport}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#d1d9e0] text-[#59636e] hover:bg-[#eff2f5] transition-colors"
            title="Export as JSON"
          >
            <Download className="w-3 h-3" />
          </button>

          <button
            onClick={onDelete}
            disabled={!canDelete}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#ffcecb] text-[#cf222e] hover:bg-[#ffebe9] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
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
  const canEdit = useHasPermission('workflows', 'edit')
  const canDelete = useHasPermission('workflows', 'delete')
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading] = useState(true)
  const [runningIds, setRunningIds]   = useState<Set<number>>(new Set())
  const [togglingIds, setTogglingIds] = useState<Set<number>>(new Set())
  const [cloneModal, setCloneModal] = useState<{ id: number; name: string } | null>(null)
  const [cloneName, setCloneName] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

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

  const handleSaveTemplate = async (w: Workflow) => {
    if (w.is_template) {
      await workflowsApi.unmarkTemplate(w.id)
    } else {
      await workflowsApi.saveAsTemplate(w.id)
    }
    await fetchData()
  }

  const handleClone = (w: Workflow) => {
    setCloneName(`${w.name} (copy)`)
    setCloneModal({ id: w.id, name: w.name })
  }

  const doClone = async () => {
    if (!cloneModal || !cloneName.trim()) return
    await workflowsApi.cloneWorkflow(cloneModal.id, cloneName.trim())
    setCloneModal(null)
    await fetchData()
  }

  const handleExport = async (w: Workflow) => {
    const data = await workflowsApi.exportWorkflow(w.id)
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${w.name.replace(/\s+/g, '_')}.workflow.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    try {
      const payload = JSON.parse(text)
      await workflowsApi.importWorkflow(payload)
      await fetchData()
    } catch {
      alert('Failed to import workflow — invalid JSON')
    }
    e.target.value = ''
  }

  const openNew = () => window.open('/workflows/new', '_blank', 'noopener')

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#59636e]">
          {loading ? '…' : `${workflows.length} workflow${workflows.length !== 1 ? 's' : ''}`}
        </p>
        <div className="flex items-center gap-2">
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#d1d9e0] text-[#59636e] hover:bg-[#eff2f5] transition-colors"
            title="Import workflow from JSON"
          >
            <Upload className="w-3.5 h-3.5" /> Import
          </button>
          <Button icon={<Plus className="w-3.5 h-3.5" />} onClick={openNew} disabled={!canEdit}>New Workflow</Button>
        </div>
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
                    onSaveTemplate={() => handleSaveTemplate(w)}
                    onClone={() => handleClone(w)}
                    onExport={() => handleExport(w)}
                    canEdit={canEdit}
                    canDelete={canDelete}
                  />
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
      {/* Clone modal */}
      {cloneModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0" onClick={() => setCloneModal(null)} />
          <div className="relative bg-white rounded-xl shadow-xl border border-[#d1d9e0] w-full max-w-sm mx-4 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[#1f2328]">Clone "{cloneModal.name}"</h3>
              <button onClick={() => setCloneModal(null)} className="text-[#818b98] hover:text-[#1f2328]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={cloneName}
              onChange={e => setCloneName(e.target.value)}
              placeholder="New workflow name"
              className="w-full text-sm border border-[#d1d9e0] rounded-md px-3 py-2 mb-4 focus:outline-none focus:ring-2 focus:ring-[#0969da]/30"
              autoFocus
              onKeyDown={e => e.key === 'Enter' && doClone()}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setCloneModal(null)} className="text-xs px-3 py-1.5 rounded-md border border-[#d1d9e0] text-[#59636e] hover:bg-[#eff2f5]">Cancel</button>
              <button onClick={doClone} disabled={!cloneName.trim()} className="text-xs px-3 py-1.5 rounded-md bg-[#0969da] text-white hover:bg-[#0550ae] disabled:opacity-40">Clone</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
