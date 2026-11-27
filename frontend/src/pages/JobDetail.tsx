import React from 'react'
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { jobsApi } from '../api/jobs'
import { executionsApi } from '../api/executions'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { StatusBadge } from '../components/StatusBadge'
import { Modal } from '../components/ui/Modal'
import { JobForm } from '../components/JobForm'
import { Spinner } from '../components/ui/Spinner'
import type { Job, Execution } from '../types'
import { format } from 'date-fns'
import { Play, Edit, Trash2, ArrowLeft } from 'lucide-react'

export function JobDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [job, setJob] = useState<Job | null>(null)
  const [executions, setExecutions] = useState<Execution[]>([])
  const [loading, setLoading] = useState(true)
  const [editOpen, setEditOpen] = useState(false)
  const [running, setRunning] = useState(false)

  const fetchData = async () => {
    if (!id) return
    const [j, execs] = await Promise.all([
      jobsApi.get(Number(id)),
      executionsApi.list({ job_id: Number(id), size: 20 }),
    ])
    setJob(j)
    setExecutions(execs.items)
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [id])

  const handleRun = async () => {
    if (!job) return
    setRunning(true)
    try { await jobsApi.run(job.id); fetchData() }
    finally { setRunning(false) }
  }

  const handleEdit = async (data: Partial<Job>) => {
    if (!job) return
    await jobsApi.update(job.id, data)
    setEditOpen(false)
    fetchData()
  }

  const handleDelete = async () => {
    if (!job || !confirm('Delete this job?')) return
    await jobsApi.delete(job.id)
    navigate('/jobs')
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>
  if (!job) return <p>Job not found.</p>

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button onClick={() => navigate('/jobs')} className="p-2 rounded-lg hover:bg-gray-100"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1">
          <h2 className="text-xl font-bold text-gray-900">{job.name}</h2>
          {job.description && <p className="text-sm text-gray-500">{job.description}</p>}
        </div>
        <Button icon={<Play className="w-4 h-4" />} loading={running} onClick={handleRun}>Run Now</Button>
        <Button variant="secondary" icon={<Edit className="w-4 h-4" />} onClick={() => setEditOpen(true)}>Edit</Button>
        <Button variant="danger" icon={<Trash2 className="w-4 h-4" />} onClick={handleDelete}>Delete</Button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <h3 className="font-semibold mb-4 text-gray-900">Job Details</h3>
          <dl className="space-y-3 text-sm">
            {([
              ['Type', <Badge color="indigo">{job.job_type}</Badge>],
              ['Status', <Badge color={job.is_active ? 'green' : 'gray'}>{job.is_active ? 'Active' : 'Inactive'}</Badge>],
              ['Command/Script', job.command || job.script_path || '—'],
              ['Working Dir', job.working_dir || '—'],
              ['Timeout', `${job.timeout}s`],
              ['Max Retries', String(job.max_retries)],
              ['Created', format(new Date(job.created_at), 'MMM d, yyyy HH:mm')],
            ] as [string, React.ReactNode][]).map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <dt className="text-gray-500">{k}</dt>
                <dd className="font-medium text-gray-900">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card>
          <h3 className="font-semibold mb-4 text-gray-900">Environment Variables</h3>
          {Object.keys(job.env_vars).length === 0 ? (
            <p className="text-sm text-gray-500">No environment variables.</p>
          ) : (
            <dl className="space-y-2 text-sm font-mono">
              {Object.entries(job.env_vars).map(([k, v]) => (
                <div key={k} className="flex justify-between bg-gray-50 rounded px-2 py-1">
                  <dt className="text-indigo-700">{k}</dt>
                  <dd className="text-gray-700 truncate ml-4">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
      </div>

      <Card>
        <h3 className="font-semibold mb-4 text-gray-900">Execution History</h3>
        {executions.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-6">No executions yet. Run the job to see history.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left pb-2 text-gray-500 font-medium">Status</th>
                <th className="text-left pb-2 text-gray-500 font-medium">Trigger</th>
                <th className="text-left pb-2 text-gray-500 font-medium">Started</th>
                <th className="text-left pb-2 text-gray-500 font-medium">Duration</th>
                <th className="text-left pb-2 text-gray-500 font-medium">Exit Code</th>
              </tr>
            </thead>
            <tbody>
              {executions.map(ex => (
                <tr key={ex.id} className="border-b border-gray-100 cursor-pointer hover:bg-gray-50" onClick={() => navigate(`/executions/${ex.id}`)}>
                  <td className="py-3"><StatusBadge status={ex.status} /></td>
                  <td className="py-3 text-gray-600">{ex.trigger}</td>
                  <td className="py-3 text-gray-600">{ex.started_at ? format(new Date(ex.started_at), 'MMM d HH:mm:ss') : '—'}</td>
                  <td className="py-3 text-gray-600">{ex.duration_seconds != null ? `${ex.duration_seconds.toFixed(1)}s` : '—'}</td>
                  <td className="py-3 text-gray-600">{ex.exit_code ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Job" size="lg">
        <JobForm initial={job} onSubmit={handleEdit} onCancel={() => setEditOpen(false)} />
      </Modal>
    </div>
  )
}
