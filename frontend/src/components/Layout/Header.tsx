import { Bell } from 'lucide-react'
import { useAppStore } from '../../store'

export function Header({ title }: { title?: string }) {
  const notifications = useAppStore(s => s.notifications)
  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6">
      <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
      <div className="relative">
        <Bell className="w-5 h-5 text-gray-500" />
        {notifications.length > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-white text-xs flex items-center justify-center">
            {notifications.length}
          </span>
        )}
      </div>
    </header>
  )
}
