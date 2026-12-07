import { CheckCircle2, Loader2, XCircle, Clock, MinusCircle, Ban, Activity } from 'lucide-react'

type Status = string

const CFG: Record<string, { icon: React.ElementType; cls: string }> = {
  Succeeded: { icon: CheckCircle2, cls: 'bg-[#166F38]/10 text-[#166F38] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]' },
  succeeded: { icon: CheckCircle2, cls: 'bg-[#166F38]/10 text-[#166F38] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]' },
  success:   { icon: CheckCircle2, cls: 'bg-[#166F38]/10 text-[#166F38] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]' },
  Running:   { icon: Loader2,      cls: 'bg-[#8A5300]/10 text-[#8A5300] dark:bg-[#FBBF24]/10 dark:text-[#FBBF24]' },
  running:   { icon: Loader2,      cls: 'bg-[#8A5300]/10 text-[#8A5300] dark:bg-[#FBBF24]/10 dark:text-[#FBBF24]' },
  Failed:    { icon: XCircle,      cls: 'bg-[#B81C34]/10 text-[#B81C34] dark:bg-[#FF6B7A]/10 dark:text-[#FF6B7A]' },
  failed:    { icon: XCircle,      cls: 'bg-[#B81C34]/10 text-[#B81C34] dark:bg-[#FF6B7A]/10 dark:text-[#FF6B7A]' },
  Queued:    { icon: Clock,        cls: 'bg-[#4338CA]/10 text-[#4338CA] dark:bg-[#A5B4FC]/10 dark:text-[#A5B4FC]' },
  queued:    { icon: Clock,        cls: 'bg-[#4338CA]/10 text-[#4338CA] dark:bg-[#A5B4FC]/10 dark:text-[#A5B4FC]' },
  pending:   { icon: Clock,        cls: 'bg-[#4338CA]/10 text-[#4338CA] dark:bg-[#A5B4FC]/10 dark:text-[#A5B4FC]' },
  Skipped:   { icon: MinusCircle,  cls: 'bg-[#566178]/10 text-[#566178] dark:bg-[#8793B0]/10 dark:text-[#8793B0]' },
  skipped:   { icon: MinusCircle,  cls: 'bg-[#566178]/10 text-[#566178] dark:bg-[#8793B0]/10 dark:text-[#8793B0]' },
  Cancelled: { icon: Ban,          cls: 'bg-[#566178]/10 text-[#566178] dark:bg-[#8793B0]/10 dark:text-[#8793B0]' },
  cancelled: { icon: Ban,          cls: 'bg-[#566178]/10 text-[#566178] dark:bg-[#8793B0]/10 dark:text-[#8793B0]' },
  Active:    { icon: Activity,     cls: 'bg-[#166F38]/10 text-[#166F38] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]' },
  active:    { icon: Activity,     cls: 'bg-[#166F38]/10 text-[#166F38] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]' },
  Inactive:  { icon: MinusCircle,  cls: 'bg-[#566178]/10 text-[#566178] dark:bg-[#8793B0]/10 dark:text-[#8793B0]' },
  inactive:  { icon: MinusCircle,  cls: 'bg-[#566178]/10 text-[#566178] dark:bg-[#8793B0]/10 dark:text-[#8793B0]' },
}

function capitalize(s: string) { return s.charAt(0).toUpperCase() + s.slice(1) }

export function StatusChip({ status, size = 'sm' }: { status: Status; size?: 'xs' | 'sm' | 'md' }) {
  const cfg = CFG[status] ?? { icon: Activity, cls: 'bg-[#566178]/10 text-[#566178] dark:bg-[#8793B0]/10 dark:text-[#8793B0]' }
  const Icon = cfg.icon
  const pad = size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : size === 'md' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs'
  const isRunning = status === 'Running' || status === 'running'
  return (
    <span className={`inline-flex items-center gap-1 font-semibold rounded-full ${pad} ${cfg.cls}`}>
      <Icon className={`flex-shrink-0 ${size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3'} ${isRunning ? 'animate-spin' : ''}`} />
      {capitalize(status)}
    </span>
  )
}
