import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dashboardApi } from '../api/dashboard'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/StatusBadge'
import { Spinner } from '../components/ui/Spinner'
import type { DashboardStats } from '../types'
import { format } from 'date-fns'
import { Briefcase, Play, CheckCircle, XCircle, ArrowRight } from 'lucide-react'

export function Dashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    dashboardApi.getStats().then(setStats).finally(() => setLoading(false))
    const interval = setInterval(() => {
      dashboardApi.getStats().then(setStats)
    }, 15000)
    return () => clearInterval(interval)
  }, [])

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>
  if (!stats) return <p className="text-gray-500">Failed to load stats.</p>

  const statCards = [
    {
      label: 'Total Jobs',
      value: stats.total_jobs,
      icon: Briefcase,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50',
      ring: 'hover:ring-indigo-200',
      onClick: () => navigate('/jobs'),
    },
    {
      label: 'Running Now',
      value: stats.running_executions,
      icon: Play,
      color: 'text-yellow-600',
      bg: 'bg-yellow-50',
      ring: 'hover:ring-yellow-200',
      onClick: () => navigate('/executions?status=running'),
    },
    {
      label: 'Success Today',
      value: stats.succeeded_today,
      icon: CheckCircle,
      color: 'text-green-600',
      bg: 'bg-green-50',
      ring: 'hover:ring-green-200',
      onClick: () => navigate('/executions?status=success'),
    },
    {
      label: 'Failed Today',
      value: stats.failed_today,
      icon: XCircle,
      color: 'text-red-600',
      bg: 'bg-red-50',
      ring: 'hover:ring-red-200',
      onClick: () => navigate('/executions?status=failed'),
    },
  ]

  return (
    <div className="space-y-6">
      {/* Stat cards — all clickable */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon, color, bg, ring, onClick }) => (
          <button
            key={label}
            onClick={onClick}
            className={`text-left bg-white rounded-xl shadow-sm border border-gray-200 p-6 hover:shadow-md transition-all ring-2 ring-transparent ${ring} cursor-pointer group`}
          >
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl ${bg} flex items-center justify-center`}>
                <Icon className={`w-6 h-6 ${color}`} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-500">{label}</p>
                <p className="text-2xl font-bold text-gray-900">{value}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500 transition-colors flex-shrink-0" />
            </div>
          </button>
        ))}
      </div>

      {/* Quick summary row */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Active Schedules', value: stats.active_schedules, onClick: () => navigate('/schedules') },
          { label: 'Total Workflows', value: stats.total_workflows, onClick: () => navigate('/workflows') },
          { label: 'Executions Today', value: stats.executions_today, onClick: () => navigate('/executions') },
        ].map(({ label, value, onClick }) => (
          <button
            key={label}
            onClick={onClick}
            className="bg-white rounded-xl border border-gray-200 px-5 py-4 text-left hover:shadow-sm hover:border-indigo-200 transition-all group"
          >
            <p className="text-xs text-gray-400 uppercase tracking-wide">{label}</p>
            <p className="text-xl font-bold text-gray-800 mt-0.5">{value}</p>
          </button>
        ))}
      </div>

      {/* Recent executions */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900">Recent Executions</h2>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500">
              Success rate: <span className="font-semibold text-gray-700">{stats.success_rate != null ? `${stats.success_rate.toFixed(1)}%` : '—'}</span>
            </span>
            <button
              onClick={() => navigate('/executions')}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1"
            >
              View all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
        {stats.recent_executions.length === 0 ? (
          <p className="text-gray-500 text-sm py-6 text-center">No executions yet. Create a job and run it to see activity here.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left pb-3 text-gray-400 font-medium text-xs uppercase tracking-wide">Job</th>
                <th className="text-left pb-3 text-gray-400 font-medium text-xs uppercase tracking-wide">Status</th>
                <th className="text-left pb-3 text-gray-400 font-medium text-xs uppercase tracking-wide">Started</th>
                <th className="text-left pb-3 text-gray-400 font-medium text-xs uppercase tracking-wide">Duration</th>
              </tr>
            </thead>
            <tbody>
              {stats.recent_executions.map(ex => (
                <tr
                  key={ex.id}
                  className="border-b border-gray-50 last:border-0 hover:bg-gray-50 cursor-pointer transition-colors"
                  onClick={() => navigate(`/executions/${ex.id}`)}
                >
                  <td className="py-3 font-medium text-gray-900">{ex.job_name ?? `Job #${ex.job_id}`}</td>
                  <td className="py-3"><StatusBadge status={ex.status} /></td>
                  <td className="py-3 text-gray-500">{ex.started_at ? format(new Date(ex.started_at), 'MMM d, HH:mm') : '—'}</td>
                  <td className="py-3 text-gray-500">{ex.duration_seconds != null ? `${ex.duration_seconds.toFixed(1)}s` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}
