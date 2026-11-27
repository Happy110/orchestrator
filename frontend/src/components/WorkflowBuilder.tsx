import { useCallback, useState } from 'react'
import ReactFlow, {
  addEdge,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Connection,
  type Node,
  type Edge,
} from 'reactflow'
import 'reactflow/dist/style.css'
import { Button } from './ui/Button'
import type { Job, WorkflowDefinition } from '../types'
import { Plus } from 'lucide-react'

interface WorkflowBuilderProps {
  jobs: Job[]
  initial?: WorkflowDefinition
  onSave: (def: WorkflowDefinition) => void
}

export function WorkflowBuilder({ jobs, initial, onSave }: WorkflowBuilderProps) {
  const initialNodes: Node[] = (initial?.nodes ?? []).map(n => ({
    id: n.id,
    position: n.position,
    data: { label: n.job_name, job_id: n.job_id },
    type: 'default',
    style: { background: '#f0f4ff', border: '1px solid #818cf8', borderRadius: 8, padding: 10 },
  }))

  const initialEdges: Edge[] = (initial?.edges ?? []).map(e => ({
    id: e.id,
    source: e.source,
    target: e.target,
    animated: true,
  }))

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [selectedJob, setSelectedJob] = useState<number | ''>('')

  const onConnect = useCallback(
    (connection: Connection) => setEdges(eds => addEdge({ ...connection, animated: true }, eds)),
    [setEdges]
  )

  const addNode = () => {
    if (!selectedJob) return
    const job = jobs.find(j => j.id === Number(selectedJob))
    if (!job) return
    const id = `node-${Date.now()}`
    const newNode: Node = {
      id,
      position: { x: 150 + Math.random() * 200, y: 100 + nodes.length * 80 },
      data: { label: job.name, job_id: job.id },
      style: { background: '#f0f4ff', border: '1px solid #818cf8', borderRadius: 8, padding: 10 },
    }
    setNodes(ns => [...ns, newNode])
    setSelectedJob('')
  }

  const handleSave = () => {
    const def: WorkflowDefinition = {
      nodes: nodes.map(n => ({
        id: n.id,
        job_id: n.data.job_id,
        job_name: n.data.label,
        position: n.position,
      })),
      edges: edges.map(e => ({ id: e.id, source: e.source, target: e.target })),
    }
    onSave(def)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <select
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white"
          value={selectedJob}
          onChange={e => setSelectedJob(e.target.value ? Number(e.target.value) : '')}
        >
          <option value="">Select a job to add...</option>
          {jobs.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}
        </select>
        <Button type="button" onClick={addNode} icon={<Plus className="w-4 h-4" />} disabled={!selectedJob}>Add Job</Button>
        <Button type="button" onClick={handleSave} variant="primary">Save Workflow</Button>
      </div>
      <div style={{ height: 450, border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden' }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
        >
          <Background />
          <Controls />
          <MiniMap />
        </ReactFlow>
      </div>
      <p className="text-xs text-gray-500">Drag nodes to reposition. Connect nodes by dragging from one handle to another. Arrows represent dependencies (source runs before target).</p>
    </div>
  )
}
