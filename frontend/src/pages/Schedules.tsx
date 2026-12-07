import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { schedulesApi } from '../api/schedules'
import { useHasPermission } from '../hooks/usePermissions'
import { TableSkeleton } from '../components/ui/Skeleton'
import type { Schedule } from '../types'
import {
  Plus, Clock, Search, X, ChevronDown, AlertTriangle,
  List, CalendarDays, MoreHorizontal, CheckCircle2, XCircle,
} from 'lucide-react'
import { format, addMinutes, addHours, addDays, addWeeks, addMonths, startOfWeek, endOfWeek, eachDayOfInterval } from 'date-fns'

// ── Design tokens ────────────────────────────────────────────────
const C = {
  bg: 'bg-[#F5F7FB] dark:bg-[#070A12]',
  surface: 'bg-white dark:bg-[#0E1422]',
  raised: 'bg-[#EDF1F8] dark:bg-[#151D30]',
  border: 'border-[#D5DCEA] dark:border-[#25304A]',
  text: 'text-[#0F1729] dark:text-[#EAF0FF]',
  muted: 'text-[#47536B] dark:text-[#9AA8C7]',
  accent: 'text-[#0F6E66] dark:text-[#5EEAD4]',
  accentBg: 'bg-[#0F6E66] dark:bg-[#5EEAD4]',
}

// ── Cron helpers ─────────────────────────────────────────────────
function cronToHuman(cron: string): string {
  if (!cron) return 'Unknown'
  const parts = cron.trim().split(/\s+/)
  if (parts.length !== 5) return cron
  const [min, hour, dom, , dow] = parts

  if (min.startsWith('*/')) return `Every ${min.slice(2)} minutes`
  if (hour.startsWith('*/')) return `Every ${hour.slice(2)} hours`
  if (min === '0' && hour === '*' && dom === '*' && dow === '*') return 'Every hour'
  if (min === '0' && dom === '*' && dow === '*') return `Daily at ${hour.padStart(2, '0')}:00`
  if (min === '0' && dom === '*' && dow === '1-5') return `Weekdays at ${hour.padStart(2, '0')}:00`
  if (min === '0' && dom === '*' && dow === '1') return `Mondays at ${hour.padStart(2, '0')}:00`
  if (min === '0' && dom === '*' && dow === '0') return `Sundays at ${hour.padStart(2, '0')}:00`
  if (min === '0' && dom !== '*' && dow === '*') return `${ordinal(parseInt(dom))} of month at ${hour.padStart(2, '0')}:00`
  if (min !== '*' && hour !== '*') {
    const dayNames: Record<string, string> = { '0': 'Sun', '1': 'Mon', '2': 'Tue', '3': 'Wed', '4': 'Thu', '5': 'Fri', '6': 'Sat' }
    if (dow !== '*') return `${dayNames[dow] ?? 'Day'} at ${hour.padStart(2, '0')}:${min.padStart(2, '0')}`
    return `At ${hour.padStart(2, '0')}:${min.padStart(2, '0')}`
  }
  return cron
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0])
}

function computeNextRuns(cron: string, tz: string, count = 5): Date[] {
  // Simple approximation for preview
  const now = new Date()
  const results: Date[] = []
  if (!cron) return results
  const parts = cron.trim().split(/\s+/)
  if (parts.length !== 5) return results
  const [minPart, hourPart] = parts

  let interval = 24 * 60 // default: daily
  if (minPart.startsWith('*/')) interval = parseInt(minPart.slice(2)) || 60
  else if (hourPart.startsWith('*/')) interval = (parseInt(hourPart.slice(2)) || 1) * 60

  let next = new Date(now)
  next.setSeconds(0, 0)
  next = addMinutes(next, interval)
  for (let i = 0; i < count; i++) {
    results.push(new Date(next))
    next = addMinutes(next, interval)
  }
  return results
}

// ── Drawer ───────────────────────────────────────────────────────
const FREQ_OPTIONS = [
  { label: 'Every N minutes', value: 'minutes' },
  { label: 'Hourly', value: 'hourly' },
  { label: 'Daily', value: 'daily' },
  { label: 'Weekdays', value: 'weekdays' },
  { label: 'Weekly', value: 'weekly' },
  { label: 'Monthly', value: 'monthly' },
  { label: 'Custom cron', value: 'custom' },
]

