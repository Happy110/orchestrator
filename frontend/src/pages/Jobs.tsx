import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { jobsApi } from '../api/jobs'
import { useHasPermission } from '../hooks/usePermissions'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Spinner } from '../components/ui/Spinner'
import { TableSkeleton } from '../components/ui/Skeleton'
import type { Job } from '../types'
import { Plus, Play, Copy, Trash2, Search, Briefcase } from 'lucide-react'

export function Jobs() {
  const navigate = useNavigate()
  const canEdit = useHasPermission('jobs', 'edit')
  const canDelete = useHasPermission('jobs', 'delete')
  const [jobs, setJobs] = useState<Job[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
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
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#59636e]" />
          <input
            className="pl-8 pr-4 py-1.5 rounded-md border border-[#d1d9e0] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0969da]/30 focus:border-[#0969da] w-72"
            placeholder="Search jobs…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
          />
        </div>
        <div className="flex items-center gap-2">
          {selected.size > 0 && (
            <Button variant="danger" size="sm" onClick={handleBulkDelete} loading={bulkDeleting}>
              Delete {selected.size} selected
            </Button>
          )}
          <Button icon={<Plus className="w-3.5 h-3.5" />} onClick={() => navigate('/jobs/new')} disabled={!canEdit}>New Job</Button>
        </div>
      </div>

      <Card padding={false}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#d1d9e0] bg-[#f6f8fa]">
              <th className="px-4 py-2.5 w-8">
                <input
                  type="checkbox"
                  checked={selected.size === jobs.length && jobs.length > 0}
                  onChange={e => setSelected(e.target.checked ? new Set(jobs.map(j => j.id)) : new Set())}
                  className="rounded"
                />
              </th>
              {['Name', 'Type', 'Status', 'Actions'].map(h => (
                <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e] uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="p-0">
                  <TableSkeleton rows={6} cols={5} />
                </td>
              </tr>
            ) : jobs.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <div className="py-16 text-center">
                    <Briefcase className="w-10 h-10 text-[#d1d9e0] mx-auto mb-3" />
                    <p className="text-sm font-semibold text-[#1f2328] mb-1">No jobs yet</p>
                    <p className="text-xs text-[#59636e]">Create your first job to get started.</p>
                  </div>
                </td>
              </tr>
            ) : (
              jobs.map(job => (
                <tr
                  key={job.id}
                  className="border-b border-[#d1d9e0] last:border-0 hover:bg-[#f6f8fa] cursor-pointer transition-colors"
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
                    <p className="font-medium text-[#1f2328]">{job.name}</p>
                    {job.description && <p className="text-xs text-[#59636e] truncate max-w-xs mt-0.5">{job.description}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={typeColors[job.job_type] ?? 'gray'}>{job.job_type}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge color={job.is_active ? 'green' : 'gray'}>{job.is_active ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                      <button onClick={() => handleRun(job.id)} disabled={!canEdit} className="p-1.5 rounded-md hover:bg-[#ddf4ff] text-[#0969da] transition-colors disabled:opacity-30 disabled:cursor-not-allowed" title="Run">
                        {runningId === job.id ? <Spinner className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button onClick={() => handleClone(job.id)} disabled={!canEdit} className="p-1.5 rounded-md hover:bg-[#eff2f5] text-[#59636e] transition-colors disabled:opacity-30 disabled:cursor-not-allowed" title="Clone"><Copy className="w-3.5 h-3.5" /></button>
                      <button onClick={() => handleDelete(job.id)} disabled={!canDelete} className="p-1.5 rounded-md hover:bg-[#ffebe9] text-[#59636e] hover:text-[#cf222e] transition-colors disabled:opacity-30 disabled:cursor-not-allowed" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-[#d1d9e0]">
            <p className="text-sm text-[#59636e]">Page {page} of {totalPages} · {total} total</p>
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
