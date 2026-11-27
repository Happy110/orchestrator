import { create } from 'zustand'
import type { Job, Execution } from '../types'

interface Notification {
  id: string
  message: string
  type: 'success' | 'error' | 'info'
}

interface AppStore {
  jobs: Job[]
  setJobs: (jobs: Job[]) => void
  recentExecutions: Execution[]
  setRecentExecutions: (executions: Execution[]) => void
  notifications: Notification[]
  addNotification: (msg: string, type?: Notification['type']) => void
  removeNotification: (id: string) => void
}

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
}))
