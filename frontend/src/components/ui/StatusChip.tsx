import { CheckCircle2, Loader2, XCircle, Clock, MinusCircle, Ban, Activity } from 'lucide-react'

type Status = string

const CFG: Record<string, { icon: React.ElementType; cls: string }> = {
  Succeeded: { icon: CheckCircle2, cls: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400' },
  succeeded: { icon: CheckCircle2, cls: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400' },
  success:   { icon: CheckCircle2, cls: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400' },
  Running:   { icon: Loader2,      cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400' },
  running:   { icon: Loader2,      cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400' },
  Failed:    { icon: XCircle,      cls: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400' },
  failed:    { icon: XCircle,      cls: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400' },
  Queued:    { icon: Clock,        cls: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-400' },
  queued:    { icon: Clock,        cls: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-400' },
  pending:   { icon: Clock,        cls: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-400' },
  Skipped:   { icon: MinusCircle,  cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
  skipped:   { icon: MinusCircle,  cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
  Cancelled: { icon: Ban,          cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
  cancelled: { icon: Ban,          cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
  Active:    { icon: Activity,     cls: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400' },
  active:    { icon: Activity,     cls: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400' },
  Inactive:  { icon: MinusCircle,  cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
  inactive:  { icon: MinusCircle,  cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
}

function capitalize(s: string) { return s.charAt(0).toUpperCase() + s.slice(1) }

export function StatusChip({ status, size = 'sm' }: { status: Status; size?: 'xs' | 'sm' | 'md' }) {
  const cfg = CFG[status] ?? { icon: Activity, cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' }
  const Icon = cfg.icon
  const pad = size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : size === 'md' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'
  const isRunning = status === 'Running' || status === 'running'
  return (
    <span className={`inline-flex items-center gap-1 font-medium rounded-full ${pad} ${cfg.cls}`}>
      <Icon className={`flex-shrink-0 ${size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3'} ${isRunning ? 'animate-spin' : ''}`} />
      {capitalize(status)}
    </span>
  )
}
