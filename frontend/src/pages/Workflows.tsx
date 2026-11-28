import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { workflowsApi } from '../api/workflows'
import { jobsApi } from '../api/jobs'
import { Button } from '../components/ui/Button'
import { Spinner } from '../components/ui/Spinner'
import type { Workflow, Job } from '../types'
import { Plus, Play, Trash2, GitBranch, Link2, Layers, Clock, ChevronRight } from 'lucide-react'
import { format } from 'date-fns'

const TYPE_COLORS = [
  'bg-indigo-500', 'bg-violet-500', 'bg-blue-500',
  'bg-teal-500',   'bg-pink-500',   'bg-amber-500',
]

function WorkflowRow({ w, colorCls, onRun, onDelete, onClick }: {
  w: Workflow
  colorCls: string
  onRun: (e: React.MouseEvent) => void
  onDelete: (e: React.MouseEvent) => void
  onClick: () => void
}) {
  return (
    <tr
      onClick={onClick}
      className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors group"
    >
      {/* Icon + name */}
      <td className="px-5 py-4">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-xl ${colorCls} flex items-center justify-center flex-shrink-0`}>
            <GitBranch className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900 group-hover:text-indigo-700 transition-colors">
              {w.name}
            </p>
            {w.description && (
              <p className="text-xs text-gray-400 mt-0.5 max-w-xs truncate">{w.description}</p>
            )}
          </div>
        </div>
      </td>

      {/* Status */}
      <td className="px-4 py-4">
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${
          w.is_active
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-gray-100 text-gray-500'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${w.is_active ? 'bg-emerald-500' : 'bg-gray-400'}`} />
          {w.is_active ? 'Active' : 'Inactive'}
        </span>
      </td>

      {/* Jobs */}
      <td className="px-4 py-4">
        <div className="flex items-center gap-1.5 text-sm text-gray-700">
          <Layers className="w-4 h-4 text-indigo-400" />
          <span className="font-semibold">{w.definition.nodes.length}</span>
          <span className="text-gray-400">jobs</span>
        </div>
      </td>

      {/* Dependencies */}
      <td className="px-4 py-4">
        <div className="flex items-center gap-1.5 text-sm text-gray-700">
          <Link2 className="w-4 h-4 text-purple-400" />
          <span className="font-semibold">{w.definition.edges.length}</span>
          <span className="text-gray-400">deps</span>
        </div>
      </td>

      {/* Created */}
      <td className="px-4 py-4">
        <div className="flex items-center gap-1.5 text-xs text-gray-400">
          <Clock className="w-3.5 h-3.5" />
          {w.created_at ? format(new Date(w.created_at), 'MMM d, HH:mm') : '—'}
        </div>
      </td>

      {/* Actions */}
      <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <button
            onClick={onRun}
            className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white transition-colors"
          >
            <Play className="w-3 h-3" /> Run
          </button>
          <button
            onClick={onDelete}
            className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 transition-colors"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </td>

      <td className="pr-4">
        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-indigo-500 transition-colors" />
      </td>
    </tr>
  )
}

export function Workflows() {
  const navigate = useNavigate()
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  // jobs fetched only to warm the cache; editor fetches its own
  const [_jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)

  const fetchData = async () => {
    setLoading(true)
    const [w, j] = await Promise.all([
      workflowsApi.list({ size: 100 }),
      jobsApi.list({ size: 100 }),
    ])
    setWorkflows(w.items)
    setJobs(j.items)
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [])

  const handleRun = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation()
    await workflowsApi.run(id)
    fetchData()
  }

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!confirm('Delete this workflow?')) return
    await workflowsApi.delete(id)
    fetchData()
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          {workflows.length} workflow{workflows.length !== 1 ? 's' : ''}
        </p>
        <Button
          icon={<Plus className="w-4 h-4" />}
          onClick={() => navigate('/workflows/new')}
        >
          New Workflow
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {workflows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center mb-4">
              <GitBranch className="w-7 h-7 text-indigo-400" />
            </div>
            <p className="text-base font-semibold text-gray-700 mb-1">No workflows yet</p>
            <p className="text-sm text-gray-400 mb-5">Chain jobs into a DAG with run-order dependencies.</p>
            <Button
              icon={<Plus className="w-4 h-4" />}
              onClick={() => navigate('/workflows/new')}
            >
              Create your first workflow
            </Button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                {['Workflow', 'Status', 'Jobs', 'Dependencies', 'Created', 'Actions', ''].map(h => (
                  <th
                    key={h}
                    className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide first:pl-5"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {workflows.map((w, i) => (
                <WorkflowRow
                  key={w.id}
                  w={w}
                  colorCls={TYPE_COLORS[i % TYPE_COLORS.length]}
                  onClick={() => navigate(`/workflows/${w.id}`)}
                  onRun={e => handleRun(w.id, e)}
                  onDelete={e => handleDelete(w.id, e)}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
