import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { workflowsApi } from '../api/workflows'
import { useHasPermission } from '../hooks/usePermissions'
import type { Workflow } from '../types'
import {
  Plus, Play, Trash2, ExternalLink, Loader2,
  Bookmark, Copy, Download, Upload, X, LayoutGrid,
  List, MoreHorizontal, Pencil, StopCircle, Check,
  BookmarkCheck, AlertTriangle, ChevronDown,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

// ── Tokens ───────────────────────────────────────────────────────────────────
const C = {
  surface:  'bg-white dark:bg-[#0E1422]',
  raised:   'bg-[#EDF1F8] dark:bg-[#151D30]',
  border:   'border border-[#D5DCEA] dark:border-[#25304A]',
  text:     'text-[#0F1729] dark:text-[#EAF0FF]',
  muted:    'text-[#47536B] dark:text-[#9AA8C7]',
  success:  'text-[#166F38] dark:text-[#4ADE80]',
  failed:   'text-[#B81C34] dark:text-[#FF6B7A]',
}

function relTime(iso?: string | null) {
  if (!iso) return null
  return formatDistanceToNow(new Date(iso), { addSuffix: true })
}

// ── Status chip ───────────────────────────────────────────────────────────────
function StatusChip({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${active ? 'bg-[#D1FAE5] dark:bg-[#166F38]/20 text-[#166F38] dark:text-[#4ADE80]' : 'bg-[#EDF1F8] dark:bg-[#25304A] text-[#47536B] dark:text-[#9AA8C7]'}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-[#4ADE80]' : 'bg-[#9AA8C7]'}`} />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

// ── Run result chip ───────────────────────────────────────────────────────────
function RunChip({ status }: { status?: string | null }) {
  if (!status) return <span className={`text-xs ${C.muted}`}>Never run</span>
  const s = status.toLowerCase()
  const cfg =
    s === 'success' || s === 'succeeded' ? { bg: 'bg-[#D1FAE5] dark:bg-[#166F38]/20', text: 'text-[#166F38] dark:text-[#4ADE80]', label: 'Succeeded' } :
    s === 'failed'                        ? { bg: 'bg-[#FFE4E6] dark:bg-[#B81C34]/20', text: 'text-[#B81C34] dark:text-[#FF6B7A]', label: 'Failed' } :
    s === 'running'                       ? { bg: 'bg-[#FEF3C7] dark:bg-[#8A5300]/20', text: 'text-[#8A5300] dark:text-[#FBBF24]', label: 'Running' } :
    { bg: 'bg-[#EDF1F8] dark:bg-[#25304A]', text: 'text-[#47536B] dark:text-[#9AA8C7]', label: status }
  return <span className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.text}`}>{cfg.label}</span>
}

// ── Run strip (20 bars) ───────────────────────────────────────────────────────
function RunStrip({ last }: { last?: Workflow['last_execution'] }) {
  if (!last) return (
    <div className="flex items-end gap-0.5 h-4">
      {Array.from({length: 10}).map((_, i) => (
        <div key={i} className="w-1.5 h-2 rounded-sm bg-[#D5DCEA] dark:bg-[#25304A]" />
      ))}
    </div>
  )
  const s = last.status?.toLowerCase() ?? ''
  const col =
    s === 'success' || s === 'succeeded' ? 'bg-[#4ADE80]' :
    s === 'failed' ? 'bg-[#FF6B7A]' :
    s === 'running' ? 'bg-[#FBBF24]' : 'bg-[#9AA8C7]'
  return (
    <div className="flex items-end gap-0.5 h-4">
      {Array.from({length: 9}).map((_, i) => (
        <div key={i} className="w-1.5 h-2 rounded-sm bg-[#D5DCEA] dark:bg-[#25304A]" />
      ))}
      <div className={`w-1.5 h-4 rounded-sm ${col}`} />
    </div>
  )
}

// ── Mini DAG SVG ──────────────────────────────────────────────────────────────
function MiniDAG({ nodeCount }: { nodeCount: number }) {
  const n = Math.min(Math.max(nodeCount, 1), 5)
  const w = 80, h = 32, r = 6
  const xs = Array.from({length: n}, (_, i) => (i + 0.5) * (w / n))
  const y = h / 2
  return (
    <svg width={w} height={h} className="flex-shrink-0">
      {xs.slice(0, -1).map((x, i) => (
        <line key={i} x1={x + r} y1={y} x2={xs[i+1] - r} y2={y} stroke="#D5DCEA" strokeWidth={1.5} className="dark:stroke-[#25304A]" />
      ))}
      {xs.map((x, i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#EDF1F8" stroke="#D5DCEA" strokeWidth={1.5} className="dark:fill-[#151D30] dark:stroke-[#25304A]" />
      ))}
    </svg>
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
        ${danger ? 'text-[#B81C34] dark:text-[#FF6B7A] hover:bg-[#FFE4E6] dark:hover:bg-[#B81C34]/10' : `${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] hover:text-[#0F1729] dark:hover:text-[#EAF0FF]`}`}
    >{icon} {label}</button>
  )

  return (
    <div ref={ref} className="relative" onClick={e => e.stopPropagation()}>
      <button
        onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
        className={`p-1.5 rounded-lg hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] ${C.muted} transition-colors`}
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div className={`absolute right-0 mt-1 w-48 rounded-[14px] shadow-xl z-50 ${C.surface} ${C.border} py-1 overflow-hidden`}>
          {item('Rename', <Pencil className="w-3.5 h-3.5" />, onRename, false, !canEdit)}
          {item('Duplicate', <Copy className="w-3.5 h-3.5" />, onClone)}
          {item(w.is_template ? 'Remove template' : 'Save as template', <Bookmark className="w-3.5 h-3.5" />, onTemplate, false, !canEdit)}
          {item('Export JSON', <Download className="w-3.5 h-3.5" />, onExport)}
          {item(w.is_active ? 'Deactivate' : 'Activate', w.is_active ? <StopCircle className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />, onToggle, false, !canEdit)}
          <div className="h-px bg-[#D5DCEA] dark:bg-[#25304A] my-1" />
          {item('Delete', <Trash2 className="w-3.5 h-3.5" />, onDelete, true, !canDelete)}
        </div>
      )}
    </div>
  )
}

// ── Skeleton ──────────────────────────────────────────────────────────────────
function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[14px] p-5 animate-pulse">
      <div className="flex justify-between mb-3">
        <div className="h-4 bg-[#EDF1F8] dark:bg-[#151D30] rounded w-32" />
        <div className="h-5 bg-[#EDF1F8] dark:bg-[#151D30] rounded-full w-14" />
      </div>
      <div className="h-8 bg-[#EDF1F8] dark:bg-[#151D30] rounded mb-3" />
      <div className="h-3 bg-[#EDF1F8] dark:bg-[#151D30] rounded w-20 mb-4" />
      <div className="flex gap-2">
        <div className="h-7 bg-[#EDF1F8] dark:bg-[#151D30] rounded-lg w-16" />
        <div className="h-7 bg-[#EDF1F8] dark:bg-[#151D30] rounded-lg w-16" />
      </div>
    </div>
  )
}

