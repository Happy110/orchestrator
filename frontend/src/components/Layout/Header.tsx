import { useState, useRef, useEffect, useMemo } from 'react'
import { Bell, X, CheckCircle, AlertCircle, Info, Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAppStore } from '../../store'
import { useLocation } from 'react-router-dom'
import {
  format, startOfDay, isSameDay, isSameMonth,
  startOfMonth, endOfMonth, eachDayOfInterval,
  startOfWeek, endOfWeek, addMonths, subMonths, isAfter
} from 'date-fns'

function CalendarDropdown({
  selected,
  onSelect,
  onClose,
}: {
  selected: Date | null
  onSelect: (d: Date | null) => void
  onClose: () => void
}) {
  const [viewMonth, setViewMonth] = useState(startOfMonth(new Date()))
  const today = startOfDay(new Date())

  const days = useMemo(() => {
    const calStart = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 0 })
    const calEnd = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 0 })
    return eachDayOfInterval({ start: calStart, end: calEnd })
  }, [viewMonth])

  return (
    <div className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-[#2d333b] border border-[#d1d9e0] dark:border-[#444c56] rounded-md shadow-[0_8px_24px_rgba(31,35,40,0.12)] w-[220px]">
      <div className="px-3 py-2 border-b border-[#d1d9e0] dark:border-[#444c56] bg-[#f6f8fa] dark:bg-[#22272e] flex items-center justify-between">
        <span className="text-xs font-semibold text-[#1f2328]">Filter dashboard by date</span>
        <button onClick={onClose} className="text-[#59636e] hover:text-[#1f2328]">
          <X className="w-3 h-3" />
        </button>
      </div>
      <div className="p-2">
        <div className="flex items-center justify-between mb-1.5">
          <button onClick={() => setViewMonth(m => subMonths(m, 1))} className="p-0.5 rounded hover:bg-[#eff2f5] text-[#59636e]">
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-semibold text-[#1f2328]">{format(viewMonth, 'MMM yyyy')}</span>
          <button
            onClick={() => setViewMonth(m => addMonths(m, 1))}
            disabled={isSameMonth(viewMonth, today)}
            className="p-0.5 rounded hover:bg-[#eff2f5] text-[#59636e] disabled:opacity-30"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-7 mb-0.5">
          {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => (
            <div key={d} className="text-center text-[9px] font-semibold text-[#59636e]">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {days.map(day => {
            const inMonth = isSameMonth(day, viewMonth)
            const sel = selected ? isSameDay(day, selected) : false
            const tod = isSameDay(day, today)
            const fut = isAfter(startOfDay(day), today)
            let cls = 'w-full aspect-square flex items-center justify-center rounded text-[10px] font-medium transition-colors '
            if (!inMonth) cls += 'text-[#d1d9e0] '
            else if (sel) cls += 'bg-[#0969da] text-white '
            else if (tod) cls += 'ring-1 ring-[#0969da] text-[#0969da] font-semibold hover:bg-[#f6f8fa] '
            else cls += 'text-[#1f2328] hover:bg-[#f6f8fa] '
            if (fut) cls += 'opacity-30 cursor-not-allowed '
            else cls += 'cursor-pointer '
            return (
              <button key={day.toISOString()} disabled={fut} className={cls}
                onClick={() => { if (!fut) { onSelect(sel ? null : day); if (!sel) onClose() } }}>
                {format(day, 'd')}
              </button>
            )
          })}
        </div>
        {selected && (
          <button onClick={() => { onSelect(null); onClose() }}
            className="mt-1.5 w-full text-[10px] text-[#59636e] hover:text-[#0969da] text-center">
            Clear filter
          </button>
        )}
      </div>
    </div>
  )
}

export function Header({ title }: { title?: string }) {
  const notifications = useAppStore(s => s.notifications)
  const removeNotification = useAppStore(s => s.removeNotification)
  const dashboardDate = useAppStore(s => s.dashboardDate)
  const setDashboardDate = useAppStore(s => s.setDashboardDate)
  const [notifOpen, setNotifOpen] = useState(false)
  const [calOpen, setCalOpen] = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)
  const calRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const isDashboard = location.pathname === '/'

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false)
      if (calRef.current && !calRef.current.contains(e.target as Node)) setCalOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const iconFor = (type: string) => {
    if (type === 'success') return <CheckCircle className="w-4 h-4 text-[#1a7f37] flex-shrink-0" />
    if (type === 'error') return <AlertCircle className="w-4 h-4 text-[#d1242f] flex-shrink-0" />
    return <Info className="w-4 h-4 text-[#0969da] flex-shrink-0" />
  }

  return (
    <header className="h-12 bg-[#f6f8fa] dark:bg-[#22272e] border-b border-[#d1d9e0] dark:border-[#444c56] flex items-center justify-between px-4 flex-shrink-0">
      <h1 className="text-sm font-semibold text-[#1f2328]">
        {isDashboard && dashboardDate
          ? `Dashboard — ${format(dashboardDate, 'MMM d, yyyy')}`
          : title}
      </h1>

      <div className="flex items-center gap-1">
        {/* Calendar button — dashboard only */}
        {isDashboard && (
          <div className="relative" ref={calRef}>
            <button
              onClick={() => setCalOpen(o => !o)}
              title="Filter by date"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                dashboardDate
                  ? 'bg-[#ddf4ff] text-[#0969da] border border-[#0969da]/30'
                  : 'hover:bg-[#eff2f5] text-[#59636e]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              {dashboardDate ? format(dashboardDate, 'MMM d') : 'Date'}
            </button>
            {calOpen && (
              <CalendarDropdown
                selected={dashboardDate}
                onSelect={setDashboardDate}
                onClose={() => setCalOpen(false)}
              />
            )}
          </div>
        )}

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotifOpen(o => !o)}
            className="relative p-1.5 rounded-md hover:bg-[#eff2f5] transition-colors"
            title="Notifications"
          >
            <Bell className="w-4 h-4 text-[#59636e]" />
            {notifications.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-0.5 bg-[#cf222e] rounded-full border border-[#f6f8fa] dark:border-[#22272e] text-white text-[9px] font-bold flex items-center justify-center">
                {notifications.length > 9 ? '9+' : notifications.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-1 w-80 bg-white dark:bg-[#2d333b] rounded-md border border-[#d1d9e0] dark:border-[#444c56] z-50 overflow-hidden shadow-[0_8px_24px_rgba(31,35,40,0.12)]">
              <div className="flex items-center justify-between px-3 py-2 border-b border-[#d1d9e0] dark:border-[#444c56] bg-[#f6f8fa] dark:bg-[#22272e]">
                <span className="font-semibold text-xs text-[#1f2328]">Notifications</span>
                {notifications.length > 0 && (
                  <button onClick={() => notifications.forEach(n => removeNotification(n.id))}
                    className="text-xs text-[#59636e] hover:text-[#1f2328]">Clear all</button>
                )}
              </div>
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-[#59636e]">
                  <Bell className="w-7 h-7 mx-auto mb-2 text-[#d1d9e0]" />
                  No notifications
                </div>
              ) : (
                <ul className="max-h-80 overflow-y-auto divide-y divide-[#d1d9e0]">
                  {notifications.map(n => (
                    <li key={n.id} className="flex items-start gap-3 px-3 py-2.5 hover:bg-[#f6f8fa]">
                      {iconFor(n.type)}
                      <p className="text-xs text-[#25292e] flex-1 leading-snug">{n.message}</p>
                      <button onClick={() => removeNotification(n.id)}
                        className="text-[#818b98] hover:text-[#1f2328] flex-shrink-0 mt-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
