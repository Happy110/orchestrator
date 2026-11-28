import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'

const titles: Record<string, string> = {
  '/': 'Dashboard',
  '/jobs': 'Jobs',
  '/workflows': 'Workflows',
  '/executions': 'Executions',
  '/schedules': 'Schedules',
  '/variables': 'Variables',
  '/credentials': 'Credential Vault',
  '/settings': 'Settings',
  '/audit-log': 'Audit Log',
}

export function Layout() {
  const { pathname } = useLocation()
  const title = titles[pathname] ?? 'Orchestrator'
  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header title={title} />
        <main className="flex-1 p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
