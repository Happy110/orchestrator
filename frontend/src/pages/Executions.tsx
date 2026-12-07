import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { executionsApi } from '../api/executions'
import { StatusBadge } from '../components/StatusBadge'
import { Button } from '../components/ui/Button'
import { TableSkeleton } from '../components/ui/Skeleton'
import type { Execution } from '../types'
import { format } from 'date-fns'
import { GitBranch, Terminal, RefreshCw, Trash2 } from 'lucide-react'

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'running', label: 'Running' },
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
  { value: 'pending', label: 'Pending' },
  { value: 'cancelled', label: 'Cancelled' },
]

function StatusFilter({ status, onChange }: { status: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-0.5 bg-white border border-[#d1d9e0] rounded-md p-0.5">
      {STATUS_OPTIONS.map(({ value, label }) => (
        <button key={value} onClick={() => onChange(value)}
          className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
            status === value
              ? 'bg-[#0969da] text-white'
              : 'text-[#59636e] hover:bg-[#f6f8fa] hover:text-[#1f2328]'
          }`}>
          {label}
        </button>
      ))}
    </div>
  )
}

type Tab = 'jobs' | 'workflows'

export function Executions() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [executions, setExecutions] = useState<Execution[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState(searchParams.get('status') ?? '')
  const [tab, setTab] = useState<Tab>('jobs')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const fetchExecutions = useCallback(async (p = page, s = status) => {
    setLoading(true)
    try {
      const res = await executionsApi.list({ page: p, size: 50, status: s || undefined })
      setExecutions(res.items)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const urlStatus = searchParams.get('status') ?? ''
    setStatus(urlStatus)
    setPage(1)
    fetchExecutions(1, urlStatus)
  }, [searchParams]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchExecutions(page, status)
  }, [page]) // eslint-disable-line react-hooks/exhaustive-deps

  const changeStatus = (v: string) => {
    setStatus(v); setPage(1)
    setSearchParams(v ? { status: v } : {})
  }

  const totalPages = Math.ceil(total / 50)
  const toggleSelect = (id: number) =>
    setSelected(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  const handleBulkDelete = async () => {
    if (!selected.size || !confirm(`Delete ${selected.size} execution(s)?`)) return
    setBulkDeleting(true)
    try {
      await executionsApi.bulkDelete(Array.from(selected))
      setSelected(new Set())
      fetchExecutions(page, status)
    } finally { setBulkDeleting(false) }
  }

  const terminal = new Set(['success', 'failed', 'cancelled'])
  const deletableSelected = executions.filter(e => selected.has(e.id) && terminal.has(e.status)).length

  // Separate standalone job runs vs workflow executions
  const jobExecs = executions.filter(ex => !ex.workflow_execution_id)
  const wfExecs = executions.filter(ex => ex.workflow_execution_id)

  // Group workflow executions by workflow_execution_id
  const wfGroups: Array<{ wfId: number; wfName?: string; executions: Execution[] }> = []
  const seen = new Map<number, number>()
  wfExecs.forEach(ex => {
    const wfId = ex.workflow_execution_id!
    const idx = seen.get(wfId)
    if (idx !== undefined) {
      wfGroups[idx].executions.push(ex)
    } else {
      seen.set(wfId, wfGroups.length)
      wfGroups.push({ wfId, wfName: (ex as any).workflow_name, executions: [ex] })
    }
  })

  const thCls = "text-left px-4 py-2.5 text-xs font-semibold text-[#59636e] uppercase tracking-wide"

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <StatusFilter status={status} onChange={changeStatus} />
        <div className="flex items-center gap-2">
          {selected.size > 0 && (
            <Button variant="danger" size="sm" icon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={handleBulkDelete} loading={bulkDeleting}>
              Delete {deletableSelected > 0 ? deletableSelected : selected.size}
            </Button>
          )}
          <Button variant="secondary" size="sm" icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => fetchExecutions(page, status)}>Refresh</Button>
          <span className="text-xs text-[#59636e]">{total} total</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[#d1d9e0]">
        {([
          ['jobs', 'Job Executions', Terminal] as const,
          ['workflows', 'Workflow Executions', GitBranch] as const,
        ]).map(([t, label, Icon]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold border-b-2 transition-colors -mb-px ${
              tab === t
                ? 'border-[#0969da] text-[#0969da]'
                : 'border-transparent text-[#59636e] hover:text-[#1f2328] hover:border-[#d1d9e0]'
            }`}>
            <Icon className="w-3.5 h-3.5" />
            {label}
            <span className={`ml-1 text-xs px-1.5 py-0.5 rounded-full ${
              tab === t ? 'bg-[#1f2328] text-white' : 'bg-[#f6f8fa] text-[#59636e]'
            }`}>
              {t === 'jobs' ? jobExecs.length : wfGroups.length}
            </span>
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
          <TableSkeleton rows={6} cols={5} />
        </div>
      ) : tab === 'jobs' ? (
        /* ── Jobs section ── */
        <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
          {jobExecs.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#59636e]">
              {status ? `No ${status} standalone job executions.` : 'No standalone job executions yet.'}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#d1d9e0] bg-[#f6f8fa]">
                  <th className="px-4 py-2.5 w-8">
                    <input type="checkbox" className="rounded accent-[#0969da]"
                      checked={selected.size === jobExecs.length && jobExecs.length > 0}
                      onChange={e => setSelected(e.target.checked ? new Set(jobExecs.map(ex => ex.id)) : new Set())}
                    />
                  </th>
                  {['Job', 'Status', 'Trigger', 'Started', 'Duration', 'Exit'].map(h => (
                    <th key={h} className={thCls}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {jobExecs.map(ex => (
                  <tr key={ex.id}
                    className="border-b border-[#d1d9e0] last:border-0 hover:bg-[#f6f8fa] cursor-pointer transition-colors"
                    onClick={() => navigate(`/executions/${ex.id}`)}>
                    <td className="px-4 py-2.5" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" className="rounded accent-[#0969da]"
                        checked={selected.has(ex.id)} onChange={() => toggleSelect(ex.id)} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-[#59636e] flex-shrink-0" />
                        <span className="text-xs font-medium text-[#1f2328]">{ex.job_name ?? `Job #${ex.job_id}`}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge status={ex.status} /></td>
                    <td className="px-4 py-2.5 text-xs text-[#59636e] capitalize">{ex.trigger}</td>
                    <td className="px-4 py-2.5 text-xs text-[#59636e]">
                      {ex.started_at ? format(new Date(ex.started_at), 'MMM d, HH:mm:ss') : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#59636e]">
                      {ex.duration_seconds != null ? `${ex.duration_seconds.toFixed(1)}s` : '—'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#59636e]">{ex.exit_code ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        /* ── Workflows section ── */
        <div className="space-y-3">
          {wfGroups.length === 0 ? (
            <div className="bg-white border border-[#d1d9e0] rounded-md py-16 text-center text-sm text-[#59636e]">
              {status ? `No ${status} workflow executions.` : 'No workflow executions yet.'}
            </div>
          ) : wfGroups.map(group => (
            <div key={group.wfId} className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
              {/* Workflow run header */}
              <div className="px-4 py-2.5 bg-[#f6f8fa] border-b border-[#d1d9e0] flex items-center gap-2">
                <GitBranch className="w-3.5 h-3.5 text-[#0969da]" />
                <span className="text-sm font-semibold text-[#1f2328]">
                  {group.wfName ?? `Workflow run #${group.wfId}`}
                </span>
                <span className="text-xs text-[#59636e]">· {group.executions.length} job{group.executions.length !== 1 ? 's' : ''}</span>
                <div className="ml-auto flex gap-1">
                  {Array.from(new Set(group.executions.map(e => e.status))).map(s => (
                    <StatusBadge key={s} status={s as any} />
                  ))}
                </div>
              </div>
              {/* Job rows with lineage */}
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#d1d9e0]">
                    {['Step / Job', 'Status', 'Started', 'Duration', 'Exit'].map(h => (
                      <th key={h} className={thCls}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {group.executions.map((ex, i) => (
                    <tr key={ex.id}
                      className="border-b border-[#d1d9e0] last:border-0 hover:bg-[#f6f8fa] cursor-pointer transition-colors"
                      onClick={() => navigate(`/executions/${ex.id}`)}>
                      <td className="px-4 py-2.5 pl-6 border-l-2 border-[#0969da]">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#59636e] font-mono text-xs w-4 flex-shrink-0">{i + 1}.</span>
                          <span className="text-xs font-medium text-[#1f2328]">{ex.job_name ?? `Job #${ex.job_id}`}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5"><StatusBadge status={ex.status} /></td>
                      <td className="px-4 py-2.5 text-xs text-[#59636e]">
                        {ex.started_at ? format(new Date(ex.started_at), 'HH:mm:ss') : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[#59636e]">
                        {ex.duration_seconds != null ? `${ex.duration_seconds.toFixed(1)}s` : '—'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-[#59636e]">{ex.exit_code ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-3 bg-white border border-[#d1d9e0] rounded-md">
          <p className="text-xs text-[#59636e]">Page {page} of {totalPages}</p>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
            <Button variant="secondary" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  )
}
