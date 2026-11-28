import client from './client'

export interface AuditLogEntry {
  id: number
  timestamp: string
  action: string
  resource_type?: string
  resource_id?: string
  resource_name?: string
  actor: string
  details?: Record<string, unknown>
  ip_address?: string
  status: string
}

export interface AuditLogPage {
  items: AuditLogEntry[]
  total: number
  page: number
  page_size: number
}

export const auditApi = {
  list: (params?: { page?: number; page_size?: number; action?: string; resource_type?: string; actor?: string }) =>
    client.get<AuditLogPage>('/audit-logs', { params }).then(r => r.data),
}
