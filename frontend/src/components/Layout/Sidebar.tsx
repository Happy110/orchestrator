import { NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, GitBranch, Cpu, Play, Clock, KeyRound, Users, Zap, LogOut, Sun, Moon, Monitor } from 'lucide-react'
import { clsx } from 'clsx'
import { useAppStore } from '../../store'
import type { Theme } from '../../store'

const NAV = [
  { to: '/',           label: 'Overview',  icon: LayoutDashboard },
  { to: '/workflows',  label: 'Pipelines', icon: GitBranch },
  { to: '/jobs',       label: 'Tasks',     icon: Cpu },
  { to: '/executions', label: 'Runs',      icon: Play },
  { to: '/schedules',  label: 'Schedules', icon: Clock },
  { to: '/variables',  label: 'Variables', icon: KeyRound },
]

const THEME_ICONS: Record<Theme, React.ElementType> = { light: Sun, dark: Moon, system: Monitor }
const THEME_LABELS: Record<Theme, string> = { light: 'Light', dark: 'Dark', system: 'System' }
const NEXT_THEME: Record<Theme, Theme> = { light: 'dark', dark: 'system', system: 'light' }

export function Sidebar() {
  const user     = useAppStore(s => s.user)
  const logout   = useAppStore(s => s.logout)
  const theme    = useAppStore(s => s.theme)
  const setTheme = useAppStore(s => s.setTheme)
  const navigate = useNavigate()
  const isAdmin  = user?.role === 'admin'

  const linkCls = (active: boolean) => clsx(
    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors mx-2',
    active
      ? 'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
  )

  const ThemeIcon = THEME_ICONS[theme]

  return (
    <aside className="w-60 flex-shrink-0 h-screen sticky top-0 flex flex-col bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700">
      {/* Logo */}
      <button
        onClick={() => window.location.href = '/'}
        className="flex items-center gap-2.5 px-5 h-14 border-b border-gray-200 dark:border-gray-700 flex-shrink-0 w-full text-left hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
      >
        <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center flex-shrink-0">
          <Zap className="w-4 h-4 text-white" />
        </div>
        <span className="font-semibold text-gray-900 dark:text-gray-100 text-sm">Orchestrator</span>
      </button>

      {/* Nav */}
      <nav className="flex-1 py-3 space-y-0.5 overflow-y-auto">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => linkCls(isActive)}
          >
            <Icon className="w-4 h-4 flex-shrink-0" />
            {label}
          </NavLink>
        ))}

        {isAdmin && (
          <NavLink to="/users" className={({ isActive }) => linkCls(isActive)}>
            <Users className="w-4 h-4 flex-shrink-0" />
            Access
          </NavLink>
        )}
      </nav>

      {/* Bottom */}
      <div className="border-t border-gray-200 dark:border-gray-700 p-3 space-y-1 flex-shrink-0">
        {/* Theme toggle */}
        <button
          onClick={() => setTheme(NEXT_THEME[theme])}
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors w-full text-left"
        >
          <ThemeIcon className="w-4 h-4 flex-shrink-0" />
          {THEME_LABELS[theme]}
        </button>

        {/* User info */}
        {user && (
          <div className="px-3 py-2">
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
              {user.full_name || user.username}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">{user.role}</p>
          </div>
        )}

        {/* Sign out */}
        <button
          onClick={() => { logout(); navigate('/login') }}
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 transition-colors w-full text-left"
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          Sign out
        </button>
      </div>
    </aside>
  )
}
