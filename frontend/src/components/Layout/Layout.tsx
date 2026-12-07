import { Outlet, useLocation, Navigate } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { useAppStore } from '../../store'
import { useFetchPermissions } from '../../hooks/usePermissions'

const titles: Record<string, string> = {
  '/': 'Dashboard',
  '/jobs': 'Jobs',
  '/jobs/new': 'New Job',
  '/workflows': 'Workflows',
  '/executions': 'Executions',
  '/schedules': 'Schedules',
  '/schedules/new': 'New Schedule',
  '/variables': 'Variables',
  '/variables/new': 'New Variable',
  '/users': 'Users',
  '/users/new': 'New User',
  '/roles': 'Roles',
  '/roles/new': 'New Role',
  '/settings': 'Settings',
}

export function Layout() {
  const { pathname } = useLocation()
  const isAuthenticated = useAppStore(s => s.isAuthenticated)
  useFetchPermissions()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  let title = titles[pathname]
  if (!title) {
    if (pathname.endsWith('/edit')) title = 'Edit'
    else title = 'Orchestrator'
  }

  return (
    <div className="flex min-h-screen bg-[#f6f8fa] dark:bg-[#22272e]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header title={title} />
        <main className="flex-1 p-6 overflow-auto dark:bg-[#22272e]">
          <div className="max-w-[1280px] mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
