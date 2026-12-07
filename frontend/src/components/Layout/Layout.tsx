import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'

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
  '/settings': 'Settings',
}

export function Layout() {
  const { pathname } = useLocation()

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
