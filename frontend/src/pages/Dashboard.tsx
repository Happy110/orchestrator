import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { dashboardApi } from '../api/dashboard'
import { workflowsApi } from '../api/workflows'
import { schedulesApi } from '../api/schedules'
import type { DashboardStats, Workflow, Schedule } from '../types'
import {
  CheckCircle2, AlertTriangle, XCircle, Loader2,
  ArrowRight, RefreshCw, Activity,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

// ── Helpers ──────────────────────────────────────────────────────────────────
function relTime(iso: string | null | undefined) {
  if (!iso) return '—'
  try { return formatDistanceToNow(new Date(iso), { addSuffix: true }) }
  catch { return '—' }
}

function fmtDuration(s: number | null | undefined) {
  if (s == null) return '—'
  if (s < 60) return `${s.toFixed(1)}s`
  return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`
}

// Status → color for the 12×12 run squares
function runColor(status: string) {
  const s = status?.toLowerCase() ?? ''
  if (s === 'success' || s === 'succeeded') return 'bg-green-500'
  if (s === 'failed') return 'bg-red-400'
  if (s === 'running') return 'bg-amber-400 animate-pulse'
  return 'bg-gray-300 dark:bg-gray-600'
}

function StatusChip({ status }: { status: string }) {
  const s = status?.toLowerCase() ?? ''
  const cfg =
    s === 'success' || s === 'succeeded'
      ? { cls: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-400', label: 'Succeeded' }
    : s === 'failed'
      ? { cls: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400', label: 'Failed' }
    : s === 'running'
      ? { cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400', label: 'Running' }
    : s === 'pending' || s === 'queued'
      ? { cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400', label: 'Queued' }
    : { cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400', label: status }
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${cfg.cls}`}>
      {cfg.label}
    </span>
  )
}

// Skeleton row for loading state
function SkeletonRow({ cols = 4 }: { cols?: number }) {
  return (
    <tr className="border-b border-gray-100 dark:border-gray-800">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-5 py-4">
          <div className="h-3.5 bg-gray-100 dark:bg-gray-800 rounded animate-pulse" style={{ width: `${60 + (i * 20) % 40}%` }} />
        </td>
      ))}
    </tr>
  )
}

type Range = '24h' | '7d' | '30d'
const RANGES: Range[] = ['24h', '7d', '30d']

