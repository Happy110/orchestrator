import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { schedulesApi } from '../api/schedules'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Spinner } from '../components/ui/Spinner'
import type { Schedule } from '../types'
import {
  Plus, Trash2, ToggleLeft, ToggleRight, GitBranch, Briefcase, Clock,
} from 'lucide-react'
import { format } from 'date-fns'

function TargetIcon({ type }: { type: string }) {
  return type === 'workflow'
    ? <GitBranch className="w-4 h-4 text-indigo-500" />
    : <Briefcase className="w-4 h-4 text-violet-500" />
}

export function Schedules() {
  const navigate = useNavigate()
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)

  const fetchData = async () => {
    setLoading(true)
    const s = await schedulesApi.list({ size: 200 })
    setSchedules(s.items)
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [])

  const handleToggle = async (s: Schedule) => {
    if (s.is_enabled) await schedulesApi.disable(s.id)
    else await schedulesApi.enable(s.id)
    fetchData()
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this schedule?')) return
    await schedulesApi.delete(id)
    fetchData()
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">

      {/* ---------------------------------------------------------------- */}
      {/* Header                                                            */}
      {/* ---------------------------------------------------------------- */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          {schedules.length} schedule{schedules.length !== 1 ? 's' : ''}
        </p>
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/schedules/new')}>
          New Schedule
        </Button>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Table                                                             */}
      {/* ---------------------------------------------------------------- */}
      <Card padding={false}>
        {schedules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center mb-4">
              <Clock className="w-7 h-7 text-indigo-400" />
            </div>
            <p className="text-base font-semibold text-gray-700 mb-1">No schedules yet</p>
            <p className="text-sm text-gray-400 mb-5">Trigger jobs or workflows automatically on a cron or interval.</p>
            <Button icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/schedules/new')}>
              Create your first schedule
            </Button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                {['Type', 'Target', 'Trigger', 'Timezone', 'Active window', 'Status', 'Next Run', 'Last Run', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {schedules.map(s => (
                <tr key={s.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">

                  {/* Type */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <TargetIcon type={s.target_type} />
                      <span className="text-xs font-medium text-gray-500 capitalize">{s.target_type}</span>
                    </div>
                  </td>

                  {/* Target name */}
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {s.target_name ?? (s.job_id ? `Job #${s.job_id}` : s.workflow_id ? `Workflow #${s.workflow_id}` : '—')}
                  </td>

                  {/* Trigger */}
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                      {s.cron_expression || `every ${s.interval_seconds}s`}
                    </span>
                    {s.description && (
                      <p className="text-xs text-gray-400 mt-0.5">{s.description}</p>
                    )}
                  </td>

                  {/* Timezone */}
                  <td className="px-4 py-3 text-gray-500 text-xs">{s.timezone}</td>

                  {/* Active window */}
                  <td className="px-4 py-3 text-xs text-gray-500">
                    {(s.start_date || s.end_date) ? (
                      <div className="space-y-0.5">
                        {s.start_date && <div><span className="text-gray-400">From </span>{format(new Date(s.start_date), 'MMM d HH:mm')}</div>}
                        {s.end_date   && <div><span className="text-gray-400">Until </span>{format(new Date(s.end_date), 'MMM d HH:mm')}</div>}
                      </div>
                    ) : (
                      <span className="text-gray-300">Always</span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">
                    <Badge color={s.is_enabled ? 'green' : 'gray'}>
                      {s.is_enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </td>

                  {/* Next run */}
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {s.next_run ? format(new Date(s.next_run), 'MMM d HH:mm') : '—'}
                  </td>

                  {/* Last run */}
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {s.last_run ? format(new Date(s.last_run), 'MMM d HH:mm') : '—'}
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleToggle(s)}
                        className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                        title={s.is_enabled ? 'Disable' : 'Enable'}
                      >
                        {s.is_enabled
                          ? <ToggleRight className="w-5 h-5 text-green-600" />
                          : <ToggleLeft  className="w-5 h-5 text-gray-400" />}
                      </button>
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>

                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

    </div>
  )
}
