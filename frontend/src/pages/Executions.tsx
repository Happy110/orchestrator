import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { executionsApi } from '../api/executions'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/StatusBadge'
import { Button } from '../components/ui/Button'
import { Spinner } from '../components/ui/Spinner'
import type { Execution } from '../types'
import { format } from 'date-fns'

const STATUS_PILLS = [
  { value: '',          label: 'All',       dot: 'bg-gray-400'   },
  { value: 'running',   label: 'Running',   dot: 'bg-yellow-400' },
  { value: 'success',   label: 'Success',   dot: 'bg-emerald-500'},
  { value: 'failed',    label: 'Failed',    dot: 'bg-red-500'    },
  { value: 'pending',   label: 'Pending',   dot: 'bg-blue-400'   },
  { value: 'cancelled', label: 'Cancelled', dot: 'bg-gray-500'   },
]

export function Executions() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [executions, setExecutions] = useState<Execution[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState(searchParams.get('status') ?? '')
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)

  // fetchExecutions declared with useCallback so effects can depend on it safely
  const fetchExecutions = useCallback(async (p = page, s = status) => {
    setLoading(true)
    try {
      const res = await executionsApi.list({ page: p, size: 25, status: s || undefined })
      setExecutions(res.items)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync URL → state when dashboard card navigates here
  useEffect(() => {
    const urlStatus = searchParams.get('status') ?? ''
    setStatus(urlStatus)
    setPage(1)
    fetchExecutions(1, urlStatus)
  }, [searchParams]) // eslint-disable-line react-hooks/exhaustive-deps

  // Refetch when page changes (status is passed explicitly to avoid stale closure)
  useEffect(() => {
    fetchExecutions(page, status)
  }, [page]) // eslint-disable-line react-hooks/exhaustive-deps

  const changeStatus = (v: string) => {
    setStatus(v)
    setPage(1)
    setSearchParams(v ? { status: v } : {})
    // Don't call fetchExecutions here — the searchParams useEffect will fire
  }

  const totalPages = Math.ceil(total / 25)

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

  return (
    <div className="space-y-4">
      {/* Status filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_PILLS.map(({ value, label, dot }) => (
          <button
            key={value}
            type="button"
            onClick={() => changeStatus(value)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all border ${
              status === value
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-300 hover:text-indigo-700'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${status === value ? 'bg-white/70' : dot}`} />
            {label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          {selected.size > 0 && (
            <Button variant="danger" size="sm" onClick={handleBulkDelete} loading={bulkDeleting}
              title="Only terminal executions (success/failed/cancelled) can be deleted">
              Delete {deletableSelected > 0 ? deletableSelected : selected.size} selected
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => fetchExecutions(page, status)}>Refresh</Button>
          <span className="text-sm text-gray-400">{total} execution{total !== 1 ? 's' : ''}</span>
        </div>
      </div>

      <Card padding={false}>
        {loading ? (
          <div className="flex justify-center py-16"><Spinner /></div>
        ) : executions.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-gray-500 text-sm">
              {status ? `No ${status} executions found.` : 'No executions yet.'}
            </p>
            {status && (
              <button type="button" onClick={() => changeStatus('')}
                className="mt-2 text-indigo-600 text-sm hover:underline">
                Clear filter
              </button>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-4 py-3 w-8">
                  <input type="checkbox" className="rounded"
                    checked={selected.size === executions.length && executions.length > 0}
                    onChange={e => setSelected(e.target.checked ? new Set(executions.map(ex => ex.id)) : new Set())}
                  />
                </th>
                {['Job', 'Status', 'Trigger', 'Started', 'Duration', 'Exit Code'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-gray-600 text-xs uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {executions.map(ex => (
                <tr key={ex.id}
                  className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                  onClick={() => navigate(`/executions/${ex.id}`)}>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <input type="checkbox" className="rounded"
                      checked={selected.has(ex.id)} onChange={() => toggleSelect(ex.id)} />
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900">{ex.job_name ?? `Job #${ex.job_id}`}</td>
                  <td className="px-4 py-3"><StatusBadge status={ex.status} /></td>
                  <td className="px-4 py-3 text-gray-500 capitalize">{ex.trigger}</td>
                  <td className="px-4 py-3 text-gray-500">{ex.started_at ? format(new Date(ex.started_at), 'MMM d HH:mm:ss') : '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{ex.duration_seconds != null ? `${ex.duration_seconds.toFixed(1)}s` : '—'}</td>
                  <td className="px-4 py-3 font-mono text-gray-500">{ex.exit_code ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
            <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <Button variant="secondary" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
