import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { executionsApi } from '../api/executions'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/StatusBadge'
import { Button } from '../components/ui/Button'
import { Spinner } from '../components/ui/Spinner'
import type { Execution } from '../types'
import { format } from 'date-fns'

const statusOptions = [
  { value: '', label: 'All Statuses' },
  { value: 'running', label: 'Running' },
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
  { value: 'pending', label: 'Pending' },
  { value: 'cancelled', label: 'Cancelled' },
]

export function Executions() {
  const navigate = useNavigate()
  const [executions, setExecutions] = useState<Execution[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)

  const fetchExecutions = async () => {
    setLoading(true)
    try {
      const res = await executionsApi.list({ page, size: 25, status: status || undefined })
      setExecutions(res.items)
      setTotal(res.total)
    } finally { setLoading(false) }
  }

  useEffect(() => { fetchExecutions() }, [page, status])

  const totalPages = Math.ceil(total / 25)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <select
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          value={status}
          onChange={e => { setStatus(e.target.value); setPage(1) }}
        >
          {statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Button variant="secondary" size="sm" onClick={fetchExecutions}>Refresh</Button>
        <span className="text-sm text-gray-500 ml-auto">{total} executions</span>
      </div>

      <Card padding={false}>
        {loading ? (
          <div className="flex justify-center py-12"><Spinner /></div>
        ) : executions.length === 0 ? (
          <p className="text-center py-12 text-gray-500">No executions found.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                {['Job', 'Status', 'Trigger', 'Started', 'Duration', 'Exit Code'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {executions.map(ex => (
                <tr key={ex.id} className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer" onClick={() => navigate(`/executions/${ex.id}`)}>
                  <td className="px-4 py-3 font-medium">{ex.job_name ?? `Job #${ex.job_id}`}</td>
                  <td className="px-4 py-3"><StatusBadge status={ex.status} /></td>
                  <td className="px-4 py-3 text-gray-500 capitalize">{ex.trigger}</td>
                  <td className="px-4 py-3 text-gray-500">{ex.started_at ? format(new Date(ex.started_at), 'MMM d HH:mm:ss') : '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{ex.duration_seconds != null ? `${ex.duration_seconds.toFixed(1)}s` : '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{ex.exit_code ?? '—'}</td>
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
