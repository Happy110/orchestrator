import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { workflowsApi } from '../api/workflows'
import { jobsApi } from '../api/jobs'
import { WorkflowBuilder } from '../components/WorkflowBuilder'
import { Spinner } from '../components/ui/Spinner'
import type { Workflow, Job } from '../types'
import {
  ArrowLeft, Play, Pencil, GitBranch, Calendar, Activity, Layers,
} from 'lucide-react'
import { format } from 'date-fns'

export function WorkflowDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [workflow, setWorkflow] = useState<Workflow | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!id) return
    Promise.all([
      workflowsApi.get(Number(id)),
      jobsApi.list({ page: 1, size: 200 }),
    ]).then(([w, j]) => {
      setWorkflow(w)
      setJobs(j.items)
      setLoading(false)
    })
  }, [id])

  const handleRun = async () => {
    if (!workflow) return
    setRunning(true)
    try { await workflowsApi.run(workflow.id) }
    finally { setRunning(false) }
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>
  if (!workflow) return <p className="text-sm text-gray-500 pt-10 text-center">Workflow not found.</p>

  const nodeCount = workflow.definition?.nodes?.length ?? 0
  const edgeCount = workflow.definition?.edges?.length ?? 0

  return (
    <div className="space-y-5">

      {/* ---------------------------------------------------------------- */}
      {/* Header                                                            */}
      {/* ---------------------------------------------------------------- */}
      <div className="flex items-start gap-4">
        <button
          onClick={() => navigate('/workflows')}
          className="p-2 rounded-xl hover:bg-gray-100 transition-colors mt-0.5"
        >
          <ArrowLeft className="w-5 h-5 text-gray-500" />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <div className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center">
              <GitBranch className="w-4 h-4 text-indigo-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 truncate">{workflow.name}</h2>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${workflow.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
              {workflow.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>
          {workflow.description && (
            <p className="text-sm text-gray-500 ml-9">{workflow.description}</p>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={handleRun}
            disabled={running}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {running
              ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              : <Play className="w-4 h-4" />}
            Run Workflow
          </button>

          <button
            onClick={() => navigate(`/workflows/${id}/edit`)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
          >
            <Pencil className="w-4 h-4" />
            Edit DAG
          </button>
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Stat chips                                                         */}
      {/* ---------------------------------------------------------------- */}
      <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-sm">
          <Layers className="w-4 h-4" />
          <span className="font-semibold">{nodeCount}</span> job{nodeCount !== 1 ? 's' : ''}
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-purple-50 text-purple-700 text-sm">
          <Activity className="w-4 h-4" />
          <span className="font-semibold">{edgeCount}</span> connection{edgeCount !== 1 ? 's' : ''}
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gray-50 text-gray-600 text-sm">
          <Calendar className="w-4 h-4" />
          Created {format(new Date(workflow.created_at), 'dd MMM yyyy')}
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* DAG preview (read-only) + edit prompt                             */}
      {/* ---------------------------------------------------------------- */}
      <div className="rounded-2xl border border-gray-200 overflow-hidden bg-white shadow-sm">
        {/* Panel header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-50">
          <div>
            <h3 className="text-sm font-semibold text-gray-800">DAG Preview</h3>
            <p className="text-xs text-gray-400 mt-0.5">Read-only view — click Edit DAG for the full editor</p>
          </div>
          <button
            onClick={() => navigate(`/workflows/${id}/edit`)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-600 text-xs font-medium hover:bg-indigo-50 transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
            Open full editor
          </button>
        </div>

        {/* Read-only DAG */}
        {nodeCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center mb-4">
              <GitBranch className="w-7 h-7 text-indigo-400" />
            </div>
            <p className="text-sm font-medium text-gray-500 mb-1">No jobs added yet</p>
            <p className="text-xs text-gray-400 mb-5">Open the editor to build your workflow</p>
            <button
              onClick={() => navigate(`/workflows/${id}/edit`)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
            >
              <Pencil className="w-4 h-4" /> Build DAG
            </button>
          </div>
        ) : (
          <WorkflowBuilder
            jobs={jobs}
            initial={workflow.definition}
            onSave={async () => {}}
            readOnly
          />
        )}
      </div>

    </div>
  )
}
