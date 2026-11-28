import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Briefcase, GitBranch, Play, Variable, Clock, Zap, Shield, Settings } from 'lucide-react'
import { clsx } from 'clsx'
import { useAppStore } from '../../store'

const mainLinks = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/workflows', label: 'Workflows', icon: GitBranch },
  { to: '/executions', label: 'Executions', icon: Play },
  { to: '/schedules', label: 'Schedules', icon: Clock },
  { to: '/variables', label: 'Variables', icon: Variable },
  { to: '/credentials', label: 'Credentials', icon: Shield },
]

export function Sidebar() {
  const compact = useAppStore(s => s.compactSidebar)

  return (
    <aside className={clsx(
      'bg-white border-r border-gray-200 flex flex-col h-screen sticky top-0 transition-all duration-300',
      compact ? 'w-16' : 'w-60'
    )}>
      {/* Logo */}
      <div className={clsx('flex items-center gap-2 border-b border-gray-200', compact ? 'px-3 py-5 justify-center' : 'px-6 py-5')}>
        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center flex-shrink-0">
          <Zap className="w-5 h-5 text-white" />
        </div>
        {!compact && <span className="font-bold text-gray-900 text-lg">Orchestrator</span>}
      </div>

      {/* Main nav */}
      <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
        {mainLinks.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            title={compact ? label : undefined}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                compact ? 'justify-center' : '',
                isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              )
            }
          >
            <Icon className="w-5 h-5 flex-shrink-0" />
            {!compact && label}
          </NavLink>
        ))}
      </nav>

      {/* Bottom: Settings */}
      <div className="px-2 pb-3 border-t border-gray-200 pt-3 space-y-1">
        <NavLink
          to="/settings"
          title={compact ? 'Settings' : undefined}
          className={({ isActive }) =>
            clsx(
              'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
              compact ? 'justify-center' : '',
              isActive
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            )
          }
        >
          <Settings className="w-5 h-5 flex-shrink-0" />
          {!compact && 'Settings'}
        </NavLink>
        {!compact && <p className="text-xs text-gray-400 px-3 mt-2">v0.1.0 · Native</p>}
      </div>
    </aside>
  )
}
