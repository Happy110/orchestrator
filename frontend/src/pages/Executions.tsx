import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { executionsApi } from '../api/executions'
import { TableSkeleton } from '../components/ui/Skeleton'
import type { Execution } from '../types'
import {
  CheckCircle2, XCircle, Clock, Loader2, MinusCircle,
  SkipForward, ChevronRight, ChevronDown, Play, Terminal,
  GitBranch, Search, Download, Copy, WrapText, X, RefreshCw,
  List, BarChart2, AlertCircle,
} from 'lucide-react'
import { formatDistanceToNow, format } from 'date-fns'

// ── Design tokens ────────────────────────────────────────────────
const C = {
  bg: 'bg-[#F5F7FB] dark:bg-[#070A12]',
  surface: 'bg-white dark:bg-[#0E1422]',
  raised: 'bg-[#EDF1F8] dark:bg-[#151D30]',
  border: 'border-[#D5DCEA] dark:border-[#25304A]',
  text: 'text-[#0F1729] dark:text-[#EAF0FF]',
  muted: 'text-[#47536B] dark:text-[#9AA8C7]',
  accent: 'text-[#0F6E66] dark:text-[#5EEAD4]',
}

// ── Status helpers ───────────────────────────────────────────────
type ChipStatus = 'success' | 'failed' | 'running' | 'pending' | 'cancelled' | 'skipped' | string

function statusLabel(s: string): string {
  const map: Record<string, string> = {
    success: 'Succeeded', failed: 'Failed', running: 'Running',
    pending: 'Queued', cancelled: 'Cancelled', skipped: 'Skipped',
  }
  return map[s] ?? s
}

