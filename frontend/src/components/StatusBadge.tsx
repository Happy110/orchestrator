import { Badge } from './ui/Badge'
import type { ExecutionStatus } from '../types'

const config: Record<ExecutionStatus, { label: string; color: 'green' | 'red' | 'yellow' | 'gray' | 'blue' }> = {
  success: { label: 'Success', color: 'green' },
  failed: { label: 'Failed', color: 'red' },
  running: { label: 'Running', color: 'yellow' },
  pending: { label: 'Pending', color: 'gray' },
  cancelled: { label: 'Cancelled', color: 'blue' },
}

export function StatusBadge({ status }: { status: ExecutionStatus }) {
  const c = config[status] ?? { label: status, color: 'gray' as const }
  return <Badge color={c.color}>{c.label}</Badge>
}
