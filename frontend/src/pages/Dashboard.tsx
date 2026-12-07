import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { dashboardApi } from '../api/dashboard'
import { StatusBadge } from '../components/StatusBadge'
import { Spinner } from '../components/ui/Spinner'
import type { DashboardStats } from '../types'
import { format, isSameDay } from 'date-fns'
import { Briefcase, Play, CheckCircle, XCircle, ArrowRight, GitBranch, Terminal, Clock, Activity } from 'lucide-react'
import { useAppStore } from '../store'
import { useState } from 'react'

export function Dashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const selectedDate = useAppStore(s => s.dashboardDate)

  useEffect(() => {
    dashboardApi.getStats().then(setStats).finally(() => setLoading(false))
    const interval = setInterval(() => { dashboardApi.getStats().then(setStats) }, 15000)
    return () => clearInterval(interval)
  }, [])

  const filteredExecutions = useMemo(() => {
    if (!stats) return []
    if (!selectedDate) return stats.recent_executions
    return stats.recent_executions.filter(ex => {
      if (!ex.started_at) return false
      return isSameDay(new Date(ex.started_at), selectedDate)
    })
  }, [stats, selectedDate])

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>
  if (!stats) return <p className="text-sm text-[#59636e]">Failed to load stats.</p>

  const statCards = [
    { label: 'Total Jobs', value: stats.total_jobs, icon: Briefcase, color: 'text-[#0969da]', bg: 'bg-[#ddf4ff]', onClick: () => navigate('/jobs') },
    { label: 'Running Now', value: stats.running_executions, icon: Play, color: 'text-[#9a6700]', bg: 'bg-[#fff8c5]', onClick: () => navigate('/executions?status=running') },
    { label: 'Success Today', value: stats.succeeded_today, icon: CheckCircle, color: 'text-[#1f883d]', bg: 'bg-[#dafbe1]', onClick: () => navigate('/executions?status=success') },
    { label: 'Failed Today', value: stats.failed_today, icon: XCircle, color: 'text-[#cf222e]', bg: 'bg-[#ffebe9]', onClick: () => navigate('/executions?status=failed') },
  ]

  // Group executions by workflow_execution_id for lineage display
  type ExGroup = { wfId?: number; wfName?: string; executions: typeof filteredExecutions }
  const grouped: ExGroup[] = []
  const seen = new Map<number, number>()
  filteredExecutions.forEach(ex => {
    if (ex.workflow_execution_id) {
      const idx = seen.get(ex.workflow_execution_id)
      if (idx !== undefined) {
        grouped[idx].executions.push(ex)
      } else {
        seen.set(ex.workflow_execution_id, grouped.length)
        grouped.push({ wfId: ex.workflow_execution_id, wfName: (ex as any).workflow_name, executions: [ex] })
      }
    } else {
      grouped.push({ executions: [ex] })
    }
  })

  return (
    <div className="space-y-5">
      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map(({ label, value, icon: Icon, color, bg, onClick }) => (
          <button
            key={label}
            onClick={onClick}
            className="text-left bg-white border border-[#d1d9e0] rounded-md p-4 hover:border-[#0969da]/40 hover:shadow-sm transition-all cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#59636e] font-medium">{label}</p>
                <p className="text-2xl font-semibold text-[#1f2328] mt-0.5">{value}</p>
              </div>
              <div className={`w-9 h-9 rounded-md ${bg} flex items-center justify-center flex-shrink-0`}>
                <Icon className={color} style={{ width: 18, height: 18 }} />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Quick summary row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Active Schedules', value: stats.active_schedules, icon: Clock, color: 'text-[#59636e]', bg: 'bg-[#f6f8fa]', onClick: () => navigate('/schedules') },
          { label: 'Total Workflows', value: stats.total_workflows, icon: GitBranch, color: 'text-[#8250df]', bg: 'bg-[#fbefff]', onClick: () => navigate('/workflows') },
          { label: 'Executions Today', value: stats.executions_today, icon: Activity, color: 'text-[#0969da]', bg: 'bg-[#ddf4ff]', onClick: () => navigate('/executions') },
        ].map(({ label, value, icon: Icon, color, bg, onClick }) => (
          <button
            key={label}
            onClick={onClick}
            className="text-left bg-white border border-[#d1d9e0] rounded-md p-4 hover:border-[#0969da]/40 hover:shadow-sm transition-all cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#59636e] font-medium">{label}</p>
                <p className="text-2xl font-semibold text-[#1f2328] mt-0.5">{value}</p>
              </div>
              <div className={`w-9 h-9 rounded-md ${bg} flex items-center justify-center flex-shrink-0`}>
                <Icon className={color} style={{ width: 18, height: 18 }} />
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Executions table */}
      <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#f6f8fa] border-b border-[#d1d9e0]">
          <div>
            <h2 className="text-sm font-semibold text-[#1f2328]">
              {selectedDate ? `Executions — ${format(selectedDate, 'MMM d, yyyy')}` : 'Recent Executions'}
            </h2>
            {stats.success_rate != null && (
              <p className="text-xs text-[#59636e] mt-0.5">
                Success rate: <span className="font-semibold text-[#1f2328]">{stats.success_rate.toFixed(1)}%</span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-[#818b98] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1f883d] animate-pulse inline-block" />
              Live
            </span>
            <button
              onClick={() => navigate('/executions')}
              className="text-xs text-[#0969da] hover:underline flex items-center gap-1 font-medium"
            >
              View all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {filteredExecutions.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-[#59636e]">
            {selectedDate
              ? `No executions on ${format(selectedDate, 'MMM d')}.`
              : 'No executions yet. Create a job and run it to see activity here.'}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#d1d9e0] bg-[#f6f8fa]">
                {['Name', 'Status', 'Started', 'Duration'].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e] uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grouped.map((group) => {
                const isWorkflow = Boolean(group.wfId)
                return group.executions.map((ex, ei) => (
                  <tr
                    key={ex.id}
                    className="border-b border-[#d1d9e0] last:border-0 hover:bg-[#f6f8fa] cursor-pointer transition-colors"
                    onClick={() => navigate(`/executions/${ex.id}`)}
                  >
                    <td className={`py-2.5 font-medium text-[#1f2328] ${isWorkflow ? 'pl-5 pr-4 border-l-2 border-[#0969da]' : 'px-4'}`}>
                      {isWorkflow ? (
                        <div>
                          {ei === 0 && (
                            <div className="flex items-center gap-1 text-[#0969da] text-xs mb-0.5 font-semibold">
                              <GitBranch className="w-3 h-3" />
                              {group.wfName ?? `Workflow #${group.wfId}`}
                            </div>
                          )}
                          <div className="flex items-center gap-1 text-[#59636e] text-xs">
                            <span className="text-[#d1d9e0] font-mono">└</span>
                            {ex.job_name ?? `Job #${ex.job_id}`}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-[#59636e] flex-shrink-0" />
                          {ex.job_name ?? `Job #${ex.job_id}`}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge status={ex.status} /></td>
                    <td className="px-4 py-2.5 text-xs text-[#59636e]">
                      {ex.started_at ? format(new Date(ex.started_at), 'MMM d, HH:mm') : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#59636e]">
                      {ex.duration_seconds != null ? `${ex.duration_seconds.toFixed(1)}s` : '—'}
                    </td>
                  </tr>
                ))
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
