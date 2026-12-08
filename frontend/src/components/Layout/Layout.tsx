import { Outlet, Navigate } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { useAppStore } from '../../store'
import { useFetchPermissions } from '../../hooks/usePermissions'

export function Layout() {
  const isAuthenticated = useAppStore(s => s.isAuthenticated)
  useFetchPermissions()

  if (!isAuthenticated) return <Navigate to="/login" replace />

  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-gray-950">
      <Sidebar />
      <main className="flex-1 min-w-0 overflow-auto p-8">
        <Outlet />
      </main>
    </div>
  )
}
