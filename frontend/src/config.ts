const config = {
  appName:         'Orchestrator',
  appVersion:      '1.0.0',
  apiBase:         (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000',
  refreshInterval: Number(import.meta.env.VITE_REFRESH_INTERVAL ?? 15000),
  pageSize:        Number(import.meta.env.VITE_PAGE_SIZE ?? 50),
} as const

export default config
