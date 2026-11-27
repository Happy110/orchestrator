import { useEffect, useState } from 'react'
import { dashboardApi } from '../api/dashboard'
import { Card } from '../components/ui/Card'
import { StatusBadge } from '../components/StatusBadge'
import { Spinner } from '../components/ui/Spinner'
import type { DashboardStats } from '../types'
import { format } from 'date-fns'
import { Briefcase, Play, CheckCircle, XCircle } from 'lucide-react'

export function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    dashboardApi.getStats().then(setStats).finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>
  if (!stats) return <p className="text-gray-500">Failed to load stats.</p>

  const statCards = [
    { label: 'Total Jobs', value: stats.total_jobs, icon: Briefcase, color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { label: 'Running Now', value: stats.running_executions, icon: Play, color: 'text-yellow-600', bg: 'bg-yellow-50' },
    { label: 'Success Today', value: stats.succeeded_today, icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Failed Today', value: stats.failed_today, icon: XCircle, color: 'text-red-600', bg: 'bg-red-50' },
  ]

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon, color, bg }) => (
          <Card key={label}>
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-xl ${bg} flex items-center justify-center`}>
                <Icon className={`w-6 h-6 ${color}`} />
              </div>
              <div>
                <p className="text-sm text-gray-500">{label}</p>
                <p className="text-2xl font-bold text-gray-900">{value}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900">Recent Executions</h2>
          <span className="text-sm text-gray-500">Success rate: {stats.success_rate != null ? stats.success_rate.toFixed(1) : '—'}%</span>
        </div>
        {stats.recent_executions.length === 0 ? (
          <p className="text-gray-500 text-sm py-4 text-center">No executions yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left pb-2 text-gray-500 font-medium">Job</th>
                <th className="text-left pb-2 text-gray-500 font-medium">Status</th>
                <th className="text-left pb-2 text-gray-500 font-medium">Started</th>
                <th className="text-left pb-2 text-gray-500 font-medium">Duration</th>
              </tr>
            </thead>
            <tbody>
              {stats.recent_executions.map(ex => (
                <tr key={ex.id} className="border-b border-gray-100 last:border-0">
                  <td className="py-3 font-medium">{ex.job_name ?? `Job #${ex.job_id}`}</td>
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
