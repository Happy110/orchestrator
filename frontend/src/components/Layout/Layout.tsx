import { Outlet, useLocation, Navigate } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { useAppStore } from '../../store'
import { useFetchPermissions } from '../../hooks/usePermissions'
import { ToastStack } from '../ui/Toast'

export function Layout() {
  const { pathname: _pathname } = useLocation()
  const isAuthenticated = useAppStore(s => s.isAuthenticated)
  useFetchPermissions()

  if (!isAuthenticated) return <Navigate to="/login" replace />

  return (
    <div className="flex min-h-screen bg-[#F5F7FB] dark:bg-[#070A12]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <main className="flex-1 overflow-auto">
          <div className="px-8 py-6 w-full">
            <Outlet />
          </div>
        </main>
      </div>
      <ToastStack />
    </div>
  )
}
