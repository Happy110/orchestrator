import client from './client'

export type CredentialType = 'password' | 'api_key' | 'token' | 'ssh_key' | 'certificate' | 'other'

export interface Credential {
  id: number
  name: string
  service: string
  cred_type: CredentialType
  description: string | null
  username: string | null
  tags: string | null
  created_at: string
  updated_at: string
}

export interface CredentialReveal extends Credential {
  value: string
}

export interface CredentialCreate {
  name: string
  service: string
  cred_type: CredentialType
  value: string
  description?: string
  username?: string
  tags?: string
}

export interface CredentialUpdate {
  name?: string
  service?: string
  cred_type?: CredentialType
  value?: string
  description?: string
  username?: string
  tags?: string
}

export const credentialsApi = {
  list: (params?: { search?: string; service?: string; cred_type?: CredentialType }) =>
    client.get<Credential[]>('/credentials', { params }).then(r => r.data),

  get: (id: number) =>
    client.get<Credential>(`/credentials/${id}`).then(r => r.data),

  reveal: (id: number) =>
    client.get<CredentialReveal>(`/credentials/${id}/reveal`).then(r => r.data),

  create: (payload: CredentialCreate) =>
    client.post<Credential>('/credentials', payload).then(r => r.data),

  update: (id: number, payload: CredentialUpdate) =>
    client.put<Credential>(`/credentials/${id}`, payload).then(r => r.data),

  delete: (id: number) =>
    client.delete(`/credentials/${id}`),

  bulkDelete: (ids: number[]) =>
    client.delete<{ deleted: number }>('/credentials', { data: ids }).then(r => r.data),

  listServices: () =>
    client.get<string[]>('/credentials/services/list').then(r => r.data),
}
