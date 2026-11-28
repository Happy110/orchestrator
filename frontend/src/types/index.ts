export type JobType = 'shell' | 'python' | 'command' | 'powershell' | 'batch'
export type ExecutionStatus = 'pending' | 'running' | 'success' | 'failed' | 'cancelled'
export type VariableType = 'string' | 'integer' | 'boolean' | 'json' | 'secret'
export type VariableScope = 'global' | 'project'

export interface Job {
  id: number
  name: string
  description?: string
  job_type: JobType
  command?: string
  script_path?: string
  working_dir?: string
  env_vars: Record<string, string>
  is_active: boolean
  timeout: number
  max_retries: number
  retry_delay: number
  created_at: string
  updated_at: string
}

export interface Schedule {
  id: number
  job_id?: number | null
  workflow_id?: number | null
  target_type: string        // 'job' | 'workflow'
  target_name?: string | null
  cron_expression?: string
  interval_seconds?: number
  start_date?: string
  end_date?: string
  timezone: string
  is_enabled: boolean
  next_run?: string
  last_run?: string
  description?: string
  created_at?: string
  updated_at?: string
}

export interface WorkflowNode {
  id: string
  job_id?: number | null
  job_name?: string | null
  workflow_id?: number | null
  workflow_name?: string | null
  node_type?: 'job' | 'workflow'
  position: { x: number; y: number }
}

export interface WorkflowEdge {
  id: string
  source: string
  target: string
}

export interface WorkflowDefinition {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

export interface Workflow {
  id: number
  name: string
  description?: string
  definition: WorkflowDefinition
  is_active: boolean
  created_at: string
  updated_at?: string
  last_execution?: {
    id: number
    status: string
    triggered_by: string
    created_at: string
    started_at?: string
    finished_at?: string
  } | null
}

export interface Execution {
  id: number
  job_id: number
  job_name?: string
  workflow_name?: string
  workflow_execution_id?: number
  status: ExecutionStatus
  started_at?: string
  finished_at?: string
  duration_seconds?: number
  exit_code?: number
  stdout?: string
  stderr?: string
  trigger: string
  retry_count: number
  error_message?: string
}

export interface Variable {
  id: number
  name: string
  value: string
  var_type: VariableType
  scope: VariableScope
  description?: string
  is_encrypted: boolean
  created_at: string
}

export interface DashboardStats {
  total_jobs: number
  active_jobs: number
  total_workflows: number
  total_schedules: number
  active_schedules: number
  running_executions: number
  pending_executions: number
  executions_today: number
  succeeded_today: number
  failed_today: number
  success_rate: number | null
  avg_duration_seconds: number | null
  recent_executions: Execution[]
  upcoming_runs: unknown[]
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  size?: number
  page_size?: number
  pages?: number
}
