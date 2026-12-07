import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dashboardApi } from '../api/dashboard'
import { workflowsApi } from '../api/workflows'
import type { DashboardStats, Workflow } from '../types'
import {
  CheckCircle2, AlertTriangle, RefreshCw, XCircle,
  Loader2, ArrowRight, ChevronDown,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

// ── Design tokens ────────────────────────────────────────────────────────────
const C = {
  bg:        'bg-[#F5F7FB] dark:bg-[#070A12]',
  surface:   'bg-white dark:bg-[#0E1422]',
  raised:    'bg-[#EDF1F8] dark:bg-[#151D30]',
  border:    'border border-[#D5DCEA] dark:border-[#25304A]',
  text:      'text-[#0F1729] dark:text-[#EAF0FF]',
  muted:     'text-[#47536B] dark:text-[#9AA8C7]',
  success:   'text-[#166F38] dark:text-[#4ADE80]',
  failed:    'text-[#B81C34] dark:text-[#FF6B7A]',
  running:   'text-[#8A5300] dark:text-[#FBBF24]',
  queued:    'text-[#4338CA] dark:text-[#A5B4FC]',
  accentBg:  'bg-[#0F6E66] dark:bg-[#5EEAD4]',
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function relTime(iso: string | undefined) {
  if (!iso) return '—'
  return formatDistanceToNow(new Date(iso), { addSuffix: true })
}

function StatusChip({ status }: { status: string }) {
  const s = status?.toLowerCase() ?? ''
  const cfg =
    s === 'success' || s === 'succeeded' ? { dot: 'bg-[#4ADE80]', text: 'text-[#166F38] dark:text-[#4ADE80]', bg: 'bg-[#D1FAE5] dark:bg-[#166F38]/20', label: 'Succeeded' } :
    s === 'failed'                        ? { dot: 'bg-[#FF6B7A]', text: 'text-[#B81C34] dark:text-[#FF6B7A]', bg: 'bg-[#FFE4E6] dark:bg-[#B81C34]/20', label: 'Failed' } :
    s === 'running'                       ? { dot: 'bg-[#FBBF24] animate-pulse', text: 'text-[#8A5300] dark:text-[#FBBF24]', bg: 'bg-[#FEF3C7] dark:bg-[#8A5300]/20', label: 'Running' } :
    s === 'pending' || s === 'queued'     ? { dot: 'bg-[#A5B4FC]', text: 'text-[#4338CA] dark:text-[#A5B4FC]', bg: 'bg-[#EEF2FF] dark:bg-[#4338CA]/20', label: 'Queued' } :
    s === 'cancelled'                     ? { dot: 'bg-[#9AA8C7]', text: 'text-[#47536B] dark:text-[#9AA8C7]', bg: 'bg-[#EDF1F8] dark:bg-[#25304A]', label: 'Cancelled' } :
    s === 'skipped'                       ? { dot: 'bg-[#9AA8C7]', text: 'text-[#47536B] dark:text-[#9AA8C7]', bg: 'bg-[#EDF1F8] dark:bg-[#25304A]', label: 'Skipped' } :
    { dot: 'bg-[#9AA8C7]', text: 'text-[#47536B] dark:text-[#9AA8C7]', bg: 'bg-[#EDF1F8] dark:bg-[#25304A]', label: status }
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cfg.dot}`} />
      {cfg.label}
    </span>
  )
}

function RunStrip({ runs }: { runs: { status: string }[] }) {
  const bars = runs.slice(-20)
  return (
    <div className="flex items-end gap-0.5 h-5">
      {bars.map((r, i) => {
        const s = r.status?.toLowerCase() ?? ''
        const col =
          s === 'success' || s === 'succeeded' ? 'bg-[#4ADE80]' :
          s === 'failed' ? 'bg-[#FF6B7A]' :
          s === 'running' ? 'bg-[#FBBF24]' :
          'bg-[#9AA8C7]'
        return <div key={i} className={`w-1.5 rounded-sm ${col}`} style={{ height: '100%' }} />
      })}
      {bars.length === 0 && <span className="text-[11px] text-[#9AA8C7]">No runs</span>}
    </div>
  )
}

function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[14px] p-5 animate-pulse">
      <div className="h-4 bg-[#EDF1F8] dark:bg-[#151D30] rounded w-32 mb-3" />
      <div className="h-8 bg-[#EDF1F8] dark:bg-[#151D30] rounded w-16 mb-2" />
      <div className="h-3 bg-[#EDF1F8] dark:bg-[#151D30] rounded w-24" />
    </div>
  )
}

type Range = '24h' | '7d' | '30d'
const RANGES: Range[] = ['24h', '7d', '30d']

export function Dashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState<Range>('24h')
  const [rangeOpen, setRangeOpen] = useState(false)

  const load = useCallback(async () => {
    const [s, w] = await Promise.all([
      dashboardApi.getStats(),
      workflowsApi.list({ size: 50 }).then(r => r.items),
    ])
    setStats(s)
    setWorkflows(w)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, 15000)
    return () => clearInterval(id)
  }, [load])

  const failed = useMemo(() =>
    stats ? stats.recent_executions.filter(e => e.status === 'failed') : []
  , [stats])

  const running = useMemo(() =>
    stats ? stats.recent_executions.filter(e => e.status === 'running') : []
  , [stats])

  const needsAttention = [...failed, ...running.filter(e => {
    if (!e.started_at) return false
    return (Date.now() - new Date(e.started_at).getTime()) > 60 * 60 * 1000
  })]

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-8 bg-[#EDF1F8] dark:bg-[#151D30] rounded w-20 animate-pulse" />
          <div className="h-8 bg-[#EDF1F8] dark:bg-[#151D30] rounded w-24 animate-pulse" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <SkeletonCard key={i} />)}
        </div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <XCircle className="w-10 h-10 text-[#FF6B7A]" />
        <p className={`text-sm ${C.muted}`}>Failed to load stats.</p>
        <button onClick={load} className="text-xs font-medium text-[#0F6E66] dark:text-[#5EEAD4] flex items-center gap-1">
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <h1 className={`text-[28px] font-[600] ${C.text}`}>Pulse</h1>
        <div className="relative">
          <button
            onClick={() => setRangeOpen(o => !o)}
            className={`flex items-center gap-2 text-sm font-medium px-3 py-1.5 rounded-lg border ${C.border} ${C.text} ${C.raised} hover:opacity-80 transition-opacity`}
          >
            {range} <ChevronDown className="w-3.5 h-3.5" />
          </button>
          {rangeOpen && (
            <div className={`absolute right-0 mt-1 w-24 rounded-lg shadow-lg ${C.surface} ${C.border} py-1 z-10`}>
              {RANGES.map(r => (
                <button
                  key={r}
                  onClick={() => { setRange(r); setRangeOpen(false) }}
                  className={`w-full text-left px-3 py-1.5 text-sm transition-colors ${C.muted} hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] ${range === r ? 'font-semibold text-[#0F6E66] dark:text-[#5EEAD4]' : ''}`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Health banner ── */}
      {needsAttention.length === 0 ? (
        <div className="flex items-center gap-2 px-4 py-3 rounded-[14px] bg-[#D1FAE5] dark:bg-[#166F38]/20 border border-[#A7F3D0] dark:border-[#166F38]/40">
          <CheckCircle2 className="w-4 h-4 text-[#166F38] dark:text-[#4ADE80] flex-shrink-0" />
          <span className="text-sm font-medium text-[#166F38] dark:text-[#4ADE80]">All systems healthy</span>
        </div>
      ) : (
        <div className={`rounded-[14px] border border-[#FFE4E6] dark:border-[#B81C34]/40 ${C.surface} overflow-hidden`}>
          <div className="flex items-center gap-2 px-4 py-3 bg-[#FFE4E6] dark:bg-[#B81C34]/20">
            <AlertTriangle className="w-4 h-4 text-[#B81C34] dark:text-[#FF6B7A] flex-shrink-0" />
            <span className="text-sm font-medium text-[#B81C34] dark:text-[#FF6B7A]">
              {needsAttention.length} item{needsAttention.length !== 1 ? 's' : ''} need attention
            </span>
          </div>
          <div className="divide-y divide-[#D5DCEA] dark:divide-[#25304A]">
            {needsAttention.map(ex => (
              <div key={ex.id} className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3">
                  <StatusChip status={ex.status} />
                  <span className={`text-sm font-medium ${C.text}`}>{ex.job_name ?? `Job #${ex.job_id}`}</span>
                  {ex.started_at && (
                    <span className={`text-xs ${C.muted}`} title={ex.started_at}>{relTime(ex.started_at)}</span>
                  )}
                </div>
                <button
                  onClick={() => navigate(`/executions/${ex.id}`)}
                  className="text-xs font-semibold px-3 py-1 rounded-lg bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] hover:opacity-80 transition-opacity"
                >
                  {ex.status === 'failed' ? 'View' : 'Cancel'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Count tiles ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Job runs today',      value: stats.executions_today,   color: 'text-[#0F6E66] dark:text-[#5EEAD4]', onClick: () => navigate('/executions') },
          { label: 'Workflow runs today', value: stats.total_workflows,    color: C.text,                                onClick: () => navigate('/workflows') },
          { label: 'Failed',              value: stats.failed_today,       color: 'text-[#B81C34] dark:text-[#FF6B7A]', onClick: () => navigate('/executions?status=failed') },
          { label: 'Running now',         value: stats.running_executions, color: 'text-[#8A5300] dark:text-[#FBBF24]', onClick: () => navigate('/executions?status=running') },
        ].map(({ label, value, color, onClick }) => (
          <button
            key={label}
            onClick={onClick}
            className={`text-left ${C.surface} rounded-[14px] border ${C.border} p-5 hover:border-[#0F6E66] dark:hover:border-[#5EEAD4] transition-colors`}
          >
            <p className={`text-xs font-medium ${C.muted} mb-1`}>{label}</p>
            <p className={`text-[28px] font-[600] tabular-nums ${color}`}>{value}</p>
          </button>
        ))}
      </div>

      {/* ── Flow health + Recent ── */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        {/* Flow health (60%) */}
        <div className={`xl:col-span-3 ${C.surface} rounded-[14px] ${C.border} overflow-hidden`}>
          <div className={`flex items-center justify-between px-5 py-3.5 border-b ${C.border}`}>
            <span className={`text-sm font-semibold ${C.text}`}>Flow health</span>
            <button onClick={() => navigate('/workflows')} className={`text-xs font-medium text-[#0F6E66] dark:text-[#5EEAD4] flex items-center gap-1`}>
              All flows <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {workflows.length === 0 ? (
            <div className={`flex flex-col items-center justify-center py-12 text-sm ${C.muted}`}>No flows yet</div>
          ) : (
            <div className="divide-y divide-[#D5DCEA] dark:divide-[#25304A]">
              {workflows.map(w => {
                const last = w.last_execution
                const succRate = last ? (last.status === 'success' || last.status === 'succeeded' ? 100 : 0) : null
                return (
                  <div key={w.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors cursor-pointer" onClick={() => window.open(`/workflows/${w.id}/edit`, '_blank')}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-medium ${C.text} truncate`}>{w.name}</span>
                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${w.is_active ? 'bg-[#D1FAE5] dark:bg-[#166F38]/20 text-[#166F38] dark:text-[#4ADE80]' : 'bg-[#EDF1F8] dark:bg-[#25304A] text-[#47536B] dark:text-[#9AA8C7]'}`}>
                          {w.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </div>
                    <RunStrip runs={last ? [last] : []} />
                    {succRate !== null ? (
                      <span className={`text-sm font-semibold tabular-nums ${C.success} w-12 text-right`}>{succRate}%</span>
                    ) : (
                      <span className={`text-xs ${C.muted} w-12 text-right`}>No runs</span>
                    )}
                    {last?.started_at ? (
                      <span className={`text-xs ${C.muted} w-20 text-right`} title={last.started_at}>{relTime(last.started_at)}</span>
                    ) : (
                      <span className={`text-xs ${C.muted} w-20 text-right`}>Never run</span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Today counts (40%) */}
        <div className={`xl:col-span-2 ${C.surface} rounded-[14px] ${C.border} overflow-hidden`}>
          <div className={`px-5 py-3.5 border-b ${C.border}`}>
            <span className={`text-sm font-semibold ${C.text}`}>Today</span>
          </div>
          {stats.recent_executions.length === 0 ? (
            <div className={`flex flex-col items-center justify-center py-12 text-sm ${C.muted}`}>No runs yet today</div>
          ) : (
            <div className="px-5 py-4 space-y-4">
              {[
                { label: 'Job runs',      value: stats.executions_today,   color: C.text },
                { label: 'Workflow runs', value: stats.total_workflows,    color: C.text },
                { label: 'Failed',        value: stats.failed_today,       color: stats.failed_today > 0 ? 'text-[#B81C34] dark:text-[#FF6B7A]' : C.text },
                { label: 'Running',       value: stats.running_executions, color: stats.running_executions > 0 ? 'text-[#8A5300] dark:text-[#FBBF24]' : C.text },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className={`text-sm ${C.muted}`}>{label}</span>
                  <span className={`text-sm font-semibold tabular-nums ${color}`}>{value}</span>
                </div>
              ))}
              {stats.success_rate != null && (
                <>
                  <div className={`h-px bg-[#D5DCEA] dark:bg-[#25304A]`} />
                  <div className="flex items-center justify-between">
                    <span className={`text-sm ${C.muted}`}>Success rate</span>
                    <span className={`text-sm font-semibold tabular-nums ${C.success}`}>{stats.success_rate.toFixed(1)}%</span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Recent executions ── */}
      <div className={`${C.surface} rounded-[14px] ${C.border} overflow-hidden`}>
        <div className={`flex items-center justify-between px-5 py-3.5 border-b ${C.border}`}>
          <div className="flex items-center gap-2">
            <span className={`text-sm font-semibold ${C.text}`}>Recent executions</span>
            <span className="flex items-center gap-1 text-[11px] text-[#166F38] dark:text-[#4ADE80]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse" /> Live
            </span>
          </div>
          <button onClick={() => navigate('/executions')} className="text-xs font-medium text-[#0F6E66] dark:text-[#5EEAD4] flex items-center gap-1">
            View all <ArrowRight className="w-3 h-3" />
          </button>
        </div>
        {stats.recent_executions.length === 0 ? (
          <div className={`flex flex-col items-center justify-center py-12 text-sm ${C.muted}`}>No runs yet today</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={`border-b ${C.border} bg-[#EDF1F8] dark:bg-[#151D30]`}>
                  {['Name', 'Status', 'Started', 'Duration'].map(h => (
                    <th key={h} className={`text-left px-5 py-2.5 text-xs font-semibold uppercase tracking-wide ${C.muted}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className={`divide-y divide-[#D5DCEA] dark:divide-[#25304A]`}>
                {stats.recent_executions.map(ex => (
                  <tr
                    key={ex.id}
                    className="hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] cursor-pointer transition-colors"
                    onClick={() => navigate(`/executions/${ex.id}`)}
                  >
                    <td className={`px-5 py-3.5 font-medium ${C.text}`}>{ex.job_name ?? `Job #${ex.job_id}`}</td>
                    <td className="px-5 py-3.5"><StatusChip status={ex.status} /></td>
                    <td className={`px-5 py-3.5 text-xs ${C.muted}`} title={ex.started_at}>{relTime(ex.started_at)}</td>
                    <td className={`px-5 py-3.5 text-xs font-mono ${C.muted}`}>
                      {ex.duration_seconds != null ? `${ex.duration_seconds.toFixed(1)}s` : (
                        ex.status === 'running' ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FBBF24]" /> : '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
