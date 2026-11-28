import { create } from 'zustand'
import type { Job, Execution } from '../types'

export type Theme = 'light' | 'dark' | 'system'

interface Notification {
  id: string
  message: string
  type: 'success' | 'error' | 'info'
}

function applyTheme(theme: Theme) {
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
  } else if (theme === 'light') {
    root.classList.remove('dark')
  } else {
    root.classList.toggle('dark', window.matchMedia('(prefers-color-scheme: dark)').matches)
  }
}

interface AppStore {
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

export const useAppStore = create<AppStore>((set) => ({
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
