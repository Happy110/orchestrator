import client from './client'

export interface ApiKey {
  id: number
  name: string
  key_prefix: string
  description?: string
  is_active: boolean
  permissions: string
  last_used_at?: string
  expires_at?: string
  created_at: string
}

export interface ApiKeyCreated extends ApiKey {
  raw_key: string
}

export const apiKeysApi = {
  list: () => client.get<ApiKey[]>('/api-keys').then(r => r.data),
  create: (data: { name: string; description?: string; permissions?: string; expires_at?: string }) =>
    client.post<ApiKeyCreated>('/api-keys', data).then(r => r.data),
  toggle: (id: number) => client.patch<ApiKey>(`/api-keys/${id}/toggle`).then(r => r.data),
  delete: (id: number) => client.delete(`/api-keys/${id}`),
}
