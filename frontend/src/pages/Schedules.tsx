import React, { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { schedulesApi } from '../api/schedules'
import { useHasPermission } from '../hooks/usePermissions'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { TableSkeleton } from '../components/ui/Skeleton'
import type { Schedule } from '../types'
import { Plus, Trash2, Edit, ToggleLeft, ToggleRight, GitBranch, Briefcase, Clock, Search } from 'lucide-react'
import { format } from 'date-fns'

function TargetIcon({ type }: { type: string }) {
  return type === 'workflow'
    ? <GitBranch className="w-3.5 h-3.5 text-[#0969da]" />
    : <Briefcase className="w-3.5 h-3.5 text-[#59636e]" />
}

interface ScheduleRowProps {
  s: Schedule
  toggling: number | null
  onToggle: (s: Schedule) => void
  onEdit: (id: number) => void
  onDelete: (id: number) => void
  canEdit: boolean
  canDelete: boolean
}

const ScheduleRow = React.memo(function ScheduleRow({ s, toggling, onToggle, onEdit, onDelete, canEdit, canDelete }: ScheduleRowProps) {
  return (
    <tr className="border-b border-[#d1d9e0] last:border-0 hover:bg-[#f6f8fa] transition-colors">
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          <TargetIcon type={s.target_type} />
          <span className="text-xs text-[#59636e] capitalize">{s.target_type}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-xs font-medium text-[#1f2328]">
        {s.target_name ?? (s.job_id ? `Job #${s.job_id}` : s.workflow_id ? `Workflow #${s.workflow_id}` : '—')}
      </td>
      <td className="px-4 py-3">
        <code className="text-xs bg-[#f6f8fa] border border-[#d1d9e0] px-1.5 py-0.5 rounded text-[#0969da] font-mono">
          {s.cron_expression || `every ${s.interval_seconds}s`}
        </code>
      </td>
      <td className="px-4 py-3 text-xs text-[#59636e]">{s.timezone}</td>
      <td className="px-4 py-3 text-xs text-[#59636e]">
        {(s.start_date || s.end_date) ? (
          <div className="space-y-0.5">
            {s.start_date && <div><span className="text-[#818b98]">From </span>{format(new Date(s.start_date), 'MMM d HH:mm')}</div>}
            {s.end_date && <div><span className="text-[#818b98]">Until </span>{format(new Date(s.end_date), 'MMM d HH:mm')}</div>}
          </div>
        ) : (
          <span className="text-[#818b98]">Always</span>
        )}
      </td>
      <td className="px-4 py-3">
        <Badge color={s.is_enabled ? 'green' : 'gray'}>
          {s.is_enabled ? 'Enabled' : 'Disabled'}
        </Badge>
      </td>
      <td className="px-4 py-3 text-xs text-[#59636e]">
        {s.next_run ? format(new Date(s.next_run), 'MMM d HH:mm') : '—'}
      </td>
      <td className="px-4 py-3 text-xs text-[#59636e]">
        {s.last_run ? format(new Date(s.last_run), 'MMM d HH:mm') : '—'}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onEdit(s.id)}
            disabled={!canEdit}
            className="p-1.5 rounded-md hover:bg-[#eff2f5] text-[#59636e] hover:text-[#1f2328] disabled:opacity-30 disabled:cursor-not-allowed"
            title="Edit schedule"
          >
            <Edit className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onToggle(s)}
            disabled={toggling === s.id || !canEdit}
            className="p-1.5 rounded-md hover:bg-[#eff2f5] text-[#59636e] disabled:opacity-30 disabled:cursor-not-allowed"
            title={s.is_enabled ? 'Disable schedule' : 'Enable schedule'}
          >
            {s.is_enabled
              ? <ToggleRight className="w-4 h-4 text-[#1f883d]" />
              : <ToggleLeft className="w-4 h-4 text-[#818b98]" />}
          </button>
          <button
            onClick={() => onDelete(s.id)}
            disabled={!canDelete}
            className="p-1.5 rounded-md hover:bg-[#ffebe9] text-[#59636e] hover:text-[#cf222e] disabled:opacity-30 disabled:cursor-not-allowed"
            title="Delete schedule"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  )
})

export function Schedules() {
  const navigate = useNavigate()
  const canEdit = useHasPermission('schedules', 'edit')
  const canDelete = useHasPermission('schedules', 'delete')
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState<number | null>(null)
  const [search, setSearch] = useState('')

  const fetchData = async () => {
    setLoading(true)
    const s = await schedulesApi.list({ size: 200 })
    setSchedules(s.items)
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [])

  const handleToggle = useCallback(async (s: Schedule) => {
    setToggling(s.id)
    try {
      if (s.is_enabled) await schedulesApi.disable(s.id)
      else await schedulesApi.enable(s.id)
      fetchData()
    } finally { setToggling(null) }
  }, [])

  const handleDelete = useCallback(async (id: number) => {
    if (!confirm('Delete this schedule?')) return
    await schedulesApi.delete(id)
    fetchData()
  }, [])

  const handleEdit = useCallback((id: number) => { navigate(`/schedules/${id}/edit`) }, [navigate])

  const filtered = schedules.filter(s => {
    const q = search.toLowerCase()
    return (
      (s.target_name ?? '').toLowerCase().includes(q) ||
      (s.cron_expression ?? '').toLowerCase().includes(q) ||
      (s.timezone ?? '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#59636e]" />
          <input
            type="text"
            placeholder="Search schedules…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-sm border border-[#d1d9e0] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0969da]/30 focus:border-[#0969da]"
          />
        </div>
        <div className="ml-auto">
          <Button icon={<Plus className="w-3.5 h-3.5" />} onClick={() => navigate('/schedules/new')} disabled={!canEdit}>
            New Schedule
          </Button>
        </div>
      </div>

      <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
        {loading ? (
          <>
            <div className="border-b border-[#d1d9e0] bg-[#f6f8fa] px-4 py-2.5 flex gap-8">
              {['Type','Target','Trigger','Timezone','Window','Status','Next','Last','Actions'].map(h => (
                <span key={h} className="text-xs font-semibold text-[#59636e] uppercase tracking-wide">{h}</span>
              ))}
            </div>
            <TableSkeleton rows={5} cols={9} />
          </>
        ) : schedules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Clock className="w-10 h-10 text-[#d1d9e0] mx-auto mb-3" />
            <p className="text-sm font-semibold text-[#1f2328] mb-1">No schedules yet</p>
            <p className="text-xs text-[#59636e] mb-4">Trigger jobs or workflows automatically on a cron or interval.</p>
            <Button variant="secondary" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => navigate('/schedules/new')}>
              Create your first schedule
            </Button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#d1d9e0] bg-[#f6f8fa]">
                {['Type', 'Target', 'Trigger', 'Timezone', 'Active window', 'Status', 'Next run', 'Last run', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e] uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9} className="py-16 text-center">
                  <p className="text-sm text-[#59636e]">No schedules match "<span className="font-semibold text-[#1f2328]">{search}</span>".</p>
                </td></tr>
              ) : filtered.map(s => (
                <ScheduleRow
                  key={s.id}
                  s={s}
                  toggling={toggling}
                  onToggle={handleToggle}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  canEdit={canEdit}
                  canDelete={canDelete}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
