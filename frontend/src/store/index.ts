import { create } from 'zustand'
import type { Job, Execution } from '../types'

export type Permissions = Record<string, Record<string, boolean>>

export interface AuthUser {
  id: number
  username: string
  role: string
  full_name: string | null
}

export type Theme = 'light' | 'dark' | 'system'

interface Notification {
  id: string
  message: string
  type: 'success' | 'error' | 'info'
}

const DARK_STYLES = `
html.dark body { background-color: #22272e !important; color: #adbac7 !important; }
html.dark [class*="text-[#1"], html.dark [class*="text-[#2"],
html.dark [class*="text-[#3"], html.dark [class*="text-[#4"],
html.dark [class*="text-[#5"], html.dark [class*="text-[#6"],
html.dark [class*="text-[#7"], html.dark [class*="text-[#8"] { color: #adbac7; }
html.dark .bg-white { background-color: #2d333b !important; }
html.dark [class*="bg-[#f6f8fa]"] { background-color: #22272e !important; }
html.dark [class*="bg-[#eff2f5]"] { background-color: #2d333b !important; }
html.dark [class*="bg-[#ddf4ff]"] { background-color: rgba(83,155,245,0.1) !important; }
html.dark [class*="bg-[#dafbe1]"] { background-color: rgba(87,171,90,0.1) !important; }
html.dark [class*="bg-[#ffebe9]"] { background-color: rgba(229,83,75,0.1) !important; }
html.dark [class*="bg-[#fff8c5]"] { background-color: rgba(198,144,38,0.1) !important; }
html.dark [class*="border-[#d1d9e0]"] { border-color: #444c56 !important; }
html.dark [class*="border-[#0969da]"] { border-color: #539bf5 !important; }
html.dark [class*="text-[#0969da]"] { color: #539bf5 !important; }
html.dark [class*="text-[#1f883d]"] { color: #57ab5a !important; }
html.dark [class*="text-[#116329]"] { color: #57ab5a !important; }
html.dark [class*="text-[#cf222e]"] { color: #e5534b !important; }
html.dark [class*="text-[#a40e26]"] { color: #e5534b !important; }
html.dark [class*="text-[#9a6700]"] { color: #c69026 !important; }
html.dark [class*="text-[#4b3000]"] { color: #c69026 !important; }
html.dark [class*="text-[#59636e]"] { color: #768390 !important; }
html.dark [class*="text-[#818b98]"] { color: #636e7b !important; }
html.dark [class*="text-[#0550ae]"] { color: #539bf5 !important; }
html.dark input, html.dark select, html.dark textarea { background-color: #2d333b !important; border-color: #444c56 !important; color: #adbac7 !important; }
html.dark input::placeholder, html.dark textarea::placeholder { color: #636e7b !important; }
html.dark select option { background-color: #2d333b; }
html.dark .bg-gray-50 { background-color: #22272e !important; }
html.dark .bg-gray-100 { background-color: #2d333b !important; }
html.dark .bg-gray-200 { background-color: #373e47 !important; }
html.dark .text-gray-900, html.dark .text-gray-800 { color: #adbac7 !important; }
html.dark .text-gray-700 { color: #909dab !important; }
html.dark .text-gray-600 { color: #768390 !important; }
html.dark .text-gray-500, html.dark .text-gray-400 { color: #636e7b !important; }
html.dark .border-gray-100 { border-color: #373e47 !important; }
html.dark .border-gray-200 { border-color: #444c56 !important; }
html.dark .border-gray-300 { border-color: #545d68 !important; }
html.dark .text-blue-500, html.dark .text-blue-600 { color: #539bf5 !important; }
html.dark .text-green-500, html.dark .text-green-600 { color: #57ab5a !important; }
html.dark .text-emerald-500, html.dark .text-emerald-600, html.dark .text-emerald-700 { color: #57ab5a !important; }
html.dark .text-red-400, html.dark .text-red-500, html.dark .text-red-600 { color: #e5534b !important; }
html.dark .text-indigo-500, html.dark .text-indigo-600, html.dark .text-indigo-700 { color: #539bf5 !important; }
html.dark .bg-indigo-50, html.dark .bg-indigo-100 { background-color: rgba(83,155,245,0.08) !important; }
html.dark .bg-indigo-600 { background-color: #0969da !important; }
html.dark .bg-emerald-50 { background-color: rgba(87,171,90,0.1) !important; }
html.dark .bg-emerald-500 { background-color: #347d39 !important; }
html.dark .bg-red-50 { background-color: rgba(229,83,75,0.08) !important; }
html.dark .border-indigo-500 { border-color: #539bf5 !important; }
html.dark ::-webkit-scrollbar { width: 8px; height: 8px; }
html.dark ::-webkit-scrollbar-track { background: #22272e; }
html.dark ::-webkit-scrollbar-thumb { background: #444c56; border-radius: 4px; }
html.dark .react-flow__background { background-color: #1c2128 !important; }
html.dark .react-flow__node { background-color: #2d333b !important; border-color: #444c56 !important; color: #adbac7 !important; }
`