// ── Workflow card ─────────────────────────────────────────────────────────────
function WorkflowCard({
  w, running, toggling, renaming,
  onRun, onAbort, onToggle, onDelete, onTemplate, onClone, onExport,
  onRenameStart, onRenameSubmit, onRenameCancel, renameValue, setRenameValue,
  canEdit, canDelete,
}: {
  w: Workflow; running: boolean; toggling: boolean; renaming: boolean
  onRun: () => void; onAbort: () => void; onToggle: () => void
  onDelete: () => void; onTemplate: () => void; onClone: () => void; onExport: () => void
  onRenameStart: () => void; onRenameSubmit: () => void; onRenameCancel: () => void
  renameValue: string; setRenameValue: (v: string) => void
  canEdit: boolean; canDelete: boolean
}) {
  const navigate = useNavigate()
  const isRunning = w.last_execution && ['running', 'pending'].includes(w.last_execution.status)

  return (
    <div className={`group ${C.surface} rounded-[14px] ${C.border} p-5 flex flex-col gap-3 hover:shadow-md transition-shadow`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          {renaming ? (
            <input
              autoFocus
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') onRenameSubmit(); if (e.key === 'Escape') onRenameCancel() }}
              onBlur={onRenameCancel}
              className={`w-full text-sm font-semibold px-2 py-1 rounded-lg border border-[#0F6E66] dark:border-[#5EEAD4] outline-none ${C.surface} ${C.text}`}
              onClick={e => e.stopPropagation()}
            />
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-sm font-semibold ${C.text} truncate`}>{w.name}</span>
              {w.is_template && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-[#8A5300]/20 text-[#8A5300] dark:text-[#FBBF24]">
                  <BookmarkCheck className="w-2.5 h-2.5" /> Template
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <StatusChip active={w.is_active} />
          <MoreMenu w={w} onRename={onRenameStart} onTemplate={onTemplate} onClone={onClone} onExport={onExport} onToggle={onToggle} onDelete={onDelete} canEdit={canEdit} canDelete={canDelete} />
        </div>
      </div>

      {/* Mini DAG */}
      <div className="flex items-center gap-3">
        <MiniDAG nodeCount={w.definition.nodes.length} />
        <span className={`text-xs ${C.muted}`}>{w.definition.nodes.length} step{w.definition.nodes.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Run strip + last result */}
      <div className="flex items-center gap-3">
        <RunStrip last={w.last_execution} />
        <RunChip status={w.last_execution?.status} />
        {w.last_execution?.started_at && (
          <span className={`text-[11px] ${C.muted} ml-auto`} title={w.last_execution.started_at}>
            {relTime(w.last_execution.started_at)}
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 mt-auto pt-1">
        {isRunning ? (
          <button
            onClick={onAbort}
            disabled={running || !canEdit}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold py-1.5 rounded-lg bg-[#FEF3C7] dark:bg-[#8A5300]/20 text-[#8A5300] dark:text-[#FBBF24] hover:opacity-80 transition-opacity disabled:opacity-40"
          >
            {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <StopCircle className="w-3 h-3" />} Abort
          </button>
        ) : w.is_active ? (
          <button
            onClick={onRun}
            disabled={running || !canEdit}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold py-1.5 rounded-lg bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] hover:opacity-80 transition-opacity disabled:opacity-40"
          >
            {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Run
          </button>
        ) : (
          <button
            onClick={onToggle}
            disabled={toggling || !canEdit}
            className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold py-1.5 rounded-lg border border-[#0F6E66] dark:border-[#5EEAD4] text-[#0F6E66] dark:text-[#5EEAD4] hover:bg-[#0F6E66]/5 dark:hover:bg-[#5EEAD4]/10 transition-colors disabled:opacity-40"
          >
            {toggling ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Activate
          </button>
        )}
        <button
          onClick={() => window.open(`/workflows/${w.id}/edit`, '_blank', 'noopener')}
          className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border ${C.border} ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors`}
        >
          <ExternalLink className="w-3 h-3" /> Open
        </button>
      </div>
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
      <div className={`relative ${C.surface} rounded-[14px] shadow-2xl ${C.border} w-full max-w-sm mx-4 p-6`}>
        <div className="flex items-start gap-3 mb-4">
          {danger && <AlertTriangle className="w-5 h-5 text-[#B81C34] dark:text-[#FF6B7A] flex-shrink-0 mt-0.5" />}
          <div>
            <h3 className={`text-sm font-semibold ${C.text} mb-1`}>{title}</h3>
            <p className={`text-sm ${C.muted}`}>{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className={`text-xs font-medium px-3 py-1.5 rounded-lg border ${C.border} ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]`}>Cancel</button>
          <button onClick={onConfirm} className={`text-xs font-semibold px-3 py-1.5 rounded-lg ${danger ? 'bg-[#B81C34] hover:bg-[#B81C34]/90 text-white' : 'bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] hover:opacity-80'}`}>{confirmLabel}</button>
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
      <div className={`relative ${C.surface} rounded-[14px] shadow-2xl ${C.border} w-full max-w-sm mx-4 p-6`}>
        <h3 className={`text-sm font-semibold ${C.text} mb-3`}>Import workflow</h3>
        <div className={`rounded-lg ${C.raised} px-4 py-3 mb-4 space-y-1.5`}>
          <p className="text-sm"><span className={`font-medium ${C.text}`}>Name:</span> <span className={C.muted}>{name}</span></p>
          {def && <p className="text-sm"><span className={`font-medium ${C.text}`}>Steps:</span> <span className={C.muted}>{def.nodes?.length ?? 0} nodes, {def.edges?.length ?? 0} edges</span></p>}
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className={`text-xs font-medium px-3 py-1.5 rounded-lg border ${C.border} ${C.muted}`}>Cancel</button>
          <button onClick={onConfirm} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] hover:opacity-80">Import</button>
        </div>
      </div>
    </div>
  )
}

type ViewMode = 'cards' | 'table'

export function Workflows() {
  const navigate = useNavigate()
  const canEdit   = useHasPermission('workflows', 'edit')
  const canDelete = useHasPermission('workflows', 'delete')

  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<ViewMode>('cards')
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
      if (!payload.name || !payload.definition) { setImportError('Invalid workflow file — missing name or definition'); return }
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
      className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${current === value ? 'border-[#0F6E66] dark:border-[#5EEAD4] text-[#0F6E66] dark:text-[#5EEAD4] bg-[#0F6E66]/5 dark:bg-[#5EEAD4]/10' : `${C.border} ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]`}`}
    >{label}</button>
  )

  return (
    <div className="space-y-5">
      {/* ── Page header ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className={`text-[28px] font-[600] ${C.text}`}>Flows</h1>
        <div className="flex items-center gap-2">
          {/* View toggle */}
          <div className={`flex items-center rounded-lg border ${C.border} overflow-hidden`}>
            <button onClick={() => setView('cards')} className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${view === 'cards' ? 'bg-[#EDF1F8] dark:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF]' : C.muted}`}>
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
            <button onClick={() => setView('table')} className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border-l ${C.border} transition-colors ${view === 'table' ? 'bg-[#EDF1F8] dark:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF]' : C.muted}`}>
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleFileSelect} />
          <button onClick={() => fileInputRef.current?.click()} className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border ${C.border} ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors`}>
            <Upload className="w-3.5 h-3.5" /> Import
          </button>
          {importError && <span className="text-xs text-[#B81C34] dark:text-[#FF6B7A]">{importError}</span>}
          <button
            onClick={() => window.open('/workflows/new', '_blank', 'noopener')}
            disabled={!canEdit}
            className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] hover:opacity-80 transition-opacity disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" /> New flow
          </button>
        </div>
      </div>

      {/* ── Filters ── */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${C.border} bg-white dark:bg-[#0E1422]`}>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search flows…"
            className={`text-sm bg-transparent outline-none ${C.text} placeholder:text-[#9AA8C7] w-40`}
          />
          {search && <button onClick={() => setSearch('')}><X className="w-3.5 h-3.5 text-[#9AA8C7]" /></button>}
        </div>
        <div className={`flex items-center gap-1 px-2 py-1 rounded-lg border ${C.border}`}>
          <span className={`text-xs ${C.muted} mr-1`}>State:</span>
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
        view === 'cards' ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {[1,2,3].map(i => <SkeletonCard key={i} />)}
          </div>
        ) : (
          <div className={`${C.surface} rounded-[14px] ${C.border} animate-pulse h-40`} />
        )
      ) : filtered.length === 0 ? (
        <div className={`flex flex-col items-center justify-center py-20 ${C.surface} rounded-[14px] ${C.border}`}>
          <p className={`text-sm font-semibold ${C.text} mb-1`}>No flows {search || filterState !== 'all' || filterResult !== 'all' ? 'match your filters' : 'yet'}</p>
          {!search && filterState === 'all' && filterResult === 'all' && (
            <button onClick={() => window.open('/workflows/new', '_blank', 'noopener')} disabled={!canEdit} className="mt-4 flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] hover:opacity-80 transition-opacity disabled:opacity-40">
              <Plus className="w-3.5 h-3.5" /> New flow
            </button>
          )}
        </div>
      ) : view === 'cards' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filtered.map(w => (
            <WorkflowCard
              key={w.id}
              w={w}
              running={runningIds.has(w.id)}
              toggling={togglingIds.has(w.id)}
              renaming={renamingId === w.id}
              renameValue={renamingId === w.id ? renameValue : w.name}
              setRenameValue={setRenameValue}
              onRun={() => handleRun(w)}
              onAbort={() => handleAbort(w)}
              onToggle={() => handleToggle(w)}
              onDelete={() => setDeleteConfirm(w)}
              onTemplate={() => handleTemplate(w)}
              onClone={() => handleClone(w)}
              onExport={() => handleExport(w)}
              onRenameStart={() => { setRenamingId(w.id); setRenameValue(w.name) }}
              onRenameSubmit={handleRenameSubmit}
              onRenameCancel={() => setRenamingId(null)}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          ))}
        </div>
      ) : (
        /* ── Table view ── */
        <div className={`${C.surface} rounded-[14px] ${C.border} overflow-hidden`}>
          <table className="w-full text-sm">
            <thead>
              <tr className={`border-b ${C.border} bg-[#EDF1F8] dark:bg-[#151D30]`}>
                {['Name', 'Status', 'Last 20', 'Last run', 'Steps', 'Actions'].map(h => (
                  <th key={h} className={`text-left px-5 py-2.5 text-xs font-semibold uppercase tracking-wide ${C.muted} first:pl-5`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className={`divide-y divide-[#D5DCEA] dark:divide-[#25304A]`}>
              {filtered.map(w => (
                <tr key={w.id} className="hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium ${C.text}`}>{w.name}</span>
                      {w.is_template && <Bookmark className="w-3 h-3 text-[#FBBF24]" />}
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
                      <button onClick={() => window.open(`/workflows/${w.id}/edit`, '_blank', 'noopener')} className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${C.border} ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]`}>Open</button>
                      <MoreMenu w={w} onRename={() => { setRenamingId(w.id); setRenameValue(w.name) }} onTemplate={() => handleTemplate(w)} onClone={() => handleClone(w)} onExport={() => handleExport(w)} onToggle={() => handleToggle(w)} onDelete={() => setDeleteConfirm(w)} canEdit={canEdit} canDelete={canDelete} />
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
          <div className={`relative ${C.surface} rounded-[14px] shadow-2xl ${C.border} w-full max-w-sm mx-4 p-6`}>
            <div className="flex items-center justify-between mb-4">
              <h3 className={`text-sm font-semibold ${C.text}`}>Duplicate "{cloneModal.name}"</h3>
              <button onClick={() => setCloneModal(null)}><X className={`w-4 h-4 ${C.muted}`} /></button>
            </div>
            <input autoFocus value={cloneName} onChange={e => setCloneName(e.target.value)} placeholder="New flow name" onKeyDown={e => e.key === 'Enter' && doClone()} className={`w-full text-sm border ${C.border} rounded-lg px-3 py-2 mb-4 outline-none focus:border-[#0F6E66] dark:focus:border-[#5EEAD4] ${C.surface} ${C.text}`} />
            <div className="flex justify-end gap-2">
              <button onClick={() => setCloneModal(null)} className={`text-xs px-3 py-1.5 rounded-lg border ${C.border} ${C.muted}`}>Cancel</button>
              <button onClick={doClone} disabled={!cloneName.trim()} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] disabled:opacity-40">Duplicate</button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <ConfirmDialog
          title={`Delete "${deleteConfirm.name}"?`}
          message="This will permanently delete the flow and all its run history."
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
