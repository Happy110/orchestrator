import { NavLink, useNavigate } from 'react-router-dom'
import { Zap, Gauge, Briefcase, GitBranch, Play, Clock, Lock, Users, Settings, LogOut, ChevronRight } from 'lucide-react'
import { clsx } from 'clsx'
import { useAppStore } from '../../store'
import config from '../../config'

const mainLinks = [
  { to: '/',           label: 'Pulse',  icon: Gauge },
  { to: '/workflows',  label: 'Flows',  icon: GitBranch },
  { to: '/jobs',       label: 'Jobs',   icon: Briefcase },
  { to: '/executions', label: 'Runs',   icon: Play },
  { to: '/schedules',  label: 'Plan',   icon: Clock },
  { to: '/variables',  label: 'Vault',  icon: Lock },
]
const adminLinks = [
  { to: '/users', label: 'Access', icon: Users },
]

export function Sidebar() {
  const expanded = useAppStore(s => !s.compactSidebar)
  const setCompact = useAppStore(s => s.setCompactSidebar)
  const user = useAppStore(s => s.user)
  const logout = useAppStore(s => s.logout)
  const navigate = useNavigate()
  const isAdmin = user?.role === 'admin'

  const cls = (active: boolean) => clsx(
    'flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-sm font-medium transition-colors',
    !expanded && 'justify-center',
    active
      ? 'bg-[#5EEAD4]/15 text-[#0F6E66] dark:text-[#5EEAD4]'
      : 'text-[#47536B] dark:text-[#9AA8C7] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]'
  )

  return (
    <aside className={clsx(
      'flex flex-col h-screen sticky top-0 border-r border-[#D5DCEA] dark:border-[#25304A] bg-white dark:bg-[#0E1422] transition-all duration-200 flex-shrink-0 z-20',
      expanded ? 'w-[220px]' : 'w-[72px]'
    )}>
      {/* Logo / pin toggle */}
      <button
        onClick={() => setCompact(expanded)}
        className="h-[56px] flex items-center gap-2.5 px-4 border-b border-[#D5DCEA] dark:border-[#25304A] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors flex-shrink-0 w-full"
        aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
      >
        <div className="w-8 h-8 rounded-[8px] bg-[#0F6E66] dark:bg-[#5EEAD4] flex items-center justify-center flex-shrink-0">
          <Zap className="w-4 h-4 text-white dark:text-[#070A12]" />
        </div>
        {expanded && (
          <>
            <span className="font-semibold text-[#0F1729] dark:text-[#EAF0FF] text-sm flex-1 text-left truncate">
              {config.appName}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-[#9AA8C7] rotate-180 flex-shrink-0" />
          </>
        )}
      </button>

      {/* Main nav */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
        {mainLinks.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            title={!expanded ? label : undefined}
            className={({ isActive }) => cls(isActive)}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {expanded && <span>{label}</span>}
          </NavLink>
        ))}

        {isAdmin && adminLinks.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            title={!expanded ? label : undefined}
            className={({ isActive }) => cls(isActive)}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {expanded && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>

      {/* Bottom */}
      <div className="px-2 pb-3 border-t border-[#D5DCEA] dark:border-[#25304A] pt-2 space-y-0.5">
        <NavLink
          to="/settings"
          title={!expanded ? 'Settings' : undefined}
          className={({ isActive }) => cls(isActive)}
        >
          <Settings className="w-4 h-4 flex-shrink-0" />
          {expanded && 'Settings'}
        </NavLink>
        <button
          onClick={() => { logout(); navigate('/login') }}
          title={!expanded ? 'Sign out' : undefined}
          className={clsx(
            'w-full flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-sm font-medium transition-colors text-[#B81C34] dark:text-[#FF6B7A] hover:bg-[#B81C34]/10 dark:hover:bg-[#FF6B7A]/10',
            !expanded && 'justify-center'
          )}
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          {expanded && 'Sign out'}
        </button>
        {expanded && user && (
          <p className="text-xs text-[#47536B] dark:text-[#9AA8C7] px-3 pt-1 truncate">
            {user.username} · {user.role}
          </p>
        )}
      </div>
    </aside>
  )
}
