import React from 'react'
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { executionsApi } from '../api/executions'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { StatusBadge } from '../components/StatusBadge'
import { ExecutionLog } from '../components/ExecutionLog'
import { Spinner } from '../components/ui/Spinner'
import type { Execution } from '../types'
import { format } from 'date-fns'
import { ArrowLeft, RotateCcw, XCircle } from 'lucide-react'

export function ExecutionDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [execution, setExecution] = useState<Execution | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchExecution = async () => {
    if (!id) return
    const data = await executionsApi.get(Number(id))
    setExecution(data)
    setLoading(false)
  }

  useEffect(() => { fetchExecution() }, [id])

  const handleCancel = async () => {
    if (!execution) return
    await executionsApi.cancel(execution.id)
    fetchExecution()
  }

  const handleRetry = async () => {
    if (!execution) return
    await executionsApi.retry(execution.id)
    fetchExecution()
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>
  if (!execution) return <p>Execution not found.</p>

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="p-2 rounded-lg hover:bg-gray-100"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1">
          <h2 className="text-xl font-bold text-gray-900">Execution #{execution.id}</h2>
          <p className="text-sm text-gray-500">{execution.job_name ?? `Job #${execution.job_id}`}</p>
        </div>
        {execution.status === 'running' && (
          <Button variant="danger" icon={<XCircle className="w-4 h-4" />} onClick={handleCancel}>Cancel</Button>
        )}
        {(execution.status === 'failed' || execution.status === 'cancelled') && (
          <Button variant="secondary" icon={<RotateCcw className="w-4 h-4" />} onClick={handleRetry}>Retry</Button>
        )}
      </div>

      <Card>
        <h3 className="font-semibold mb-4 text-gray-900">Execution Info</h3>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          {([
            ['Status', <StatusBadge status={execution.status} />],
            ['Trigger', execution.trigger],
            ['Started', execution.started_at ? format(new Date(execution.started_at), 'MMM d, yyyy HH:mm:ss') : '—'],
            ['Finished', execution.finished_at ? format(new Date(execution.finished_at), 'MMM d, yyyy HH:mm:ss') : '—'],
            ['Duration', execution.duration_seconds != null ? `${execution.duration_seconds.toFixed(2)}s` : '—'],
            ['Exit Code', execution.exit_code != null ? String(execution.exit_code) : '—'],
            ['Retry Count', String(execution.retry_count)],
          ] as [string, React.ReactNode][]).map(([k, v]) => (
            <div key={k}>
              <dt className="text-gray-500">{k}</dt>
              <dd className="font-medium text-gray-900 mt-0.5">{v}</dd>
            </div>
          ))}
        </dl>
        {execution.error_message && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            <strong>Error:</strong> {execution.error_message}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="font-semibold mb-4 text-gray-900">Logs</h3>
        <ExecutionLog executionId={execution.id} autoRefresh={execution.status === 'running'} />
      </Card>
    </div>
  )
}
