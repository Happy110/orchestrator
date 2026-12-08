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
  last_execution?: {
    id: number
    status: string
    trigger: string
    created_at: string
    started_at?: string
    finished_at?: string
  } | null
  next_run?: string | null
  schedule_count?: number
  executions?: Array<{ status: string; started_at?: string }>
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

export type ControlNodeType =
  | 'if' | 'switch' | 'fail'
  | 'foreach' | 'until'
  | 'filter' | 'conditional_split' | 'derived_column' | 'validate'
  | 'set_var' | 'get_var'
  | 'fork' | 'join'
  | 'delay' | 'webhook' | 'notify'
  | 'try_catch' | 'retry_wrapper'
  | 'approve' | 'merge' | 'timer'
  | 'jsonpath' | 'template' | 'map_transform' | 'reduce_transform'
  | 'db_query' | 'file_op' | 'cache_op'
  | 'subflow' | 'emit_event' | 'wait_event'
  | 'counter' | 'checkpoint' | 'audit_log'
  | 'llm_call' | 'prompt_template' | 'classifier'
  | 'group' | 'sticky' | 'breakpoint'
export type WorkflowNodeType = 'job' | 'workflow' | ControlNodeType
export type EdgeCondition = 'on_success' | 'on_failure' | 'on_completion' | 'on_skipped'

export interface SwitchCase {
  id: string       // unique handle id
  label: string    // display name
  value: string    // value to match against
}

export interface IfNodeConfig {
  condition: string
}

export interface SwitchNodeConfig {
  expression: string
  cases: SwitchCase[]
}

export interface FailNodeConfig {
  error_message: string
  error_code: string
}

export interface WorkflowNode {
  id: string
  job_id?: number | null
  job_name?: string | null
  workflow_id?: number | null
  workflow_name?: string | null
  node_type?: WorkflowNodeType
  position: { x: number; y: number }
  config?: Record<string, any>
  label?: string | null
}

export interface WorkflowEdge {
  id: string
  source: string
  target: string
  source_handle?: string | null
  condition?: EdgeCondition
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
  is_template?: boolean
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
