import React, { useCallback, useEffect, useRef, useState } from 'react'
import { jobsApi } from '../api/jobs'
import { useHasPermission } from '../hooks/usePermissions'
import type { Job } from '../types'
import {
  Plus, Trash2, Loader2, MoreHorizontal, Pencil, X,
  Play, AlertTriangle, Clock, Hash,
} from 'lucide-react'

// ── Design tokens (Option A — Focused & Calm) ─────────────────────────────────
const C = {
  surface:  'bg-white dark:bg-gray-900',
  raised:   'bg-gray-50 dark:bg-gray-800',
  border:   'border border-gray-200 dark:border-gray-700',
  text:     'text-gray-900 dark:text-gray-100',
  muted:    'text-gray-500 dark:text-gray-400',
  accent:   'bg-indigo-600 hover:bg-indigo-700 text-white',
  accentText: 'text-indigo-600 dark:text-indigo-400',
}

function relTime(iso?: string | null) {
  if (!iso) return null
  const ms = Date.now() - new Date(iso).getTime()
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

// ── Status chip ───────────────────────────────────────────────────────────────
function StatusChip({ status }: { status?: string | null }) {
  if (!status) return null
  const s = status.toLowerCase()
  const cfg =
    s === 'active' ? { cls: 'bg-green-50 dark:bg-green-950 text-green-600 dark:text-green-400', label: 'Active' }
    : s === 'running' ? { cls: 'bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400', label: 'Running' }
    : s === 'failed' ? { cls: 'bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400', label: 'Failed' }
    : s === 'succeeded' || s === 'success' ? { cls: 'bg-green-50 dark:bg-green-950 text-green-600 dark:text-green-400', label: 'Succeeded' }
    : s === 'disabled' ? { cls: 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400', label: 'Disabled' }
    : s === 'pending' ? { cls: 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400', label: 'Pending' }
    : { cls: 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400', label: status }
  return (
    <span className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

// ── Run strip — 7 colored 10×10px squares ────────────────────────────────────
function RunStrip({ executions }: { executions?: Array<{ status: string }> }) {
  const slots = Array.from({ length: 7 }, (_, i) => executions?.[executions.length - 7 + i])
  const color = (s?: string) => {
    if (!s) return 'bg-gray-200 dark:bg-gray-700'
    const l = s.toLowerCase()
    if (l === 'success' || l === 'succeeded') return 'bg-green-500'
    if (l === 'failed') return 'bg-red-500'
    if (l === 'running') return 'bg-amber-400'
    if (l === 'pending') return 'bg-blue-400'
    return 'bg-gray-200 dark:bg-gray-700'
  }
  return (
    <div className="flex items-center gap-1">
      {slots.map((e, i) => (
        <div key={i} className={`w-2.5 h-2.5 rounded-sm ${color(e?.status)}`} title={e?.status} />
      ))}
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
          <button onClick={onCancel} className={`text-xs font-medium px-3 py-1.5 rounded-lg border ${C.border} ${C.muted}`}>Cancel</button>
          <button onClick={onConfirm} className={`text-xs font-semibold px-3 py-1.5 rounded-lg ${danger ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}

// ── Task form drawer ──────────────────────────────────────────────────────────
function TaskDrawer({
  job, onSave, onDelete, onClose, canEdit, canDelete
}: {
  job: Job | null
  onSave: (data: Partial<Job>) => Promise<void>
  onDelete: (id: number) => void
  onClose: () => void
  canEdit: boolean
  canDelete: boolean
}) {
  const [name, setName] = useState(job?.name ?? '')
  const [scriptPath, setScriptPath] = useState(job?.script_path ?? '')
  const [timeoutVal, setTimeoutVal] = useState(String(job?.timeout ?? ''))
  const [retries, setRetries] = useState(String(job?.max_retries ?? 0))
  const [activeTab, setActiveTab] = useState<'setup' | 'history' | 'used-in'>('setup')
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)

  useEffect(() => {
    setName(job?.name ?? '')
    setScriptPath(job?.script_path ?? '')
    setTimeoutVal(String(job?.timeout ?? ''))
    setRetries(String(job?.max_retries ?? 0))
    setActiveTab('setup')
  }, [job?.id])

  const isDirty =
    name !== (job?.name ?? '') ||
    scriptPath !== (job?.script_path ?? '') ||
    timeoutVal !== String(job?.timeout ?? '') ||
    retries !== String(job?.max_retries ?? 0)

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave({
        name: name.trim(),
        script_path: scriptPath.trim(),
        timeout: timeoutVal ? Number(timeoutVal) : undefined,
        max_retries: retries ? Number(retries) : 0,
      })
    } finally { setSaving(false) }
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20" onClick={onClose} />
      <div className={`fixed right-0 top-0 h-full w-[420px] z-50 ${C.surface} border-l ${C.border} shadow-2xl flex flex-col`}>
        {/* Header */}
        <div className={`flex items-center justify-between px-5 py-4 border-b ${C.border}`}>
          <span className={`text-sm font-semibold ${C.text}`}>{job ? 'Task details' : 'New task'}</span>
          <button onClick={onClose} className={`p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 ${C.muted}`}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className={`flex border-b ${C.border}`}>
          {(['setup', 'history', 'used-in'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-xs font-semibold capitalize transition-colors ${
                activeTab === tab
                  ? 'border-b-2 border-indigo-500 text-indigo-600 dark:text-indigo-400'
                  : C.muted
              }`}
            >{tab === 'used-in' ? 'Used in' : tab}</button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'setup' && (
            <div className="space-y-4">
              <div>
                <label className={`block text-xs font-semibold ${C.muted} mb-1.5`}>Name</label>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  disabled={!canEdit}
                  placeholder="e.g. Send weekly report"
                  className={`w-full text-sm border ${C.border} rounded-lg px-3 py-2 outline-none focus:border-indigo-500 ${C.surface} ${C.text} disabled:opacity-50`}
                />
              </div>
              <div>
                <label className={`block text-xs font-semibold ${C.muted} mb-1.5`}>Script path</label>
                <input
                  value={scriptPath}
                  onChange={e => setScriptPath(e.target.value)}
                  disabled={!canEdit}
                  placeholder="/scripts/task.py"
                  className={`w-full text-sm font-mono border ${C.border} rounded-lg px-3 py-2 outline-none focus:border-indigo-500 ${C.surface} ${C.text} disabled:opacity-50`}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs font-semibold ${C.muted} mb-1.5`}>Timeout (s)</label>
                  <input
                    type="number" min={0}
                    value={timeoutVal}
                    onChange={e => setTimeoutVal(e.target.value)}
                    disabled={!canEdit}
                    placeholder="None"
                    className={`w-full text-sm border ${C.border} rounded-lg px-3 py-2 outline-none focus:border-indigo-500 ${C.surface} ${C.text} disabled:opacity-50`}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-semibold ${C.muted} mb-1.5`}>Max retries</label>
                  <input
                    type="number" min={0} max={10}
                    value={retries}
                    onChange={e => setRetries(e.target.value)}
                    disabled={!canEdit}
                    className={`w-full text-sm border ${C.border} rounded-lg px-3 py-2 outline-none focus:border-indigo-500 ${C.surface} ${C.text} disabled:opacity-50`}
                  />
                </div>
              </div>
              {job && (
                <div className={`rounded-lg ${C.raised} px-4 py-3 space-y-2`}>
                  <p className="text-xs flex items-center justify-between">
                    <span className={`font-semibold ${C.muted}`}>ID</span>
                    <span className={`font-mono ${C.text}`}>{job.id}</span>
                  </p>
                  <p className="text-xs flex items-center justify-between">
                    <span className={`font-semibold ${C.muted}`}>Created</span>
                    <span className={C.text}>{job.created_at ? relTime(job.created_at) : '—'}</span>
                  </p>
                  <p className="text-xs flex items-center justify-between">
                    <span className={`font-semibold ${C.muted}`}>Last run</span>
                    <span className={C.text}>{job.last_execution?.started_at ? relTime(job.last_execution.started_at) : 'Never'}</span>
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-2">
              {(!job?.executions || job.executions.length === 0) ? (
                <p className={`text-sm text-center py-8 ${C.muted}`}>No run history yet</p>
              ) : (
                [...job.executions].reverse().map((ex, i) => (
                  <div key={i} className={`flex items-center gap-3 px-4 py-3 rounded-xl ${C.raised}`}>
                    <StatusChip status={ex.status} />
                    <span className={`text-xs ${C.muted} ml-auto`}>{relTime(ex.started_at) ?? '—'}</span>
                    {(ex as { duration?: number }).duration != null && (
                      <span className={`text-xs ${C.muted} flex items-center gap-1`}>
                        <Clock className="w-3 h-3" /> {(ex as { duration?: number }).duration}s
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'used-in' && (
            <div className="space-y-2">
              {/* API gap: GET /jobs/{id}/workflows not implemented */}
              <div className={`flex flex-col items-center justify-center py-10 ${C.raised} rounded-xl`}>
                <Hash className={`w-6 h-6 ${C.muted} mb-2`} />
                <p className={`text-sm ${C.muted}`}>Pipeline usage lookup</p>
                <p className={`text-xs ${C.muted} mt-1`}>Not yet available</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`px-5 py-4 border-t ${C.border} flex items-center gap-2`}>
          {job && canDelete && (
            <button
              onClick={() => setDeleteConfirm(true)}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          )}
          <div className="flex-1" />
          <button onClick={onClose} className={`text-xs font-medium px-3 py-2 rounded-lg border ${C.border} ${C.muted}`}>
            Cancel
          </button>
          {canEdit && (
            <button
              onClick={handleSave}
              disabled={saving || !isDirty || !name.trim()}
              className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {job ? 'Save changes' : 'Create task'}
            </button>
          )}
        </div>
      </div>

      {deleteConfirm && job && (
        <ConfirmDialog
          title={`Delete "${job.name}"?`}
          message="This will permanently delete the task and all its run history."
          confirmLabel="Delete"
          danger
          onConfirm={() => { setDeleteConfirm(false); onDelete(job.id) }}
          onCancel={() => setDeleteConfirm(false)}
        />
      )}
    </>
  )
}

// ── More menu ─────────────────────────────────────────────────────────────────
function MoreMenu({ onEdit, onDelete, canEdit, canDelete }: {
  onEdit: () => void; onDelete: () => void
  canEdit: boolean; canDelete: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  return (
    <div ref={ref} className="relative" onClick={e => e.stopPropagation()}>
      <button onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
        className={`p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 ${C.muted}`}>
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div className={`absolute right-0 mt-1 w-36 rounded-xl shadow-xl z-50 ${C.surface} ${C.border} py-1`}>
          <button onClick={() => { onEdit(); setOpen(false) }} disabled={!canEdit}
            className={`w-full flex items-center gap-2 px-3 py-2 text-sm ${C.muted} hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40`}>
            <Pencil className="w-3.5 h-3.5" /> Edit
          </button>
          <button onClick={() => { onDelete(); setOpen(false) }} disabled={!canDelete}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 disabled:opacity-40">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      )}
    </div>
  )
}

// ── Skeleton ──────────────────────────────────────────────────────────────────
function SkeletonRow() {
  return (
    <tr className="animate-pulse border-b border-gray-200 dark:border-gray-700">
      {[1, 2, 3, 4, 5, 6].map(i => (
        <td key={i} className="px-4 py-4">
          <div className="h-3.5 bg-gray-100 dark:bg-gray-800 rounded w-24" />
        </td>
      ))}
    </tr>
  )
}

export function Jobs() {
  const canEdit   = useHasPermission('jobs', 'edit')
  const canDelete = useHasPermission('jobs', 'delete')

  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [drawerJob, setDrawerJob] = useState<Job | null>(null)
  const [showDrawer, setShowDrawer] = useState(false)
  const [runningIds, setRunningIds] = useState<Set<number>>(new Set())
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const res = await jobsApi.list({ size: 200 })
    setJobs(res.items)
    setLoading(false)
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  const filtered = jobs.filter(j =>
    !search || j.name.toLowerCase().includes(search.toLowerCase()) ||
    j.script_path?.toLowerCase().includes(search.toLowerCase())
  )

  const handleOpen = (job: Job | null) => {
    setDrawerJob(job)
    setShowDrawer(true)
  }

  const handleSave = async (data: Partial<Job>) => {
    if (drawerJob) {
      await jobsApi.update(drawerJob.id, data)
    } else {
      await jobsApi.create(data as Pick<Job, 'name' | 'script_path'>)
    }
    setShowDrawer(false)
    await fetchData()
  }

  const handleDelete = async (id: number) => {
    await jobsApi.delete(id)
    setShowDrawer(false)
    await fetchData()
  }

  const handleRun = async (job: Job) => {
    setRunningIds(s => new Set(s).add(job.id))
    try { await jobsApi.run(job.id); await fetchData() }
    catch (err: unknown) { alert((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Failed') }
    finally { setRunningIds(s => { const n = new Set(s); n.delete(job.id); return n }) }
  }

  const handleBulkDelete = async () => {
    await Promise.all([...selected].map(id => jobsApi.delete(id)))
    setSelected(new Set())
    setBulkDeleteConfirm(false)
    await fetchData()
  }

  const toggleSelect = (id: number) =>
    setSelected(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  const allChecked = filtered.length > 0 && filtered.every(j => selected.has(j.id))
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(filtered.map(j => j.id)))

  return (
    <div className="space-y-5">
      {/* ── Page header ── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className={`text-[28px] font-[600] ${C.text}`}>Tasks</h1>
        <button
          onClick={() => handleOpen(null)}
          disabled={!canEdit}
          className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" /> New task
        </button>
      </div>

      {/* ── Search ── */}
      <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${C.border} ${C.surface} w-72`}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search tasks…"
          className={`text-sm bg-transparent outline-none ${C.text} placeholder:text-gray-400 flex-1`}
        />
        {search && <button onClick={() => setSearch('')}><X className={`w-3.5 h-3.5 ${C.muted}`} /></button>}
      </div>

      {/* ── Table ── */}
      <div className={`${C.surface} rounded-xl ${C.border} overflow-hidden`}>
        <table className="w-full text-sm">
          <thead>
            <tr className={`border-b ${C.border} bg-gray-50 dark:bg-gray-800`}>
              <th className="w-10 pl-4 py-2.5">
                <input type="checkbox" checked={allChecked} onChange={toggleAll}
                  className="w-3.5 h-3.5 rounded accent-indigo-600" />
              </th>
              {['Name', 'Last 7 runs', 'Last run', 'Status', 'Actions'].map(h => (
                <th key={h} className={`text-left px-4 py-2.5 text-xs font-semibold uppercase tracking-wide ${C.muted}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
            {loading ? (
              [1, 2, 3, 4].map(i => <SkeletonRow key={i} />)
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className={`text-center py-16 text-sm ${C.muted}`}>
                  {search ? 'No tasks match your search' : 'No tasks yet — create your first task'}
                </td>
              </tr>
            ) : filtered.map(job => (
              <tr
                key={job.id}
                className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                onClick={() => handleOpen(job)}
              >
                <td className="pl-4 py-4" onClick={e => e.stopPropagation()}>
                  <input type="checkbox" checked={selected.has(job.id)} onChange={() => toggleSelect(job.id)}
                    className="w-3.5 h-3.5 rounded accent-indigo-600" />
                </td>
                <td className="px-4 py-4">
                  <div className="flex items-center gap-2">
                    <span className={`font-medium ${C.text}`}>{job.name}</span>
                    {job.script_path && (
                      <span className={`text-xs font-mono ${C.muted} hidden md:inline`}>{job.script_path}</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-4">
                  <RunStrip executions={job.executions} />
                </td>
                <td className="px-4 py-4">
                  {job.last_execution?.started_at ? (
                    <span className={`text-xs ${C.muted}`} title={job.last_execution.started_at}>{relTime(job.last_execution.started_at)}</span>
                  ) : (
                    <span className={`text-xs ${C.muted}`}>Never</span>
                  )}
                </td>
                <td className="px-4 py-4">
                  <StatusChip status={job.last_execution?.status ?? null} />
                </td>
                <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleRun(job)}
                      disabled={runningIds.has(job.id) || !canEdit}
                      className="flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg border border-indigo-500 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-colors disabled:opacity-40"
                    >
                      {runningIds.has(job.id) ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Run
                    </button>
                    <MoreMenu
                      onEdit={() => handleOpen(job)}
                      onDelete={() => handleDelete(job.id)}
                      canEdit={canEdit}
                      canDelete={canDelete}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Bulk action bar ── */}
      {selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30">
          <div className={`flex items-center gap-3 px-5 py-3 rounded-xl shadow-xl ${C.surface} ${C.border}`}>
            <span className={`text-sm font-semibold ${C.text}`}>{selected.size} selected</span>
            <button onClick={() => setSelected(new Set())} className={`text-xs ${C.muted} hover:text-gray-900 dark:hover:text-gray-100`}>Clear</button>
            <div className="w-px h-4 bg-gray-200 dark:bg-gray-700" />
            <button
              onClick={() => setBulkDeleteConfirm(true)}
              disabled={!canDelete}
              className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete {selected.size}
            </button>
          </div>
        </div>
      )}

      {/* ── Drawer ── */}
      {showDrawer && (
        <TaskDrawer
          job={drawerJob}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setShowDrawer(false)}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}

      {bulkDeleteConfirm && (
        <ConfirmDialog
          title={`Delete ${selected.size} task${selected.size !== 1 ? 's' : ''}?`}
          message="This will permanently delete the selected tasks and all their run history."
          confirmLabel="Delete all"
          danger
          onConfirm={handleBulkDelete}
          onCancel={() => setBulkDeleteConfirm(false)}
        />
      )}
    </div>
  )
}