export function Dashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [range, setRange] = useState<Range>('24h')

  const load = useCallback(async () => {
    try {
      setError(false)
      const [s, w, sc] = await Promise.all([
        dashboardApi.getStats(),
        workflowsApi.list({ size: 50 }).then(r => r.items),
        schedulesApi.list().catch(() => [] as Schedule[]),
      ])
      setStats(s)
      setWorkflows(w)
      setSchedules(Array.isArray(sc) ? sc : (sc as any)?.items ?? [])
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, 15000)
    return () => clearInterval(id)
  }, [load])

  // Build a next_run lookup by workflow_id from schedules
  const nextRunByWorkflow = useMemo(() => {
    const map: Record<number, string> = {}
    for (const sc of schedules) {
      if (sc.workflow_id && sc.next_run && sc.is_enabled) {
        const existing = map[sc.workflow_id]
        if (!existing || sc.next_run < existing) {
          map[sc.workflow_id] = sc.next_run
        }
      }
    }
    return map
  }, [schedules])

  const failedExecs = useMemo(() =>
    stats ? stats.recent_executions.filter(e => e.status === 'failed') : [], [stats])

  const stuckExecs = useMemo(() =>
    stats ? stats.recent_executions.filter(e => {
      if (e.status !== 'running' || !e.started_at) return false
      return (Date.now() - new Date(e.started_at).getTime()) > 60 * 60 * 1000 // >1h
    }) : [], [stats])

  const needsAttention = [...failedExecs, ...stuckExecs]

  // ── Loading ──────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="h-7 w-24 bg-gray-100 dark:bg-gray-800 rounded animate-pulse" />
          <div className="h-8 w-32 bg-gray-100 dark:bg-gray-800 rounded-lg animate-pulse" />
        </div>
        <div className="h-11 bg-gray-100 dark:bg-gray-800 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-6 space-y-4">
            {[1,2,3,4].map(i => (
              <div key={i} className="flex justify-between">
                <div className="h-4 w-20 bg-gray-100 dark:bg-gray-800 rounded animate-pulse" />
                <div className="h-4 w-10 bg-gray-100 dark:bg-gray-800 rounded animate-pulse" />
              </div>
            ))}
          </div>
          <div className="xl:col-span-2 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <table className="w-full"><tbody>{[1,2,3].map(i => <SkeletonRow key={i} cols={5} />)}</tbody></table>
          </div>
        </div>
      </div>
    )
  }

  // ── Error ────────────────────────────────────────────────────────────────
  if (error || !stats) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <XCircle className="w-10 h-10 text-red-400" />
        <p className="text-sm text-gray-500 dark:text-gray-400">Failed to load overview.</p>
        <button onClick={load} className="text-sm font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5 hover:underline">
          <RefreshCw className="w-3.5 h-3.5" /> Retry
        </button>
      </div>
    )
  }

  const successRate = stats.success_rate != null ? stats.success_rate : null

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">Overview</h1>
        {/* Range picker — visual only for now; range stored in state for future API use */}
        <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-0.5 rounded-lg">
          {RANGES.map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                range === r
                  ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* ── Attention banner ── */}
      {needsAttention.length === 0 ? (
        <div className="flex items-center gap-2.5 px-4 py-2.5 bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 rounded-xl">
          <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400 flex-shrink-0" />
          <span className="text-sm font-medium text-green-700 dark:text-green-400">All pipelines healthy</span>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-900 border border-red-200 dark:border-red-800 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2.5 px-4 py-2.5 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
            <span className="text-sm font-semibold text-red-700 dark:text-red-400">
              {needsAttention.length} item{needsAttention.length !== 1 ? 's' : ''} need attention
            </span>
          </div>
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {needsAttention.map(ex => (
              <div key={ex.id} className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <StatusChip status={ex.status} />
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                    {ex.job_name ?? ex.workflow_name ?? `Run #${ex.id}`}
                  </span>
                  {ex.started_at && (
                    <span className="text-xs text-gray-400 dark:text-gray-500 flex-shrink-0" title={ex.started_at}>
                      {relTime(ex.started_at)}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => navigate(`/executions/${ex.id}`)}
                  className="ml-4 flex-shrink-0 text-xs font-medium px-3 py-1 rounded-lg bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 hover:opacity-80 transition-opacity"
                >
                  {ex.status === 'failed' ? 'View' : ex.status === 'running' ? 'Cancel' : 'View'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Main content: Today + Pipeline health ── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* Today panel (30%) */}
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700">
          <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800">
            <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">Today</span>
          </div>
          {stats.executions_today === 0 && stats.running_executions === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2">
              <Activity className="w-7 h-7 text-gray-300 dark:text-gray-600" />
              <p className="text-sm text-gray-400 dark:text-gray-500">No runs yet today</p>
            </div>
          ) : (
            <div className="px-5 py-4 space-y-5">
              {/* Each row: label + value with subtle left accent border */}
              {[
                {
                  label: 'Runs',
                  value: stats.executions_today,
                  valueClass: 'text-gray-900 dark:text-gray-100',
                },
                {
                  label: 'Failed',
                  value: stats.failed_today,
                  valueClass: stats.failed_today > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-gray-900 dark:text-gray-100',
                },
                {
                  label: 'Running',
                  value: stats.running_executions,
                  valueClass: stats.running_executions > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-gray-900 dark:text-gray-100',
                },
              ].map(({ label, value, valueClass }) => (
                <div key={label} className="flex items-baseline justify-between pl-3 border-l-2 border-gray-200 dark:border-gray-700">
                  <span className="text-sm text-gray-500 dark:text-gray-400">{label}</span>
                  <span className={`text-xl font-semibold tabular-nums ${valueClass}`}>{value}</span>
                </div>
              ))}

              {successRate != null && (
                <>
                  <div className="border-t border-gray-100 dark:border-gray-800" />
                  <div className="flex items-baseline justify-between pl-3 border-l-2 border-green-300 dark:border-green-700">
                    <span className="text-sm text-gray-500 dark:text-gray-400">Success rate</span>
                    <span className="text-xl font-semibold tabular-nums text-green-600 dark:text-green-400">
                      {successRate.toFixed(0)}%
                    </span>
                  </div>
                </>
              )}

              {stats.avg_duration_seconds != null && (
                <div className="flex items-baseline justify-between pl-3 border-l-2 border-gray-200 dark:border-gray-700">
                  <span className="text-sm text-gray-500 dark:text-gray-400">Avg duration</span>
                  <span className="text-sm font-medium tabular-nums text-gray-500 dark:text-gray-400">
                    {fmtDuration(stats.avg_duration_seconds)}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-800">
            <Link to="/executions" className="text-xs font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline">
              View all runs <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Pipeline health (70%) */}
        <div className="xl:col-span-2 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-800">
            <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">Pipeline health</span>
            <Link to="/workflows" className="text-xs font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline">
              All pipelines <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {workflows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2">
              <Activity className="w-7 h-7 text-gray-300 dark:text-gray-600" />
              <p className="text-sm text-gray-400 dark:text-gray-500">No pipelines yet</p>
              <Link to="/workflows" className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                Create a pipeline
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-800">
                    <th className="text-left px-5 py-2.5 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide">Pipeline</th>
                    {/* NOTE: last 7 runs requires a per-workflow execution history endpoint
                        (not yet available). Currently shows the single last_execution. */}
                    <th className="text-left px-5 py-2.5 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide">Last runs</th>
                    <th className="text-right px-5 py-2.5 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide">Last run</th>
                    <th className="text-right px-5 py-2.5 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide">Next run</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {workflows.map(w => {
                    const last = w.last_execution
                    const nextRun = nextRunByWorkflow[w.id]
                    // Only 1 run available per workflow from list endpoint
                    const runSquares = last ? [last] : []
                    return (
                      <tr
                        key={w.id}
                        className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors cursor-pointer"
                        onClick={() => navigate(`/workflows/${w.id}/edit`)}
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-gray-900 dark:text-gray-100 truncate max-w-[180px]">{w.name}</span>
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                              w.is_active
                                ? 'bg-green-50 dark:bg-green-950/50 text-green-700 dark:text-green-400'
                                : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                            }`}>
                              {w.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          {runSquares.length === 0 ? (
                            <span className="text-xs text-gray-400 dark:text-gray-500">No runs yet</span>
                          ) : (
                            <div className="flex items-center gap-1">
                              {runSquares.map((r, i) => (
                                <div
                                  key={i}
                                  title={r.status}
                                  className={`w-3 h-3 rounded-sm ${runColor(r.status)}`}
                                />
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {last?.started_at ? (
                            <span
                              className="text-xs text-gray-500 dark:text-gray-400 tabular-nums"
                              title={last.started_at}
                            >
                              {relTime(last.started_at)}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-300 dark:text-gray-600">—</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {nextRun ? (
                            <span
                              className="text-xs text-gray-500 dark:text-gray-400 tabular-nums"
                              title={nextRun}
                            >
                              {relTime(nextRun)}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-300 dark:text-gray-600">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ── Recent runs ── */}
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">Recent runs</span>
            <span className="inline-flex items-center gap-1 text-[11px] text-green-600 dark:text-green-400">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" /> Live
            </span>
          </div>
          <Link to="/executions" className="text-xs font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline">
            View all <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {stats.recent_executions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <Activity className="w-7 h-7 text-gray-300 dark:text-gray-600" />
            <p className="text-sm text-gray-400 dark:text-gray-500">No runs yet today</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50">
                  {['Name', 'Status', 'Started', 'Duration'].map(h => (
                    <th key={h} className="text-left px-5 py-2.5 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                {stats.recent_executions.slice(0, 10).map(ex => (
                  <tr
                    key={ex.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-pointer transition-colors"
                    onClick={() => navigate(`/executions/${ex.id}`)}
                  >
                    <td className="px-5 py-3.5 font-medium text-gray-900 dark:text-gray-100">
                      {ex.job_name ?? ex.workflow_name ?? `Run #${ex.id}`}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusChip status={ex.status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-gray-500 dark:text-gray-400 tabular-nums" title={ex.started_at ?? undefined}>
                      {relTime(ex.started_at)}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-mono text-gray-500 dark:text-gray-400 tabular-nums">
                      {ex.duration_seconds != null
                        ? fmtDuration(ex.duration_seconds)
                        : ex.status === 'running'
                          ? <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                          : '—'}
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