function freqFromCron(cron: string): string {
  if (!cron) return 'custom'
  const p = cron.trim().split(/\s+/)
  if (p.length !== 5) return 'custom'
  if (p[0].startsWith('*/')) return 'minutes'
  if (p[0] === '0' && p[1] === '*') return 'hourly'
  if (p[0] === '0' && p[4] === '1-5') return 'weekdays'
  if (p[0] === '0' && p[4] !== '*') return 'weekly'
  if (p[0] === '0' && p[2] !== '*') return 'monthly'
  if (p[0] === '0') return 'daily'
  return 'custom'
}

function ScheduleDrawer({ schedule, onClose, onSaved, workflows }: {
  schedule: Schedule | null
  onClose: () => void
  onSaved: () => void
  workflows: any[]
}) {
  const [freq, setFreq] = useState(schedule?.cron_expression ? freqFromCron(schedule.cron_expression) : 'daily')
  const [cron, setCron] = useState(schedule?.cron_expression ?? '0 9 * * *')
  const [minuteN, setMinuteN] = useState(5)
  const [hourVal, setHourVal] = useState(9)
  const [tz, setTz] = useState(schedule?.timezone ?? 'UTC')
  const [saving, setSaving] = useState(false)

  const isInactive = schedule?.workflow_id != null &&
    workflows.find(w => w.id === schedule.workflow_id)?.is_active === false

  // Sync cron from freq pickers
  const deriveCron = useCallback((f: string): string => {
    if (f === 'minutes') return `*/${minuteN} * * * *`
    if (f === 'hourly') return `0 * * * *`
    if (f === 'daily') return `0 ${hourVal} * * *`
    if (f === 'weekdays') return `0 ${hourVal} * * 1-5`
    if (f === 'weekly') return `0 ${hourVal} * * 1`
    if (f === 'monthly') return `0 ${hourVal} 1 * *`
    return cron
  }, [minuteN, hourVal, cron])

  useEffect(() => {
    if (freq !== 'custom') setCron(deriveCron(freq))
  }, [freq, minuteN, hourVal, deriveCron])

  const nextRuns = computeNextRuns(cron, tz)
  const userTz = Intl.DateTimeFormat().resolvedOptions().timeZone

  const handleSave = async () => {
    if (!schedule) return
    setSaving(true)
    try {
      await schedulesApi.update(schedule.id, { cron_expression: cron, timezone: tz })
      onSaved()
      onClose()
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />
      <div className={`relative w-[440px] h-full flex flex-col shadow-2xl ${C.surface} border-l ${C.border}`}>
        <div className={`flex items-center justify-between px-5 py-4 border-b ${C.border}`}>
          <h3 className={`text-base font-semibold ${C.text}`}>
            {schedule ? `Edit schedule` : 'New schedule'}
          </h3>
          <button onClick={onClose} className={`p-1.5 rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] ${C.muted}`}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-auto p-5 space-y-5">
          {isInactive && (
            <div className="flex items-start gap-2 p-3 rounded-[8px] bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-400 text-xs">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              The target workflow is inactive. This schedule won't run until the workflow is activated.
            </div>
          )}

          {/* Frequency */}
          <div>
            <label className={`block text-xs font-semibold mb-1.5 ${C.muted}`}>Frequency</label>
            <div className="grid grid-cols-2 gap-2">
              {FREQ_OPTIONS.map(opt => (
                <button key={opt.value} onClick={() => setFreq(opt.value)}
                  className={`px-3 py-2 text-xs rounded-[8px] text-left font-medium border transition-colors ${
                    freq === opt.value
                      ? `border-[#0F6E66] dark:border-[#5EEAD4] ${C.accent} bg-[#0F6E66]/5 dark:bg-[#5EEAD4]/5`
                      : `${C.border} ${C.muted} hover:${C.raised}`
                  }`}>{opt.label}</button>
              ))}
            </div>
          </div>

          {/* Sub-fields */}
          {freq === 'minutes' && (
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${C.muted}`}>Every N minutes</label>
              <input type="number" min={1} max={59} value={minuteN} onChange={e => setMinuteN(+e.target.value)}
                className={`w-24 px-3 py-1.5 text-sm rounded-[8px] border ${C.border} ${C.surface} ${C.text} focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30`} />
            </div>
          )}
          {['daily', 'weekdays', 'weekly', 'monthly'].includes(freq) && (
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${C.muted}`}>Hour (0–23)</label>
              <input type="number" min={0} max={23} value={hourVal} onChange={e => setHourVal(+e.target.value)}
                className={`w-24 px-3 py-1.5 text-sm rounded-[8px] border ${C.border} ${C.surface} ${C.text} focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30`} />
            </div>
          )}
          {freq === 'custom' && (
            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${C.muted}`}>Cron expression</label>
              <input value={cron} onChange={e => setCron(e.target.value)}
                className={`w-full px-3 py-1.5 text-sm font-mono rounded-[8px] border ${C.border} ${C.surface} ${C.text} focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30`} />
              <p className={`text-xs mt-1 ${C.muted}`}>{cronToHuman(cron)}</p>
            </div>
          )}

          {/* Timezone */}
          <div>
            <label className={`block text-xs font-semibold mb-1.5 ${C.muted}`}>Timezone</label>
            <input value={tz} onChange={e => setTz(e.target.value)}
              className={`w-full px-3 py-1.5 text-sm rounded-[8px] border ${C.border} ${C.surface} ${C.text} focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30`} />
          </div>

          {/* Next runs preview */}
          {nextRuns.length > 0 && (
            <div>
              <p className={`text-xs font-semibold mb-2 ${C.muted}`}>Next 5 runs</p>
              <div className={`rounded-[8px] border ${C.border} divide-y ${C.border} text-xs`}>
                {nextRuns.map((d, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2">
                    <span className={C.text}>{format(d, 'EEE, MMM d HH:mm')} <span className={C.muted}>{tz}</span></span>
                    {tz !== userTz && (
                      <span className={C.muted}>{format(d, 'HH:mm')} <span className="opacity-70">local</span></span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className={`flex items-center justify-end gap-3 px-5 py-4 border-t ${C.border}`}>
          <button onClick={onClose} className={`px-4 py-2 text-sm rounded-[8px] ${C.raised} ${C.text} font-medium`}>Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className={`px-4 py-2 text-sm rounded-[8px] ${C.accentBg} text-white dark:text-[#0F1729] font-semibold disabled:opacity-50`}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Calendar view ─────────────────────────────────────────────────
function CalendarView({ schedules }: { schedules: Schedule[] }) {
  const today = new Date()
  const weekStart = startOfWeek(today, { weekStartsOn: 1 })
  const days = eachDayOfInterval({ start: weekStart, end: endOfWeek(today, { weekStartsOn: 1 }) })

  return (
    <div className={`rounded-[14px] border ${C.border} ${C.surface} overflow-hidden`}>
      <div className={`grid grid-cols-7 border-b ${C.border}`}>
        {days.map(d => (
          <div key={d.toISOString()} className={`px-3 py-3 text-center border-r last:border-0 ${C.border}`}>
            <p className={`text-xs font-semibold ${C.muted}`}>{format(d, 'EEE')}</p>
            <p className={`text-lg font-[600] mt-0.5 ${C.text}`}>{format(d, 'd')}</p>
          </div>
        ))}
      </div>
      <div className={`grid grid-cols-7 min-h-[200px]`}>
        {days.map(d => {
          const dayLabel = format(d, 'EEE').toLowerCase()
          const hits = schedules.filter(s => {
            if (!s.cron_expression || !s.is_enabled) return false
            const p = s.cron_expression.split(/\s+/)
            if (p.length !== 5) return false
            const [, , , , dow] = p
            if (dow === '*') return true
            if (dow === '1-5' && [1,2,3,4,5].includes(d.getDay())) return true
            const dowNum = { mon:1,tue:2,wed:3,thu:4,fri:5,sat:6,sun:0 }[dayLabel]
            return dow === String(dowNum)
          })
          return (
            <div key={d.toISOString()} className={`border-r last:border-0 ${C.border} p-2 space-y-1`}>
              {hits.map(s => (
                <div key={s.id} className={`px-2 py-1 rounded-[6px] text-xs font-medium truncate bg-[#0F6E66]/10 dark:bg-[#5EEAD4]/10 ${C.accent}`}>
                  {s.target_name ?? `Workflow #${s.workflow_id}`}
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Main ─────────────────────────────────────────────────────────
export function Schedules() {
  const navigate = useNavigate()
  const canEdit = useHasPermission('schedules', 'edit')
  const canDelete = useHasPermission('schedules', 'delete')
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [drawer, setDrawer] = useState<Schedule | null>(null)
  const [openMenu, setOpenMenu] = useState<number | null>(null)

  const fetchData = async () => {
    setLoading(true)
    const s = await schedulesApi.list({ size: 200 })
    setSchedules(s.items)
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [])

  const handleToggle = useCallback(async (s: Schedule) => {
    setToggling(s.id)
    setSchedules(prev => prev.map(x => x.id === s.id ? { ...x, is_enabled: !x.is_enabled } : x))
    try {
      if (s.is_enabled) await schedulesApi.disable(s.id)
      else await schedulesApi.enable(s.id)
      await fetchData()
    } catch {
      setSchedules(prev => prev.map(x => x.id === s.id ? { ...x, is_enabled: s.is_enabled } : x))
    } finally { setToggling(null) }
  }, [])

  const handleDelete = useCallback(async (id: number) => {
    if (!confirm('Delete this schedule? This cannot be undone.')) return
    await schedulesApi.delete(id)
    fetchData()
  }, [])

  const filtered = schedules.filter(s => {
    const q = search.toLowerCase()
    return (s.target_name ?? '').toLowerCase().includes(q) || (s.cron_expression ?? '').includes(q)
  })

  const thCls = `px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide ${C.muted}`

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className={`text-[28px] font-[600] ${C.text}`}>Schedules</h1>
        <div className="flex items-center gap-2">
          <div className={`flex items-center rounded-[8px] border ${C.border} p-0.5`}>
            <button onClick={() => setView('list')} className={`px-3 py-1.5 rounded-[6px] text-xs font-medium flex items-center gap-1.5 ${view === 'list' ? `${C.raised} ${C.text}` : C.muted}`}>
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button onClick={() => setView('calendar')} className={`px-3 py-1.5 rounded-[6px] text-xs font-medium flex items-center gap-1.5 ${view === 'calendar' ? `${C.raised} ${C.text}` : C.muted}`}>
              <CalendarDays className="w-3.5 h-3.5" /> Calendar
            </button>
          </div>
          <button onClick={() => navigate('/schedules/new')} disabled={!canEdit}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[8px] ${C.accentBg} text-white dark:text-[#0F1729] disabled:opacity-40`}>
            <Plus className="w-4 h-4" /> New schedule
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative w-72">
        <Search className={`absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 ${C.muted}`} />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search schedules…"
          className={`w-full pl-8 pr-3 py-1.5 text-sm rounded-[8px] border ${C.border} ${C.surface} ${C.text} focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30`} />
      </div>

      {view === 'calendar' ? (
        <CalendarView schedules={filtered} />
      ) : loading ? (
        <div className={`rounded-[14px] border ${C.border} ${C.surface} overflow-hidden`}>
          <TableSkeleton rows={4} cols={6} />
        </div>
      ) : schedules.length === 0 ? (
        <div className={`rounded-[14px] border ${C.border} ${C.surface} flex flex-col items-center justify-center py-20 gap-3`}>
          <Clock className={`w-10 h-10 ${C.muted} opacity-40`} />
          <p className={`text-sm font-semibold ${C.text}`}>No schedules yet</p>
          <p className={`text-xs ${C.muted}`}>Trigger workflows automatically on a schedule.</p>
          <button onClick={() => navigate('/schedules/new')} disabled={!canEdit}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-[8px] ${C.accentBg} text-white dark:text-[#0F1729] disabled:opacity-40 mt-1`}>
            <Plus className="w-4 h-4" /> New schedule
          </button>
        </div>
      ) : (
        <div className={`rounded-[14px] border ${C.border} ${C.surface} overflow-hidden`}>
          <table className="w-full text-sm">
            <thead>
              <tr className={`border-b ${C.border} ${C.raised}`}>
                {['Target', 'When', 'Next run', 'Last run', 'State', ''].map(h => (
                  <th key={h} className={thCls}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center">
                  <p className={`text-sm ${C.muted}`}>No schedules match "{search}".</p>
                </td></tr>
              ) : filtered.map(s => (
                <tr key={s.id}
                  className={`border-b ${C.border} last:border-0 hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors cursor-pointer`}
                  onClick={() => setDrawer(s)}>
                  {/* Target */}
                  <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                    <div>
                      <p className={`text-sm font-semibold ${C.text}`}>
                        {s.target_name ?? (s.workflow_id ? `Workflow #${s.workflow_id}` : `Job #${s.job_id}`)}
                      </p>
                      <p className={`text-xs capitalize mt-0.5 ${C.muted}`}>{s.target_type}</p>
                    </div>
                  </td>
                  {/* When */}
                  <td className="px-4 py-4">
                    <p className={`text-sm font-medium ${C.text}`}>
                      {cronToHuman(s.cron_expression ?? '')} {s.timezone !== 'UTC' ? '' : 'UTC'}
                    </p>
                    <p className={`text-xs font-mono mt-0.5 ${C.muted}`}>{s.cron_expression ?? `every ${s.interval_seconds}s`}</p>
                  </td>
                  {/* Next run */}
                  <td className="px-4 py-4">
                    {s.next_run ? (
                      <>
                        <p className={`text-sm ${C.text}`} title={format(new Date(s.next_run), 'PPpp')}>
                          {format(new Date(s.next_run), 'EEE, MMM d HH:mm')}
                        </p>
                        <p className={`text-xs mt-0.5 ${C.muted}`}>{s.timezone}</p>
                      </>
                    ) : <span className={C.muted}>—</span>}
                  </td>
                  {/* Last run */}
                  <td className="px-4 py-4">
                    {s.last_run ? (
                      <span className={`text-xs ${C.muted}`} title={format(new Date(s.last_run), 'PPpp')}>
                        {format(new Date(s.last_run), 'MMM d HH:mm')}
                      </span>
                    ) : <span className={C.muted}>—</span>}
                  </td>
                  {/* State toggle */}
                  <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                    <button
                      onClick={() => canEdit && handleToggle(s)}
                      disabled={toggling === s.id || !canEdit}
                      title={!canEdit ? 'No permission to edit' : s.is_enabled ? 'Disable' : 'Enable'}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30 disabled:opacity-40 ${
                        s.is_enabled ? 'bg-[#0F6E66] dark:bg-[#5EEAD4]' : 'bg-[#D5DCEA] dark:bg-[#25304A]'
                      }`}>
                      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${s.is_enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </td>
                  {/* Actions */}
                  <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                    <div className="relative">
                      <button
                        onClick={() => setOpenMenu(openMenu === s.id ? null : s.id)}
                        className={`p-1.5 rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] ${C.muted}`}>
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                      {openMenu === s.id && (
                        <div className={`absolute right-0 top-8 z-10 w-40 rounded-[14px] shadow-lg border ${C.border} ${C.surface} py-1`}
                          onMouseLeave={() => setOpenMenu(null)}>
                          <button onClick={() => { setDrawer(s); setOpenMenu(null) }}
                            className={`w-full text-left px-4 py-2 text-sm ${C.text} hover:${C.raised}`}>Edit</button>
                          <button onClick={() => { canEdit && handleToggle(s); setOpenMenu(null) }} disabled={!canEdit}
                            className={`w-full text-left px-4 py-2 text-sm ${C.text} hover:${C.raised} disabled:opacity-40`}>
                            {s.is_enabled ? 'Disable' : 'Enable'}
                          </button>
                          <div className={`my-1 border-t ${C.border}`} />
                          <button onClick={() => { canDelete && handleDelete(s.id); setOpenMenu(null) }} disabled={!canDelete}
                            className="w-full text-left px-4 py-2 text-sm text-[#B81C34] dark:text-[#FF6B7A] hover:bg-[#B81C34]/10 disabled:opacity-40">
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Schedule drawer */}
      {drawer && (
        <ScheduleDrawer
          schedule={drawer}
          onClose={() => setDrawer(null)}
          onSaved={fetchData}
          workflows={[]}
        />
      )}
    </div>
  )
}