function StatusChip({ status }: { status: ChipStatus }) {
  const cfg: Record<string, { icon: React.ReactNode; cls: string }> = {
    success:   { icon: <CheckCircle2 className="w-3 h-3" />, cls: 'bg-[#166F38]/10 text-[#166F38] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]' },
    failed:    { icon: <XCircle className="w-3 h-3" />,      cls: 'bg-[#B81C34]/10 text-[#B81C34] dark:bg-[#FF6B7A]/10 dark:text-[#FF6B7A]' },
    running:   { icon: <Loader2 className="w-3 h-3 animate-spin" />, cls: 'bg-[#8A5300]/10 text-[#8A5300] dark:bg-[#FBBF24]/10 dark:text-[#FBBF24]' },
    pending:   { icon: <Clock className="w-3 h-3" />,        cls: 'bg-[#4338CA]/10 text-[#4338CA] dark:bg-[#A5B4FC]/10 dark:text-[#A5B4FC]' },
    cancelled: { icon: <MinusCircle className="w-3 h-3" />,  cls: 'bg-[#47536B]/10 text-[#47536B] dark:bg-[#9AA8C7]/10 dark:text-[#9AA8C7]' },
    skipped:   { icon: <SkipForward className="w-3 h-3" />,  cls: 'bg-[#47536B]/10 text-[#47536B] dark:bg-[#9AA8C7]/10 dark:text-[#9AA8C7]' },
  }
  const { icon, cls } = cfg[status] ?? cfg.pending
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[8px] text-xs font-semibold ${cls}`}>
      {icon}{statusLabel(status)}
    </span>
  )
}

function relTime(dt?: string | null) {
  if (!dt) return '—'
  try { return formatDistanceToNow(new Date(dt), { addSuffix: true }) } catch { return '—' }
}
function exactTime(dt?: string | null) {
  if (!dt) return ''
  try { return format(new Date(dt), 'PPpp') } catch { return '' }
}
function duration(ex: Execution) {
  if (ex.duration_seconds != null) return `${ex.duration_seconds.toFixed(1)}s`
  if (ex.started_at && ex.status === 'running') {
    const secs = (Date.now() - new Date(ex.started_at).getTime()) / 1000
    return `${secs.toFixed(0)}s…`
  }
  return '—'
}

// ── Drawer ───────────────────────────────────────────────────────
function RunDrawer({ ex, onClose, onRefresh }: { ex: Execution; onClose: () => void; onRefresh: () => void }) {
  const [tab, setTab] = useState<'logs' | 'details'>('logs')
  const [logSearch, setLogSearch] = useState('')
  const [wrap, setWrap] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const logs = (ex as any).output ?? (ex as any).logs ?? ''
  const filteredLogs = logSearch ? logs.split('\n').filter((l: string) => l.toLowerCase().includes(logSearch.toLowerCase())).join('\n') : logs

  const handleCancel = async () => {
    setCancelling(true)
    try { await executionsApi.cancel(ex.id); onRefresh() } finally { setCancelling(false) }
  }
  const handleRetry = async () => {
    setRetrying(true)
    try { await executionsApi.retry(ex.id); onRefresh() } finally { setRetrying(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />
      <div className={`relative w-[480px] h-full flex flex-col shadow-2xl ${C.surface} border-l ${C.border}`}>
        {/* Header */}
        <div className={`flex items-center gap-3 px-5 py-4 border-b ${C.border} flex-shrink-0`}>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <StatusChip status={ex.status} />
              <span className={`text-sm font-semibold truncate ${C.text}`}>{ex.job_name ?? `Job #${ex.job_id}`}</span>
            </div>
            <p className={`text-xs mt-0.5 ${C.muted}`}>Run #{ex.id}</p>
          </div>
          <button onClick={onClose} className={`p-1.5 rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] ${C.muted}`}>
            <X className="w-4 h-4" />
          </button>
        </div>
        {/* Tabs */}
        <div className={`flex border-b ${C.border} flex-shrink-0`}>
          {(['logs', 'details'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-sm font-medium capitalize border-b-2 -mb-px transition-colors ${
                tab === t
                  ? `border-[#0F6E66] dark:border-[#5EEAD4] ${C.accent}`
                  : `border-transparent ${C.muted} hover:${C.text}`
              }`}>{t}</button>
          ))}
        </div>
        {/* Body */}
        <div className="flex-1 overflow-auto">
          {tab === 'logs' && (
            <div className="flex flex-col h-full">
              <div className={`flex items-center gap-2 px-3 py-2 border-b ${C.border} flex-shrink-0`}>
                <div className={`relative flex-1`}>
                  <Search className={`absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 ${C.muted}`} />
                  <input value={logSearch} onChange={e => setLogSearch(e.target.value)}
                    placeholder="Search logs…"
                    className={`w-full pl-7 pr-3 py-1 text-xs rounded-[8px] border ${C.border} ${C.surface} ${C.text} focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30`} />
                </div>
                <button onClick={() => setWrap(w => !w)} title="Toggle line wrap"
                  className={`p-1.5 rounded-[8px] text-xs ${wrap ? `${C.accent}` : C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]`}>
                  <WrapText className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => navigator.clipboard.writeText(logs)}
                  className={`p-1.5 rounded-[8px] ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]`} title="Copy logs">
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(logs)}`}
                  download={`run-${ex.id}.log`}
                  className={`p-1.5 rounded-[8px] ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]`} title="Download logs">
                  <Download className="w-3.5 h-3.5" />
                </a>
              </div>
              <pre className={`flex-1 overflow-auto p-4 text-xs font-mono leading-relaxed ${C.text} ${wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'}`}>
                {filteredLogs || <span className={C.muted}>No log output.</span>}
              </pre>
            </div>
          )}
          {tab === 'details' && (
            <div className="p-5 space-y-4">
              {[
                ['Status', <StatusChip key="s" status={ex.status} />],
                ['Exit code', <span key="e" className="font-mono text-xs">{(ex as any).exit_code ?? '—'}</span>],
                ['Trigger', <span key="tr" className="capitalize text-sm">{ex.trigger ?? 'Manual'}</span>],
                ['Started', <span key="st" title={exactTime(ex.started_at)} className="text-sm cursor-default">{relTime(ex.started_at)}</span>],
                ['Finished', <span key="fi" title={exactTime((ex as any).finished_at)} className="text-sm cursor-default">{relTime((ex as any).finished_at)}</span>],
                ['Duration', <span key="du" className="text-sm">{duration(ex)}</span>],
              ].map(([label, val]) => (
                <div key={String(label)} className="flex items-start gap-4">
                  <span className={`text-sm w-20 flex-shrink-0 ${C.muted}`}>{label}</span>
                  <span className={C.text}>{val as React.ReactNode}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {/* Footer actions */}
        <div className={`flex items-center gap-2 px-5 py-3 border-t ${C.border} flex-shrink-0`}>
          {ex.status === 'running' && (
            <button onClick={handleCancel} disabled={cancelling}
              className="px-3 py-1.5 text-xs font-semibold rounded-[8px] bg-[#B81C34]/10 text-[#B81C34] dark:bg-[#FF6B7A]/10 dark:text-[#FF6B7A] hover:opacity-80 disabled:opacity-50">
              {cancelling ? 'Cancelling…' : 'Cancel run'}
            </button>
          )}
          {['success', 'failed', 'cancelled'].includes(ex.status) && (
            <button onClick={handleRetry} disabled={retrying}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[8px] ${C.raised} ${C.text} hover:opacity-80 disabled:opacity-50`}>
              {retrying ? 'Starting…' : 'Run again'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Main ─────────────────────────────────────────────────────────
const STATUS_TABS = ['', 'running', 'failed', 'success', 'pending', 'cancelled'] as const
const TAB_LABEL: Record<string, string> = { '': 'All', running: 'Running', failed: 'Failed', success: 'Succeeded', pending: 'Queued', cancelled: 'Cancelled' }
const DATE_OPTIONS = ['today', 'yesterday', '7d', '30d'] as const
const DATE_LABEL: Record<string, string> = { today: 'Today', yesterday: 'Yesterday', '7d': 'Last 7 days', '30d': 'Last 30 days' }

export function Executions() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [executions, setExecutions] = useState<Execution[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState(searchParams.get('status') ?? '')
  const [dateRange, setDateRange] = useState<string>(searchParams.get('date') ?? 'today')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [drawer, setDrawer] = useState<Execution | null>(null)
  const [pendingCount, setPendingCount] = useState(0)
  const [view, setView] = useState<'list' | 'timeline'>('list')
  const prevCountRef = useRef(0)

  const fetchExecutions = useCallback(async (s = status) => {
    setLoading(true)
    try {
      const res = await executionsApi.list({ size: 100, status: s || undefined })
      setExecutions(res.items)
      setTotal(res.total)
    } finally { setLoading(false) }
  }, [status])

  useEffect(() => {
    fetchExecutions(status)
  }, [status])

  // Poll for new runs
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await executionsApi.list({ size: 10, status: undefined })
        const newCount = res.total - prevCountRef.current
        if (prevCountRef.current > 0 && newCount > 0) setPendingCount(newCount)
        prevCountRef.current = res.total
      } catch {}
    }, 15000)
    return () => clearInterval(interval)
  }, [])

  const changeStatus = (v: string) => {
    setStatus(v)
    const p: Record<string, string> = {}
    if (v) p.status = v
    if (dateRange !== 'today') p.date = dateRange
    setSearchParams(p)
  }

  const toggleExpand = (id: number) => setExpanded(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  // Build tree: workflow runs + their child job steps
  const workflowRuns: Execution[] = []
  const childMap = new Map<number, Execution[]>()
  const standaloneJobs: Execution[] = []

  executions.forEach(ex => {
    if ((ex as any).is_workflow_run || ex.job_id == null) {
      workflowRuns.push(ex)
    } else if (ex.workflow_execution_id) {
      const kids = childMap.get(ex.workflow_execution_id) ?? []
      kids.push(ex)
      childMap.set(ex.workflow_execution_id, kids)
    } else {
      standaloneJobs.push(ex)
    }
  })

  // Fall back: group by workflow_execution_id
  const wfIds = new Set(executions.filter(e => e.workflow_execution_id).map(e => e.workflow_execution_id!))
  const wfGroups = Array.from(wfIds).map(wid => ({
    id: wid,
    name: (executions.find(e => e.workflow_execution_id === wid && (e as any).workflow_name) as any)?.workflow_name ?? `Workflow run #${wid}`,
    steps: (childMap.get(wid) ?? []),
    status: (() => {
      const steps = childMap.get(wid) ?? []
      if (steps.some(s => s.status === 'running')) return 'running'
      if (steps.some(s => s.status === 'failed')) return 'failed'
      if (steps.every(s => s.status === 'success')) return 'success'
      return 'pending'
    })(),
  }))

  const filtered = [...standaloneJobs].filter(ex => !search || (ex.job_name ?? '').toLowerCase().includes(search.toLowerCase()))

  const wfRunCount = wfGroups.length
  const jobRunCount = standaloneJobs.length + wfGroups.reduce((acc, g) => acc + g.steps.length, 0)

  const thCls = `px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide ${C.muted}`

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className={`text-[28px] font-[600] ${C.text}`}>Runs</h1>
          {!loading && (
            <p className={`text-sm mt-0.5 ${C.muted}`}>
              {wfRunCount} workflow run{wfRunCount !== 1 ? 's' : ''} · {jobRunCount} job run{jobRunCount !== 1 ? 's' : ''}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className={`flex items-center rounded-[8px] border ${C.border} p-0.5`}>
            <button onClick={() => setView('list')} className={`px-3 py-1.5 rounded-[6px] text-xs font-medium flex items-center gap-1.5 transition-colors ${view === 'list' ? `${C.raised} ${C.text}` : C.muted}`}>
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button onClick={() => setView('timeline')} className={`px-3 py-1.5 rounded-[6px] text-xs font-medium flex items-center gap-1.5 transition-colors ${view === 'timeline' ? `${C.raised} ${C.text}` : C.muted}`}>
              <BarChart2 className="w-3.5 h-3.5" /> Timeline
            </button>
          </div>
          <button onClick={() => fetchExecutions(status)} className={`p-2 rounded-[8px] ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]`}>
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* New runs pill */}
      {pendingCount > 0 && (
        <button onClick={() => { setPendingCount(0); fetchExecutions(status) }}
          className={`flex items-center gap-2 mx-auto px-4 py-2 rounded-full text-sm font-semibold shadow-lg ${C.accent} bg-[#0F6E66]/10 dark:bg-[#5EEAD4]/10 border border-[#0F6E66]/20 dark:border-[#5EEAD4]/20 animate-bounce`}>
          <RefreshCw className="w-3.5 h-3.5" /> {pendingCount} new run{pendingCount > 1 ? 's' : ''}
        </button>
      )}

      {/* Status tabs */}
      <div className={`flex items-center gap-1 border-b ${C.border}`}>
        {STATUS_TABS.map(s => (
          <button key={s} onClick={() => changeStatus(s)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              status === s
                ? `border-[#0F6E66] dark:border-[#5EEAD4] ${C.accent}`
                : `border-transparent ${C.muted} hover:${C.text}`
            }`}>{TAB_LABEL[s]}</button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative">
          <Search className={`absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 ${C.muted}`} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search runs…"
            className={`pl-8 pr-3 py-1.5 text-sm rounded-[8px] border ${C.border} ${C.surface} ${C.text} focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30 w-56`} />
        </div>
        <div className="flex items-center gap-1">
          {DATE_OPTIONS.map(d => (
            <button key={d} onClick={() => setDateRange(d)}
              className={`px-3 py-1.5 text-xs rounded-[8px] font-medium transition-colors ${
                dateRange === d ? `${C.raised} ${C.text}` : `${C.muted} hover:${C.raised}`
              }`}>{DATE_LABEL[d]}</button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className={`rounded-[14px] border ${C.border} ${C.surface} overflow-hidden`}>
          <TableSkeleton rows={5} cols={5} />
        </div>
      ) : (
        <div className={`rounded-[14px] border ${C.border} ${C.surface} overflow-hidden`}>
          {executions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Play className={`w-10 h-10 ${C.muted} opacity-40`} />
              <p className={`text-sm font-semibold ${C.text}`}>No runs yet</p>
              <p className={`text-xs ${C.muted}`}>Runs appear here when you trigger a job or workflow.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className={`border-b ${C.border} ${C.raised}`}>
                  <th className={thCls}>Name</th>
                  <th className={thCls}>Status</th>
                  <th className={thCls}>Trigger</th>
                  <th className={thCls}>Started</th>
                  <th className={thCls}>Duration</th>
                </tr>
              </thead>
              <tbody>
                {/* Workflow groups */}
                {wfGroups.map(group => (
                  <>
                    <tr key={`wf-${group.id}`}
                      className={`border-b ${C.border} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] cursor-pointer transition-colors`}
                      onClick={() => toggleExpand(group.id)}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {expanded.has(group.id)
                            ? <ChevronDown className={`w-4 h-4 ${C.muted}`} />
                            : <ChevronRight className={`w-4 h-4 ${C.muted}`} />}
                          <GitBranch className={`w-3.5 h-3.5 ${C.accent}`} />
                          <span className={`font-semibold ${C.text}`}>{group.name}</span>
                          <span className={`text-xs ${C.muted}`}>· {group.steps.length} step{group.steps.length !== 1 ? 's' : ''}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3"><StatusChip status={group.status} /></td>
                      <td className={`px-4 py-3 text-xs ${C.muted}`}>Workflow</td>
                      <td className={`px-4 py-3 text-xs ${C.muted}`}>—</td>
                      <td className={`px-4 py-3 text-xs ${C.muted}`}>—</td>
                    </tr>
                    {expanded.has(group.id) && group.steps.map((step, i) => (
                      <tr key={`step-${step.id}`}
                        className={`border-b ${C.border} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] cursor-pointer`}
                        onClick={e => { e.stopPropagation(); setDrawer(step) }}>
                        <td className="px-4 py-3 pl-12">
                          <div className="flex items-center gap-2">
                            <span className={`text-xs w-5 text-right ${C.muted} font-mono`}>{i + 1}.</span>
                            <Terminal className={`w-3.5 h-3.5 ${C.muted}`} />
                            <span className={`text-sm ${C.text}`}>{step.job_name ?? `Job #${step.job_id}`}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3"><StatusChip status={step.status} /></td>
                        <td className={`px-4 py-3 text-xs ${C.muted}`}>Step</td>
                        <td className={`px-4 py-3 text-xs ${C.muted}`} title={exactTime(step.started_at)}>{relTime(step.started_at)}</td>
                        <td className={`px-4 py-3 text-xs ${C.muted} font-mono`}>{duration(step)}</td>
                      </tr>
                    ))}
                  </>
                ))}
                {/* Standalone job runs */}
                {filtered.map(ex => (
                  <tr key={`job-${ex.id}`}
                    className={`border-b ${C.border} last:border-0 hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] cursor-pointer transition-colors`}
                    onClick={() => setDrawer(ex)}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Terminal className={`w-3.5 h-3.5 ${C.muted}`} />
                        <span className={`text-sm ${C.text}`}>{ex.job_name ?? `Job #${ex.job_id}`}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusChip status={ex.status} /></td>
                    <td className={`px-4 py-3 text-xs capitalize ${C.muted}`}>{ex.trigger ?? 'Manual'}</td>
                    <td className={`px-4 py-3 text-xs ${C.muted}`} title={exactTime(ex.started_at)}>{relTime(ex.started_at)}</td>
                    <td className={`px-4 py-3 text-xs ${C.muted} font-mono`}>{duration(ex)}</td>
                  </tr>
                ))}
                {filtered.length === 0 && wfGroups.length === 0 && (
                  <tr><td colSpan={5} className="py-16 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <AlertCircle className={`w-8 h-8 ${C.muted} opacity-40`} />
                      <p className={`text-sm ${C.muted}`}>No runs match the current filters.</p>
                    </div>
                  </td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Drawer */}
      {drawer && (
        <RunDrawer ex={drawer} onClose={() => setDrawer(null)} onRefresh={() => fetchExecutions(status)} />
      )}
    </div>
  )
}