let darkStyleEl: HTMLStyleElement | null = null

function applyTheme(theme: Theme) {
  const root = document.documentElement
  const isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)

  if (isDark) {
    root.classList.add('dark')
    if (!darkStyleEl) {
      darkStyleEl = document.createElement('style')
      darkStyleEl.id = 'orchestrator-dark-mode'
      document.head.appendChild(darkStyleEl)
    }
    darkStyleEl.textContent = DARK_STYLES
  } else {
    root.classList.remove('dark')
    if (darkStyleEl) {
      darkStyleEl.textContent = ''
    }
  }
}

interface AppStore {
  // Auth
  token: string | null
  user: AuthUser | null
  isAuthenticated: boolean
  permissions: Permissions | null
  setAuth: (token: string, user: AuthUser) => void
  setPermissions: (p: Permissions) => void
  logout: () => void
  // App state
  jobs: Job[]
  setJobs: (jobs: Job[]) => void
  recentExecutions: Execution[]
  setRecentExecutions: (executions: Execution[]) => void
  notifications: Notification[]
  addNotification: (msg: string, type?: Notification['type']) => void
  removeNotification: (id: string) => void
  theme: Theme
  setTheme: (t: Theme) => void
  compactSidebar: boolean
  setCompactSidebar: (v: boolean) => void
  dashboardDate: Date | null
  setDashboardDate: (d: Date | null) => void
}

const savedTheme = (localStorage.getItem('theme') as Theme) ?? 'light'
applyTheme(savedTheme)

const savedToken = localStorage.getItem('token')

export const useAppStore = create<AppStore>((set) => ({
  // Auth
  token: savedToken,
  user: null,
  isAuthenticated: !!savedToken,
  permissions: null,
  setAuth: (token, user) => {
    localStorage.setItem('token', token)
    set({ token, user, isAuthenticated: true })
  },
  setPermissions: (permissions) => set({ permissions }),
  logout: () => {
    localStorage.removeItem('token')
    set({ token: null, user: null, isAuthenticated: false, permissions: null })
  },
  // App state
  jobs: [],
  setJobs: (jobs) => set({ jobs }),
  recentExecutions: [],
  setRecentExecutions: (recentExecutions) => set({ recentExecutions }),
  notifications: [],
  addNotification: (message, type = 'info') =>
    set((s) => ({
      notifications: [...s.notifications, { id: Date.now().toString(), message, type }],
    })),
  removeNotification: (id) =>
    set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) })),
  theme: savedTheme,
  setTheme: (t) => {
    localStorage.setItem('theme', t)
    applyTheme(t)
    set({ theme: t })
  },
  compactSidebar: localStorage.getItem('compactSidebar') === 'true',
  setCompactSidebar: (v) => {
    localStorage.setItem('compactSidebar', String(v))
    set({ compactSidebar: v })
  },
  dashboardDate: null,
  setDashboardDate: (d) => set({ dashboardDate: d }),
}))
