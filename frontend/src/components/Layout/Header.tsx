import { useState, useRef, useEffect } from 'react'
import { Bell, X, CheckCircle, AlertCircle, Info } from 'lucide-react'
import { useAppStore } from '../../store'

export function Header({ title }: { title?: string }) {
  const notifications = useAppStore(s => s.notifications)
  const removeNotification = useAppStore(s => s.removeNotification)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const iconFor = (type: string) => {
    if (type === 'success') return <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
    if (type === 'error') return <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
    return <Info className="w-4 h-4 text-blue-500 flex-shrink-0" />
  }

  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6">
      <h1 className="text-lg font-semibold text-gray-900">{title}</h1>

      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen(o => !o)}
          className="relative p-2 rounded-lg hover:bg-gray-100 transition-colors"
          title="Notifications"
        >
          <Bell className="w-5 h-5 text-gray-500" />
          {notifications.length > 0 && (
            <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
          )}
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-gray-50">
              <span className="font-semibold text-sm text-gray-900">Notifications</span>
              {notifications.length > 0 && (
                <button
                  onClick={() => notifications.forEach(n => removeNotification(n.id))}
                  className="text-xs text-gray-400 hover:text-gray-600"
                >
                  Clear all
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-gray-400">
                <Bell className="w-8 h-8 mx-auto mb-2 text-gray-200" />
                No notifications
              </div>
            ) : (
              <ul className="max-h-80 overflow-y-auto divide-y divide-gray-50">
                {notifications.map(n => (
                  <li key={n.id} className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50">
                    {iconFor(n.type)}
                    <p className="text-sm text-gray-700 flex-1 leading-snug">{n.message}</p>
                    <button
                      onClick={() => removeNotification(n.id)}
                      className="text-gray-300 hover:text-gray-500 flex-shrink-0 mt-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
