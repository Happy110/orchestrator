import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { workflowsApi } from '../api/workflows'
import { jobsApi } from '../api/jobs'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { WorkflowBuilder } from '../components/WorkflowBuilder'
import { Spinner } from '../components/ui/Spinner'
import type { Workflow, Job, WorkflowDefinition } from '../types'
import { Plus, Play, Trash2 } from 'lucide-react'

export function Workflows() {
  const navigate = useNavigate()
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [step, setStep] = useState<'info' | 'builder'>('info')
  const [form, setForm] = useState({ name: '', description: '' })
  const [saving, setSaving] = useState(false)

  const fetchData = async () => {
    setLoading(true)
    const [w, j] = await Promise.all([workflowsApi.list({ size: 100 }), jobsApi.list({ size: 100 })])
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

  const handleCreate = async (def: WorkflowDefinition) => {
    setSaving(true)
    try {
      await workflowsApi.create({ ...form, definition: def, is_active: true })
      setCreateOpen(false)
      setStep('info')
      setForm({ name: '', description: '' })
      fetchData()
    } finally { setSaving(false) }
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => { setCreateOpen(true); setStep('info') }}>New Workflow</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {workflows.length === 0 ? (
          <div className="col-span-3">
            <Card><p className="text-center py-8 text-gray-500">No workflows yet.</p></Card>
          </div>
        ) : workflows.map(w => (
          <Card key={w.id} className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => navigate(`/workflows/${w.id}`)}>
            <div className="flex items-start justify-between mb-3">
              <h3 className="font-semibold text-gray-900">{w.name}</h3>
              <Badge color={w.is_active ? 'green' : 'gray'}>{w.is_active ? 'Active' : 'Inactive'}</Badge>
            </div>
            {w.description && <p className="text-sm text-gray-500 mb-3">{w.description}</p>}
            <p className="text-xs text-gray-400 mb-4">{w.definition.nodes.length} jobs · {w.definition.edges.length} dependencies</p>
            <div className="flex gap-2" onClick={e => e.stopPropagation()}>
              <Button size="sm" icon={<Play className="w-3 h-3" />} onClick={e => handleRun(w.id, e)}>Run</Button>
              <Button size="sm" variant="danger" icon={<Trash2 className="w-3 h-3" />} onClick={e => handleDelete(w.id, e)}>Delete</Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Workflow" size="xl">
        {step === 'info' ? (
          <div className="space-y-4">
            <Input label="Workflow Name *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            <Input label="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            <div className="flex gap-3 pt-2">
              <Button onClick={() => setStep('builder')} disabled={!form.name} className="flex-1">Next: Build DAG →</Button>
              <Button variant="secondary" onClick={() => setCreateOpen(false)} className="flex-1">Cancel</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">Build the job dependency graph for <strong>{form.name}</strong>.</p>
            <WorkflowBuilder jobs={jobs} onSave={handleCreate} />
            <Button variant="secondary" onClick={() => setStep('info')}>← Back</Button>
          </div>
        )}
      </Modal>
    </div>
  )
}
