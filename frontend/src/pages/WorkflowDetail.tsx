import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { workflowsApi } from '../api/workflows'
import { jobsApi } from '../api/jobs'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { WorkflowBuilder } from '../components/WorkflowBuilder'
import { Spinner } from '../components/ui/Spinner'
import type { Workflow, Job, WorkflowDefinition } from '../types'
import { ArrowLeft, Play, Save } from 'lucide-react'

export function WorkflowDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [workflow, setWorkflow] = useState<Workflow | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!id) return
    Promise.all([workflowsApi.get(Number(id)), jobsApi.list({ size: 100 })]).then(([w, j]) => {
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

  const handleSave = async (def: WorkflowDefinition) => {
    if (!workflow) return
    await workflowsApi.update(workflow.id, { definition: def })
    setEditing(false)
    setWorkflow(w => w ? { ...w, definition: def } : w)
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>
  if (!workflow) return <p>Workflow not found.</p>

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button onClick={() => navigate('/workflows')} className="p-2 rounded-lg hover:bg-gray-100"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1">
          <h2 className="text-xl font-bold text-gray-900">{workflow.name}</h2>
          {workflow.description && <p className="text-sm text-gray-500">{workflow.description}</p>}
        </div>
        <Button icon={<Play className="w-4 h-4" />} loading={running} onClick={handleRun}>Run Workflow</Button>
        <Button variant="secondary" icon={<Save className="w-4 h-4" />} onClick={() => setEditing(e => !e)}>
          {editing ? 'Cancel Edit' : 'Edit DAG'}
        </Button>
      </div>

      <Card>
        <h3 className="font-semibold mb-4 text-gray-900">DAG Visualization</h3>
        <WorkflowBuilder jobs={jobs} initial={workflow.definition} onSave={editing ? handleSave : () => {}} />
      </Card>
    </div>
  )
}
