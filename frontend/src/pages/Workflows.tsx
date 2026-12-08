import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { workflowsApi } from '../api/workflows'
import { useHasPermission } from '../hooks/usePermissions'
import type { Workflow } from '../types'
import {
  Plus, Play, Trash2, ExternalLink, Loader2,
  Bookmark, Copy, Download, Upload, X,
  MoreHorizontal, Pencil, StopCircle, Check,
  BookmarkCheck, AlertTriangle,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

// ── Design tokens (Option A — Focused & Calm) ─────────────────────────────────
const C = {
  surface:  'bg-white dark:bg-gray-900',
  raised:   'bg-gray-50 dark:bg-gray-800',
  border:   'border border-gray-200 dark:border-gray-700',
  text:     'text-gray-900 dark:text-gray-100',
  muted:    'text-gray-500 dark:text-gray-400',
  accent:   'bg-indigo-600 hover:bg-indigo-700 text-white',
  accentText: 'text-indigo-600 dark:text-indigo-400',
  accentBorder: 'border-indigo-500 dark:border-indigo-400',
}

function relTime(iso?: string | null) {
  if (!iso) return null
  return formatDistanceToNow(new Date(iso), { addSuffix: true })
}

// ── Status chip ───────────────────────────────────────────────────────────────
function StatusChip({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
      active
        ? 'bg-green-50 dark:bg-green-950 text-green-600 dark:text-green-400'
        : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-green-500' : 'bg-gray-400'}`} />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

// ── Run result chip ───────────────────────────────────────────────────────────
function RunChip({ status }: { status?: string | null }) {
  if (!status) return <span className={`text-xs ${C.muted}`}>Never run</span>
  const s = status.toLowerCase()
  const cfg =
    s === 'success' || s === 'succeeded'
      ? { cls: 'bg-green-50 dark:bg-green-950 text-green-600 dark:text-green-400', label: 'Succeeded' }
      : s === 'failed'
      ? { cls: 'bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400', label: 'Failed' }
      : s === 'running'
      ? { cls: 'bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400', label: 'Running' }
      : { cls: 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400', label: status }
  return (
    <span className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

// ── Run strip — 7 colored 10×10px squares ────────────────────────────────────
function RunStrip({ last }: { last?: Workflow['last_execution'] }) {
  const s = last?.status?.toLowerCase() ?? ''
  const lastColor =
    s === 'success' || s === 'succeeded' ? 'bg-green-500' :
    s === 'failed' ? 'bg-red-500' :
    s === 'running' ? 'bg-amber-400' : ''

  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="w-2.5 h-2.5 rounded-sm bg-gray-200 dark:bg-gray-700" />
      ))}
      <div className={`w-2.5 h-2.5 rounded-sm ${lastColor || 'bg-gray-200 dark:bg-gray-700'}`} />
    </div>
  )
}

// ── More menu ─────────────────────────────────────────────────────────────────
function MoreMenu({ w, onRename, onTemplate, onClone, onExport, onToggle, onDelete, canEdit, canDelete }: {
  w: Workflow
  onRename: () => void
  onTemplate: () => void
  onClone: () => void
  onExport: () => void
  onToggle: () => void
  onDelete: () => void
  canEdit: boolean
  canDelete: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const item = (label: string, icon: React.ReactNode, action: () => void, danger = false, disabled = false) => (
    <button
      onClick={e => { e.stopPropagation(); action(); setOpen(false) }}
      disabled={disabled}
      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed
        ${danger
          ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950'
          : `${C.muted} hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-100`
        }`}
    >{icon} {label}</button>
  )

  return (
    <div ref={ref} className="relative" onClick={e => e.stopPropagation()}>
      <button
        onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
        className={`p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 ${C.muted} transition-colors`}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div className={`absolute right-0 mt-1 w-48 rounded-xl shadow-xl z-50 ${C.surface} ${C.border} py-1 overflow-hidden`}>
          {item('Rename', <Pencil className="w-3.5 h-3.5" />, onRename, false, !canEdit)}
          {item('Duplicate', <Copy className="w-3.5 h-3.5" />, onClone)}
          {item(w.is_template ? 'Remove template' : 'Save as template', <Bookmark className="w-3.5 h-3.5" />, onTemplate, false, !canEdit)}
          {item('Export JSON', <Download className="w-3.5 h-3.5" />, onExport)}
          {item(w.is_active ? 'Deactivate' : 'Activate',
            w.is_active ? <StopCircle className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />,
            onToggle, false, !canEdit)}
          <div className="h-px bg-gray-200 dark:bg-gray-700 my-1" />
          {item('Delete', <Trash2 className="w-3.5 h-3.5" />, onDelete, true, !canDelete)}
        </div>
      )}
    </div>
  )
}

// ── Confirm dialog ────────────────────────────────────────────────────────────
function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel, danger }: {
  title: string; message: string; confirmLabel: string
  onConfirm: () => void; onCancel: () => void; danger?: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/20" onClick={onCancel} />
      <div className={`relative ${C.surface} rounded-xl shadow-2xl ${C.border} w-full max-w-sm mx-4 p-6`}>
        <div className="flex items-start gap-3 mb-4">
          {danger && <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />}
          <div>
            <h3 className={`text-sm font-semibold ${C.text} mb-1`}>{title}</h3>
            <p className={`text-sm ${C.muted}`}>{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className={`text-xs font-medium px-3 py-1.5 rounded-lg border ${C.border} ${C.muted} hover:bg-gray-50 dark:hover:bg-gray-800`}>Cancel</button>
          <button onClick={onConfirm} className={`text-xs font-semibold px-3 py-1.5 rounded-lg ${danger ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}

// ── Import preview modal ──────────────────────────────────────────────────────
function ImportModal({ data, onConfirm, onCancel }: { data: Record<string, unknown>; onConfirm: () => void; onCancel: () => void }) {
  const name = typeof data.name === 'string' ? data.name : '(unnamed)'
  const def = data.definition as { nodes?: unknown[]; edges?: unknown[] } | undefined
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/20" onClick={onCancel} />
      <div className={`relative ${C.surface} rounded-xl shadow-2xl ${C.border} w-full max-w-sm mx-4 p-6`}>
        <h3 className={`text-sm font-semibold ${C.text} mb-3`}>Import pipeline</h3>
        <div className={`rounded-lg ${C.raised} px-4 py-3 mb-4 space-y-1.5`}>
          <p className="text-sm"><span className={`font-medium ${C.text}`}>Name:</span> <span className={C.muted}>{name}</span></p>
          {def && <p className="text-sm"><span className={`font-medium ${C.text}`}>Steps:</span> <span className={C.muted}>{def.nodes?.length ?? 0} nodes, {def.edges?.length ?? 0} edges</span></p>}
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className={`text-xs font-medium px-3 py-1.5 rounded-lg border ${C.border} ${C.muted}`}>Cancel</button>
          <button onClick={onConfirm} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white">Import</button>
        </div>
      </div>
    </div>
  )
}

export function Workflows() {
  const navigate = useNavigate()
  const canEdit   = useHasPermission('workflows', 'edit')
  const canDelete = useHasPermission('workflows', 'delete')

  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterState, setFilterState] = useState<'all' | 'active' | 'inactive'>('all')
  const [filterResult, setFilterResult] = useState<'all' | 'succeeded' | 'failed' | 'running'>('all')

  const [runningIds, setRunningIds]   = useState<Set<number>>(new Set())
  const [togglingIds, setTogglingIds] = useState<Set<number>>(new Set())

  const [cloneModal, setCloneModal]   = useState<{ id: number; name: string } | null>(null)
  const [cloneName, setCloneName]     = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState<Workflow | null>(null)
  const [importPreview, setImportPreview] = useState<{ data: Record<string, unknown> } | null>(null)
  const [importError, setImportError] = useState('')

  const [renamingId, setRenamingId]   = useState<number | null>(null)
  const [renameValue, setRenameValue] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const w = await workflowsApi.list({ size: 200 })
    setWorkflows(w.items)
    setLoading(false)
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const filtered = workflows.filter(w => {
    if (search && !w.name.toLowerCase().includes(search.toLowerCase())) return false
    if (filterState === 'active' && !w.is_active) return false
    if (filterState === 'inactive' && w.is_active) return false
    if (filterResult !== 'all') {
      const s = w.last_execution?.status?.toLowerCase() ?? ''
      if (filterResult === 'succeeded' && s !== 'success' && s !== 'succeeded') return false
      if (filterResult === 'failed' && s !== 'failed') return false
      if (filterResult === 'running' && s !== 'running') return false
    }
    return true
  })

  const handleRun = async (w: Workflow) => {
    setRunningIds(s => new Set(s).add(w.id))
    try { await workflowsApi.run(w.id); await fetchData() }
    catch (err: unknown) { alert((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Failed') }
    finally { setRunningIds(s => { const n = new Set(s); n.delete(w.id); return n }) }
  }

  const handleAbort = async (w: Workflow) => {
    const execId = w.last_execution?.id; if (!execId) return
    setRunningIds(s => new Set(s).add(w.id))
    try { await workflowsApi.cancelExecution(execId); await fetchData() }
    finally { setRunningIds(s => { const n = new Set(s); n.delete(w.id); return n }) }
  }

  const handleToggle = async (w: Workflow) => {
    setTogglingIds(s => new Set(s).add(w.id))
    try { await (w.is_active ? workflowsApi.disable(w.id) : workflowsApi.enable(w.id)); await fetchData() }
    finally { setTogglingIds(s => { const n = new Set(s); n.delete(w.id); return n }) }
  }

  const handleDelete = async (w: Workflow) => {
    await workflowsApi.delete(w.id)
    setDeleteConfirm(null)
    await fetchData()
  }

  const handleTemplate = async (w: Workflow) => {
    await (w.is_template ? workflowsApi.unmarkTemplate(w.id) : workflowsApi.saveAsTemplate(w.id))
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
    const a = document.createElement('a'); a.href = url; a.download = `${w.name.replace(/\s+/g, '_')}.json`; a.click()
    URL.revokeObjectURL(url)
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setImportError('')
    try {
      const text = await file.text()
      const payload = JSON.parse(text)
      if (!payload.name || !payload.definition) { setImportError('Invalid file — missing name or definition'); return }
      setImportPreview({ data: payload })
    } catch { setImportError('Invalid JSON file') }
    e.target.value = ''
  }

  const doImport = async () => {
    if (!importPreview) return
    await workflowsApi.importWorkflow(importPreview.data)
    setImportPreview(null)
    await fetchData()
  }

  const handleRenameSubmit = async () => {
    if (!renamingId || !renameValue.trim()) { setRenamingId(null); return }
    await workflowsApi.update(renamingId, { name: renameValue.trim() })
    setRenamingId(null)
    await fetchData()
  }

  const FilterBtn = ({ label, value, current, onClick }: { label: string; value: string; current: string; onClick: () => void }) => (
    <button
      onClick={onClick}
      className={`text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors ${
        current === value
          ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950'
          : `${C.border} ${C.muted} hover:bg-gray-50 dark:hover:bg-gray-800`
      }`}
    >{label}</button>
  )

  return (
    <div className="space-y-5">
      {/* ── Page header ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className={`text-[28px] font-[600] ${C.text}`}>Pipelines</h1>
        <div className="flex items-center gap-2">
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleFileSelect} />
          <button onClick={() => fileInputRef.current?.click()} className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border ${C.border} ${C.muted} hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors`}>
            <Upload className="w-3.5 h-3.5" /> Import
          </button>
          {importError && <span className="text-xs text-red-500">{importError}</span>}
          <button
            onClick={() => window.open('/workflows/new', '_blank', 'noopener')}
            disabled={!canEdit}
            className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" /> New pipeline
          </button>
        </div>
      </div>

      {/* ── Filters ── */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${C.border} ${C.surface}`}>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search pipelines…"
            className={`text-sm bg-transparent outline-none ${C.text} placeholder:text-gray-400 w-44`}
          />
          {search && <button onClick={() => setSearch('')}><X className="w-3.5 h-3.5 text-gray-400" /></button>}
        </div>
        <div className={`flex items-center gap-1 px-2 py-1 rounded-lg border ${C.border}`}>
          <span className={`text-xs ${C.muted} mr-1`}>Status:</span>
          {(['all', 'active', 'inactive'] as const).map(v => (
            <FilterBtn key={v} label={v === 'all' ? 'All' : v === 'active' ? 'Active' : 'Inactive'} value={v} current={filterState} onClick={() => setFilterState(v)} />
          ))}
        </div>
        <div className={`flex items-center gap-1 px-2 py-1 rounded-lg border ${C.border}`}>
          <span className={`text-xs ${C.muted} mr-1`}>Last run:</span>
          {(['all', 'succeeded', 'failed', 'running'] as const).map(v => (
            <FilterBtn key={v} label={v === 'all' ? 'All' : v[0].toUpperCase() + v.slice(1)} value={v} current={filterResult} onClick={() => setFilterResult(v)} />
          ))}
        </div>
      </div>

      {/* ── Content ── */}
      {loading ? (
        <div className={`${C.surface} rounded-xl ${C.border} animate-pulse h-40`} />
      ) : filtered.length === 0 ? (
        <div className={`flex flex-col items-center justify-center py-20 ${C.surface} rounded-xl ${C.border}`}>
          <p className={`text-sm font-semibold ${C.text} mb-1`}>
            No pipelines {search || filterState !== 'all' || filterResult !== 'all' ? 'match your filters' : 'yet'}
          </p>
          {!search && filterState === 'all' && filterResult === 'all' && (
            <button onClick={() => window.open('/workflows/new', '_blank', 'noopener')} disabled={!canEdit}
              className="mt-4 flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40">
              <Plus className="w-3.5 h-3.5" /> New pipeline
            </button>
          )}
        </div>
      ) : (
        <div className={`${C.surface} rounded-xl ${C.border} overflow-hidden`}>
          <table className="w-full text-sm">
            <thead>
              <tr className={`border-b ${C.border} bg-gray-50 dark:bg-gray-800`}>
                {['Name', 'Status', 'Last 7 runs', 'Last run', 'Tasks', 'Actions'].map(h => (
                  <th key={h} className={`text-left px-5 py-2.5 text-xs font-semibold uppercase tracking-wide ${C.muted} first:pl-5`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {filtered.map(w => (
                <tr key={w.id} className="hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium ${C.text}`}>{w.name}</span>
                      {w.is_template && <Bookmark className="w-3 h-3 text-amber-500" />}
                    </div>
                  </td>
                  <td className="px-5 py-3.5"><StatusChip active={w.is_active} /></td>
                  <td className="px-5 py-3.5"><RunStrip last={w.last_execution} /></td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <RunChip status={w.last_execution?.status} />
                      {w.last_execution?.started_at && (
                        <span className={`text-xs ${C.muted}`} title={w.last_execution.started_at}>{relTime(w.last_execution.started_at)}</span>
                      )}
                    </div>
                  </td>
                  <td className={`px-5 py-3.5 text-sm tabular-nums ${C.muted}`}>{w.definition.nodes.length}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => window.open(`/workflows/${w.id}/edit`, '_blank', 'noopener')}
                        className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${C.border} ${C.muted} hover:bg-gray-50 dark:hover:bg-gray-800`}>
                        Open
                      </button>
                      <MoreMenu w={w}
                        onRename={() => { setRenamingId(w.id); setRenameValue(w.name) }}
                        onTemplate={() => handleTemplate(w)} onClone={() => handleClone(w)}
                        onExport={() => handleExport(w)} onToggle={() => handleToggle(w)}
                        onDelete={() => setDeleteConfirm(w)} canEdit={canEdit} canDelete={canDelete} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Modals ── */}
      {cloneModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/20" onClick={() => setCloneModal(null)} />
          <div className={`relative ${C.surface} rounded-xl shadow-2xl ${C.border} w-full max-w-sm mx-4 p-6`}>
            <div className="flex items-center justify-between mb-4">
              <h3 className={`text-sm font-semibold ${C.text}`}>Duplicate "{cloneModal.name}"</h3>
              <button onClick={() => setCloneModal(null)}><X className={`w-4 h-4 ${C.muted}`} /></button>
            </div>
            <input autoFocus value={cloneName} onChange={e => setCloneName(e.target.value)}
              placeholder="New pipeline name"
              onKeyDown={e => e.key === 'Enter' && doClone()}
              className={`w-full text-sm border ${C.border} rounded-lg px-3 py-2 mb-4 outline-none focus:border-indigo-500 ${C.surface} ${C.text}`} />
            <div className="flex justify-end gap-2">
              <button onClick={() => setCloneModal(null)} className={`text-xs px-3 py-1.5 rounded-lg border ${C.border} ${C.muted}`}>Cancel</button>
              <button onClick={doClone} disabled={!cloneName.trim()}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40">
                Duplicate
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <ConfirmDialog
          title={`Delete "${deleteConfirm.name}"?`}
          message="This will permanently delete the pipeline and all its run history."
          confirmLabel="Delete"
          danger
          onConfirm={() => handleDelete(deleteConfirm)}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}

      {importPreview && (
        <ImportModal data={importPreview.data} onConfirm={doImport} onCancel={() => setImportPreview(null)} />
      )}
    </div>
  )
}
