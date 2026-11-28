import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { jobsApi } from '../api/jobs'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { JobForm } from '../components/JobForm'
import { Spinner } from '../components/ui/Spinner'
import type { Job } from '../types'
import { Plus, Play, Copy, Trash2, Search } from 'lucide-react'

export function Jobs() {
  const navigate = useNavigate()
  const [jobs, setJobs] = useState<Job[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [runningId, setRunningId] = useState<number | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const pageSize = 20

  const fetchJobs = async () => {
    setLoading(true)
    try {
      const res = await jobsApi.list({ page, size: pageSize, search: search || undefined })
      setJobs(res.items)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchJobs() }, [page, search])

  const handleRun = async (id: number) => {
    setRunningId(id)
    try { await jobsApi.run(id); fetchJobs() }
    finally { setRunningId(null) }
  }

  const handleClone = async (id: number) => {
    await jobsApi.clone(id)
    fetchJobs()
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this job?')) return
    await jobsApi.delete(id)
    fetchJobs()
  }

  const handleCreate = async (data: Partial<Job>) => {
    await jobsApi.create(data)
    setCreateOpen(false)
    fetchJobs()
  }

  const toggleSelect = (id: number) => {
    setSelected(s => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  }

  const handleBulkDelete = async () => {
    if (selected.size === 0) return
    if (!confirm(`Delete ${selected.size} job(s)? This cannot be undone.`)) return
    setBulkDeleting(true)
    try {
      await jobsApi.bulkDelete(Array.from(selected))
      setSelected(new Set())
      fetchJobs()
    } finally {
      setBulkDeleting(false)
    }
  }

  const typeColors: Record<string, 'indigo' | 'purple' | 'blue' | 'green' | 'yellow'> = {
    command: 'indigo', shell: 'purple', python: 'blue', powershell: 'green', batch: 'yellow',
  }

  const totalPages = Math.ceil(total / pageSize)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="pl-9 pr-4 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 w-72"
            placeholder="Search jobs..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
          />
        </div>
        <div className="flex items-center gap-2">
          {selected.size > 0 && (
            <Button
              variant="danger"
              size="sm"
              onClick={handleBulkDelete}
              loading={bulkDeleting}
            >
              Delete {selected.size} selected
            </Button>
          )}
          <Button icon={<Plus className="w-4 h-4" />} onClick={() => setCreateOpen(true)}>New Job</Button>
        </div>
      </div>

      <Card padding={false}>
        {loading ? (
          <div className="flex justify-center py-12"><Spinner /></div>
        ) : jobs.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <p className="text-lg font-medium mb-1">No jobs yet</p>
            <p className="text-sm">Create your first job to get started.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-4 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={selected.size === jobs.length && jobs.length > 0}
                    onChange={e => setSelected(e.target.checked ? new Set(jobs.map(j => j.id)) : new Set())}
                    className="rounded"
                  />
                </th>
                {['Name', 'Type', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jobs.map(job => (
                <tr
                  key={job.id}
                  className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer"
                  onClick={() => navigate(`/jobs/${job.id}`)}
                >
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.has(job.id)}
                      onChange={() => toggleSelect(job.id)}
                      className="rounded"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{job.name}</p>
                    {job.description && <p className="text-xs text-gray-500 truncate max-w-xs">{job.description}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={typeColors[job.job_type] ?? 'gray'}>{job.job_type}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={job.is_active ? 'green' : 'gray'}>{job.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                      <button onClick={() => handleRun(job.id)} className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600" title="Run">
                        {runningId === job.id ? <Spinner className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                      <button onClick={() => handleClone(job.id)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title="Clone"><Copy className="w-4 h-4" /></button>
                      <button onClick={() => handleDelete(job.id)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" title="Delete"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
            <p className="text-sm text-gray-500">Page {page} of {totalPages} · {total} total</p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <Button variant="secondary" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Job" size="lg">
        <JobForm onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} />
      </Modal>
    </div>
  )
}
