import { NavLink, Link, useLocation } from 'react-router-dom'
import { LayoutDashboard, Briefcase, GitBranch, Play, Variable, Clock, Zap, Settings } from 'lucide-react'
import { clsx } from 'clsx'
import { useAppStore } from '../../store'
import config from '../../config'

const mainLinks = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/workflows', label: 'Workflows', icon: GitBranch },
  { to: '/executions', label: 'Executions', icon: Play },
  { to: '/schedules', label: 'Schedules', icon: Clock },
  { to: '/variables', label: 'Variables', icon: Variable },
]

export function Sidebar() {
  const compact = useAppStore(s => s.compactSidebar)
  const { pathname } = useLocation()

  const navClass = (to: string, isActive: boolean) => {
    const active = to === '/' ? isActive : (isActive || pathname.startsWith(to))
    return clsx(
      'flex items-center gap-2 px-2 py-1.5 rounded-md text-sm font-medium transition-colors',
      compact ? 'justify-center' : '',
      active
        ? 'bg-[#ddf4ff] dark:bg-[#1b4b91]/30 text-[#0969da] dark:text-[#539bf5] font-semibold'
        : 'text-[#25292e] dark:text-[#adbac7] hover:bg-[#eff2f5] dark:hover:bg-[#2d333b]'
    )
  }

  return (
    <aside className={clsx(
      'bg-[#f6f8fa] dark:bg-[#22272e] border-r border-[#d1d9e0] dark:border-[#444c56] flex flex-col h-screen sticky top-0 transition-all duration-200',
      compact ? 'w-16' : 'w-[220px]'
    )}>
      {/* Logo */}
      <Link
        to="/"
        className={clsx(
          'h-12 flex items-center gap-2 border-b border-[#d1d9e0] dark:border-[#444c56] hover:bg-[#eff2f5] dark:hover:bg-[#2d333b] transition-colors flex-shrink-0',
          compact ? 'px-3 justify-center' : 'px-4'
        )}
      >
        <div className="w-7 h-7 rounded-md bg-[#1f883d] flex items-center justify-center flex-shrink-0">
          <Zap className="w-4 h-4 text-white" />
        </div>
        {!compact && <span className="font-semibold text-[#1f2328] dark:text-[#adbac7] text-sm">{config.appName}</span>}
      </Link>

      {/* Main nav */}
      <nav className="flex-1 px-2 py-2 space-y-0.5 overflow-y-auto">
        {mainLinks.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            title={compact ? label : undefined}
            className={({ isActive }) => navClass(to, isActive)}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {!compact && label}
          </NavLink>
        ))}
      </nav>

      {/* Bottom: Settings */}
      <div className="px-2 pb-2 border-t border-[#d1d9e0] dark:border-[#444c56] pt-2 space-y-0.5">
        <NavLink
          to="/settings"
          title={compact ? 'Settings' : undefined}
          className={({ isActive }) => navClass('/settings', isActive)}
        >
          <Settings className="w-4 h-4 flex-shrink-0" />
          {!compact && 'Settings'}
        </NavLink>
        {!compact && (
          <p className="text-xs text-[#59636e] dark:text-[#768390] px-2 pt-1">
            v{config.appVersion}
          </p>
        )}
      </div>
    </aside>
  )
}
