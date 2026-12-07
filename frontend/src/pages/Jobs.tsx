import { useEffect, useState, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { jobsApi } from '../api/jobs'
import { useHasPermission } from '../hooks/usePermissions'
import { TableSkeleton } from '../components/ui/Skeleton'
import type { Job, Execution } from '../types'
import {
  Plus, Play, Copy, Trash2, Search, Briefcase, MoreHorizontal,
  CheckCircle2, XCircle, Clock, AlertCircle, ChevronRight, X,
  Edit2, ToggleLeft, ToggleRight, History, ChevronDown,
} from 'lucide-react'

// ─── helpers ────────────────────────────────────────────────────────────────

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function StatusChip({ status }: { status: string }) {
  const map: Record<string, { icon: React.ReactNode; cls: string; label: string }> = {
    success:   { icon: <CheckCircle2 className="w-3 h-3" />, cls: 'bg-[#166F38]/10 text-[#166F38] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]', label: 'Succeeded' },
    failed:    { icon: <XCircle className="w-3 h-3" />,      cls: 'bg-[#B81C34]/10 text-[#B81C34] dark:bg-[#FF6B7A]/10 dark:text-[#FF6B7A]', label: 'Failed' },
    running:   { icon: <Clock className="w-3 h-3 animate-spin" />, cls: 'bg-[#8A5300]/10 text-[#8A5300] dark:bg-[#FBBF24]/10 dark:text-[#FBBF24]', label: 'Running' },
    pending:   { icon: <Clock className="w-3 h-3" />, cls: 'bg-[#4338CA]/10 text-[#4338CA] dark:bg-[#A5B4FC]/10 dark:text-[#A5B4FC]', label: 'Queued' },
    cancelled: { icon: <X className="w-3 h-3" />, cls: 'bg-[#47536B]/10 text-[#47536B] dark:bg-[#9AA8C7]/10 dark:text-[#9AA8C7]', label: 'Cancelled' },
  }
  const cfg = map[status] ?? { icon: <AlertCircle className="w-3 h-3" />, cls: 'bg-[#47536B]/10 text-[#47536B]', label: status }
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${cfg.cls}`}>
      {cfg.icon}{cfg.label}
    </span>
  )
}

// Mini run-strip: 20 bars coloured by status
function RunStrip({ runs }: { runs: { status: string }[] }) {
  const bars = Array.from({ length: 20 }, (_, i) => runs[runs.length - 20 + i])
  return (
    <div className="flex items-end gap-[2px] h-5">
      {bars.map((r, i) => {
        if (!r) return <div key={i} className="w-[5px] h-2 rounded-sm bg-[#D5DCEA] dark:bg-[#25304A]" />
        const cls =
          r.status === 'success' ? 'bg-[#166F38] dark:bg-[#4ADE80]' :
          r.status === 'failed'  ? 'bg-[#B81C34] dark:bg-[#FF6B7A]' :
          r.status === 'running' ? 'bg-[#8A5300] dark:bg-[#FBBF24]' :
          'bg-[#D5DCEA] dark:bg-[#25304A]'
        return <div key={i} className={`w-[5px] h-4 rounded-sm ${cls}`} title={r.status} />
      })}
    </div>
  )
}

// ─── Drawer ──────────────────────────────────────────────────────────────────

function JobDrawer({ job, onClose, onEdit, canEdit }: {
  job: Job
  onClose: () => void
  onEdit: () => void
  canEdit: boolean
}) {
  const [tab, setTab] = useState<'setup' | 'history' | 'used'>('setup')
  const [history, setHistory] = useState<Execution[]>([])
  const [histLoading, setHistLoading] = useState(false)

  useEffect(() => {
    if (tab === 'history') {
      setHistLoading(true)
      // jobsApi.get returns a single job; executions are fetched from executions API
      // We'll attempt to load recent executions by filtering on job_id
      import('../api/executions').then(({ executionsApi }) =>
        executionsApi.list({ job_id: job.id, size: 20 })
          .then(r => setHistory(r.items))
          .catch(() => setHistory([]))
          .finally(() => setHistLoading(false))
      )
    }
  }, [tab, job.id])

  return (
    <div className="fixed inset-y-0 right-0 w-[420px] bg-white dark:bg-[#0E1422] border-l border-[#D5DCEA] dark:border-[#25304A] flex flex-col z-50 shadow-2xl" style={{ transition: 'transform 220ms ease' }}>
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-[#D5DCEA] dark:border-[#25304A]">
        <div className="w-9 h-9 rounded-[8px] bg-[#EDF1F8] dark:bg-[#151D30] flex items-center justify-center flex-shrink-0">
          <Briefcase className="w-4 h-4 text-[#0F6E66] dark:text-[#5EEAD4]" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-[14px] text-[#0F1729] dark:text-[#EAF0FF] truncate">{job.name}</p>
          <p className="text-[12px] text-[#47536B] dark:text-[#9AA8C7]">{job.job_type}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] text-[#47536B] dark:text-[#9AA8C7]">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#D5DCEA] dark:border-[#25304A] px-5">
        {(['setup', 'history', 'used'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2.5 text-[13px] font-medium border-b-2 mr-1 transition-colors capitalize ${
              tab === t
                ? 'border-[#0F6E66] dark:border-[#5EEAD4] text-[#0F6E66] dark:text-[#5EEAD4]'
                : 'border-transparent text-[#47536B] dark:text-[#9AA8C7] hover:text-[#0F1729] dark:hover:text-[#EAF0FF]'
            }`}
          >
            {t === 'used' ? 'Used in' : t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {tab === 'setup' && (
          <>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12px] font-semibold text-[#47536B] dark:text-[#9AA8C7] uppercase tracking-wide">Command</span>
              {canEdit && (
                <button onClick={onEdit} className="flex items-center gap-1.5 text-[12px] text-[#0F6E66] dark:text-[#5EEAD4] hover:underline">
                  <Edit2 className="w-3 h-3" /> Edit
                </button>
              )}
            </div>
            <pre className="font-mono text-[12px] bg-[#EDF1F8] dark:bg-[#151D30] rounded-[8px] p-3 overflow-x-auto text-[#0F1729] dark:text-[#EAF0FF] whitespace-pre-wrap">
              {job.command || job.script_path || '(no command)'}
            </pre>
            {job.description && (
              <p className="text-[13px] text-[#47536B] dark:text-[#9AA8C7]">{job.description}</p>
            )}
            <div className="grid grid-cols-2 gap-3 pt-2">
              {[
                ['Working dir', job.working_dir || '—'],
                ['Timeout', job.timeout ? `${job.timeout}s` : '—'],
                ['Max retries', String(job.max_retries)],
                ['Retry delay', `${job.retry_delay}s`],
              ].map(([k, v]) => (
                <div key={k} className="bg-[#EDF1F8] dark:bg-[#151D30] rounded-[8px] p-3">
                  <p className="text-[11px] text-[#47536B] dark:text-[#9AA8C7] mb-0.5">{k}</p>
                  <p className="text-[13px] font-medium text-[#0F1729] dark:text-[#EAF0FF] font-mono">{v}</p>
                </div>
              ))}
            </div>
            {Object.keys(job.env_vars ?? {}).length > 0 && (
              <>
                <p className="text-[12px] font-semibold text-[#47536B] dark:text-[#9AA8C7] uppercase tracking-wide">Env vars</p>
                <div className="space-y-1">
                  {Object.entries(job.env_vars).map(([k, v]) => (
                    <div key={k} className="flex gap-2 font-mono text-[12px]">
                      <span className="text-[#0F6E66] dark:text-[#5EEAD4]">{k}</span>
                      <span className="text-[#47536B] dark:text-[#9AA8C7]">=</span>
                      <span className="text-[#0F1729] dark:text-[#EAF0FF]">{v}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {tab === 'history' && (
          histLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 rounded-[8px] bg-[#EDF1F8] dark:bg-[#151D30] animate-pulse" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <div className="py-12 text-center text-[#47536B] dark:text-[#9AA8C7] text-[13px]">No runs yet</div>
          ) : (
            <div className="space-y-1">
              {history.map(e => (
                <div key={e.id} className="flex items-center gap-3 p-3 rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]">
                  <StatusChip status={e.status} />
                  <span className="flex-1 text-[13px] text-[#47536B] dark:text-[#9AA8C7]">
                    {e.started_at ? relativeTime(e.started_at) : '—'}
                  </span>
                  {e.duration_seconds != null && (
                    <span className="text-[12px] font-mono text-[#47536B] dark:text-[#9AA8C7]">{e.duration_seconds.toFixed(1)}s</span>
                  )}
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'used' && (
          <div className="py-6 text-center text-[13px] text-[#47536B] dark:text-[#9AA8C7]">
            <p>Workflow reference lookup is not yet available via the API.</p>
            <p className="mt-1 text-[12px]">This feature requires a <code className="font-mono bg-[#EDF1F8] dark:bg-[#151D30] px-1 rounded">GET /jobs/{'{id}'}/workflows</code> endpoint.</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── More menu ───────────────────────────────────────────────────────────────

function MoreMenu({ job, onEdit, onClone, onToggleActive, onDelete, canEdit, canDelete }: {
  job: Job
  onEdit: () => void
  onClone: () => void
  onToggleActive: () => void
  onDelete: () => void
  canEdit: boolean
  canDelete: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  return (
    <div ref={ref} className="relative">
      <button
        onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
        className="p-1.5 rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] text-[#47536B] dark:text-[#9AA8C7]"
        title="More actions"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-44 bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[8px] shadow-lg z-30 py-1 text-[13px]">
          <button onClick={() => { onEdit(); setOpen(false) }} disabled={!canEdit} className="w-full text-left px-3 py-2 hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] disabled:opacity-40 flex items-center gap-2">
            <Edit2 className="w-3.5 h-3.5" /> Edit
          </button>
          <button onClick={() => { onClone(); setOpen(false) }} disabled={!canEdit} className="w-full text-left px-3 py-2 hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] disabled:opacity-40 flex items-center gap-2">
            <Copy className="w-3.5 h-3.5" /> Duplicate
          </button>
          <button onClick={() => { onToggleActive(); setOpen(false) }} disabled={!canEdit} className="w-full text-left px-3 py-2 hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] disabled:opacity-40 flex items-center gap-2">
            {job.is_active ? <ToggleLeft className="w-3.5 h-3.5" /> : <ToggleRight className="w-3.5 h-3.5" />}
            {job.is_active ? 'Deactivate' : 'Activate'}
          </button>
          <button onClick={() => { setOpen(false) }} className="w-full text-left px-3 py-2 hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] flex items-center gap-2">
            <History className="w-3.5 h-3.5" /> View history
          </button>
          <div className="my-1 border-t border-[#D5DCEA] dark:border-[#25304A]" />
          <button onClick={() => { onDelete(); setOpen(false) }} disabled={!canDelete} className="w-full text-left px-3 py-2 hover:bg-[#B81C34]/10 text-[#B81C34] dark:text-[#FF6B7A] disabled:opacity-40 flex items-center gap-2">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Main component ──────────────────────────────────────────────────────────

export function Jobs() {
  const navigate = useNavigate()
  const canEdit = useHasPermission('jobs', 'edit')
  const canDelete = useHasPermission('jobs', 'delete')
  const [jobs, setJobs] = useState<Job[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [runningIds, setRunningIds] = useState<Set<number>>(new Set())
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [bulkAction, setBulkAction] = useState(false)
  const [drawerJob, setDrawerJob] = useState<Job | null>(null)
  const [toast, setToast] = useState<{ msg: string; id: string } | null>(null)
  const pageSize = 20

  const showToast = (msg: string) => {
    const id = Date.now().toString()
    setToast({ msg, id })
    setTimeout(() => setToast(t => t?.id === id ? null : t), 3500)
  }

  const fetchJobs = useCallback(async () => {
    setLoading(true)
    try {
      const res = await jobsApi.list({ page, size: pageSize, search: search || undefined })
      setJobs(res.items)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => { fetchJobs() }, [fetchJobs])

  const handleRun = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation()
    setRunningIds(s => new Set(s).add(id))
    try {
      await jobsApi.run(id)
      showToast('Job queued')
      fetchJobs()
    } finally {
      setRunningIds(s => { const n = new Set(s); n.delete(id); return n })
    }
  }

  const handleClone = async (id: number) => {
    await jobsApi.clone(id)
    showToast('Job duplicated')
    fetchJobs()
  }

  const handleToggleActive = async (job: Job) => {
    await jobsApi.update(job.id, { is_active: !job.is_active })
    fetchJobs()
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this job? This cannot be undone.')) return
    await jobsApi.delete(id)
    showToast('Job deleted')
    if (drawerJob?.id === id) setDrawerJob(null)
    fetchJobs()
  }

  const toggleSelect = (e: React.MouseEvent, id: number) => {
    e.stopPropagation()
    setSelected(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  }

  const handleBulkDelete = async () => {
    if (!confirm(`Delete ${selected.size} job(s)? This cannot be undone.`)) return
    setBulkAction(true)
    try {
      await jobsApi.bulkDelete(Array.from(selected))
      setSelected(new Set())
      fetchJobs()
    } finally { setBulkAction(false) }
  }

  const displayedJobs = jobs.filter(j => {
    if (typeFilter && j.job_type !== typeFilter) return false
    if (statusFilter === 'active' && !j.is_active) return false
    if (statusFilter === 'inactive' && j.is_active) return false
    return true
  })

  const jobTypes = Array.from(new Set(jobs.map(j => j.job_type)))
  const totalPages = Math.ceil(total / pageSize)

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-[28px] font-[600] text-[#0F1729] dark:text-[#EAF0FF] leading-none">Jobs</h1>
        <button
          onClick={() => navigate('/jobs/new')}
          disabled={!canEdit}
          className="flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] text-[14px] font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
          title={!canEdit ? 'You do not have permission to create jobs' : undefined}
        >
          <Plus className="w-4 h-4" /> New job
        </button>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#47536B] dark:text-[#9AA8C7]" />
          <input
            className="pl-9 pr-4 h-9 rounded-[8px] border border-[#D5DCEA] dark:border-[#5A6888] bg-white dark:bg-[#0E1422] text-[14px] text-[#0F1729] dark:text-[#EAF0FF] placeholder:text-[#47536B] focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30 focus:border-[#0F6E66] w-60"
            placeholder="Search jobs…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
          />
        </div>
        <select
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
          className="h-9 px-3 rounded-[8px] border border-[#D5DCEA] dark:border-[#5A6888] bg-white dark:bg-[#0E1422] text-[14px] text-[#0F1729] dark:text-[#EAF0FF] focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30"
        >
          <option value="">Type ▾</option>
          {jobTypes.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="h-9 px-3 rounded-[8px] border border-[#D5DCEA] dark:border-[#5A6888] bg-white dark:bg-[#0E1422] text-[14px] text-[#0F1729] dark:text-[#EAF0FF] focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30"
        >
          <option value="">Status ▾</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[14px] overflow-hidden">
        <table className="w-full text-[14px]">
          <thead>
            <tr className="bg-[#EDF1F8] dark:bg-[#151D30] border-b border-[#D5DCEA] dark:border-[#25304A]">
              <th className="px-4 py-3 w-10">
                <input
                  type="checkbox"
                  checked={selected.size === displayedJobs.length && displayedJobs.length > 0}
                  onChange={e => setSelected(e.target.checked ? new Set(displayedJobs.map(j => j.id)) : new Set())}
                  className="rounded"
                />
              </th>
              {['Name', 'Type', 'Last 20 runs', 'Duration', 'Used in', ''].map(h => (
                <th key={h} className="text-left px-4 py-3 text-[12px] font-semibold text-[#47536B] dark:text-[#9AA8C7] uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DCEA] dark:divide-[#25304A]">
            {loading ? (
              <tr><td colSpan={7} className="p-0"><TableSkeleton rows={5} cols={7} /></td></tr>
            ) : displayedJobs.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <div className="py-16 text-center">
                    <Briefcase className="w-10 h-10 text-[#D5DCEA] dark:text-[#25304A] mx-auto mb-3" />
                    <p className="text-[14px] font-semibold text-[#0F1729] dark:text-[#EAF0FF] mb-1">No jobs yet</p>
                    <p className="text-[12px] text-[#47536B] dark:text-[#9AA8C7] mb-4">Create your first job to get started.</p>
                    {canEdit && (
                      <button
                        onClick={() => navigate('/jobs/new')}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] text-[13px] font-medium"
                      >
                        <Plus className="w-3.5 h-3.5" /> New job
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              displayedJobs.map(job => (
                <tr
                  key={job.id}
                  className="hover:bg-[#F5F7FB] dark:hover:bg-[#151D30] cursor-pointer transition-colors"
                  style={{ height: 56 }}
                  onClick={() => setDrawerJob(job)}
                >
                  <td className="px-4" onClick={e => toggleSelect(e, job.id)}>
                    <input type="checkbox" checked={selected.has(job.id)} onChange={() => {}} className="rounded" />
                  </td>
                  <td className="px-4">
                    <p className="font-medium text-[#0F1729] dark:text-[#EAF0FF] truncate max-w-[200px]">{job.name}</p>
                    <p className="text-[12px] text-[#47536B] dark:text-[#9AA8C7] mt-0.5">
                      {job.is_active
                        ? <span className="text-[#166F38] dark:text-[#4ADE80]">Active</span>
                        : <span className="text-[#47536B] dark:text-[#9AA8C7]">Inactive</span>
                      }
                      {job.updated_at && <span className="ml-1">· updated {relativeTime(job.updated_at)}</span>}
                    </p>
                  </td>
                  <td className="px-4">
                    <span className="inline-block px-2 py-0.5 rounded-full bg-[#EDF1F8] dark:bg-[#151D30] text-[#47536B] dark:text-[#9AA8C7] text-[12px] font-medium font-mono">
                      {job.job_type}
                    </span>
                  </td>
                  <td className="px-4">
                    {/* RunStrip needs run data — not available in list; show placeholder */}
                    <div className="flex items-end gap-[2px] h-5">
                      {Array.from({ length: 20 }).map((_, i) => (
                        <div key={i} className="w-[5px] h-2 rounded-sm bg-[#D5DCEA] dark:bg-[#25304A]" />
                      ))}
                    </div>
                  </td>
                  <td className="px-4 font-mono text-[12px] text-[#47536B] dark:text-[#9AA8C7]">—</td>
                  <td className="px-4 text-[12px] text-[#47536B] dark:text-[#9AA8C7]">—</td>
                  <td className="px-4" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={e => handleRun(e, job.id)}
                        disabled={!canEdit || runningIds.has(job.id)}
                        className="flex items-center gap-1.5 h-7 px-2.5 rounded-[8px] bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] text-[12px] font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                        title={!canEdit ? 'No permission to run jobs' : undefined}
                      >
                        <Play className="w-3 h-3" />
                        {runningIds.has(job.id) ? '…' : 'Run'}
                      </button>
                      <MoreMenu
                        job={job}
                        onEdit={() => navigate(`/jobs/${job.id}/edit`)}
                        onClone={() => handleClone(job.id)}
                        onToggleActive={() => handleToggleActive(job)}
                        onDelete={() => handleDelete(job.id)}
                        canEdit={canEdit}
                        canDelete={canDelete}
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[#D5DCEA] dark:border-[#25304A] bg-[#EDF1F8] dark:bg-[#151D30]">
            <span className="text-[13px] text-[#47536B] dark:text-[#9AA8C7]">Page {page} of {totalPages} · {total} jobs</span>
            <div className="flex gap-2">
              <button disabled={page === 1} onClick={() => setPage(p => p - 1)} className="h-7 px-3 rounded-[8px] border border-[#D5DCEA] dark:border-[#25304A] text-[13px] text-[#0F1729] dark:text-[#EAF0FF] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] disabled:opacity-40">Previous</button>
              <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)} className="h-7 px-3 rounded-[8px] border border-[#D5DCEA] dark:border-[#25304A] text-[13px] text-[#0F1729] dark:text-[#EAF0FF] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>

      {/* Bulk floating bar */}
      {selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-5 py-3 bg-[#0E1422] dark:bg-white border border-[#25304A] dark:border-[#D5DCEA] rounded-[20px] shadow-2xl z-40">
          <span className="text-[13px] font-medium text-[#EAF0FF] dark:text-[#0F1729] mr-2">{selected.size} selected</span>
          <button onClick={() => { /* bulk run */ }} className="h-7 px-3 rounded-[8px] bg-[#0F6E66] text-white text-[13px] font-medium hover:opacity-90">Run</button>
          <button onClick={() => { /* bulk activate */ }} className="h-7 px-3 rounded-[8px] bg-[#EDF1F8] dark:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] text-[13px] font-medium hover:opacity-90">Activate</button>
          <button onClick={() => { /* bulk deactivate */ }} className="h-7 px-3 rounded-[8px] bg-[#EDF1F8] dark:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] text-[13px] font-medium hover:opacity-90">Deactivate</button>
          <button onClick={handleBulkDelete} disabled={!canDelete || bulkAction} className="h-7 px-3 rounded-[8px] bg-[#B81C34]/10 text-[#B81C34] dark:text-[#FF6B7A] text-[13px] font-medium hover:bg-[#B81C34]/20 disabled:opacity-40">Delete</button>
          <button onClick={() => setSelected(new Set())} className="ml-1 p-1 text-[#9AA8C7] hover:text-white dark:hover:text-[#0F1729]"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Drawer overlay */}
      {drawerJob && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setDrawerJob(null)} />
          <JobDrawer
            job={drawerJob}
            onClose={() => setDrawerJob(null)}
            onEdit={() => navigate(`/jobs/${drawerJob.id}/edit`)}
            canEdit={canEdit}
          />
        </>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 flex items-center gap-3 px-4 py-3 bg-[#0E1422] dark:bg-white border border-[#25304A] dark:border-[#D5DCEA] rounded-[14px] shadow-xl z-50 text-[13px] text-[#EAF0FF] dark:text-[#0F1729]">
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80] dark:text-[#166F38]" />
          {toast.msg}
          <button onClick={() => setToast(null)} className="ml-2 text-[#9AA8C7]"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
    </div>
  )
}
