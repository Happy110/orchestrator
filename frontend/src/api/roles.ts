import client from './client'

export const RESOURCES = [
  { key: 'jobs',         label: 'Jobs' },
  { key: 'workflows',    label: 'Workflows' },
  { key: 'executions',   label: 'Executions' },
  { key: 'variables',    label: 'Variables' },
  { key: 'schedules',    label: 'Schedules' },
  { key: 'users',        label: 'Users' },
  { key: 'settings',     label: 'Settings' },
  { key: 'system_roles', label: 'System Roles' },
]

export interface Role {
  id: number
  name: string
  description: string | null
  is_system: boolean
  permissions: Record<string, Record<string, boolean>>
}

export interface RoleCreate {
  name: string
  description?: string
  is_system?: boolean
  permissions: Record<string, Record<string, boolean>>
}

export interface RoleUpdate {
  name?: string
  description?: string
  is_system?: boolean
  permissions?: Record<string, Record<string, boolean>>
}

export interface RoleList {
  items: Role[]
  total: number
}

export const rolesApi = {
  list: () => client.get<RoleList>('/roles').then(r => r.data),
  all: () => client.get<Role[]>('/roles/all').then(r => r.data),
  get: (id: number) => client.get<Role>(`/roles/${id}`).then(r => r.data),
  create: (body: RoleCreate) => client.post<Role>('/roles', body).then(r => r.data),
  update: (id: number, body: RoleUpdate) =>
    client.patch<Role>(`/roles/${id}`, body).then(r => r.data),
  delete: (id: number) => client.delete(`/roles/${id}`),
}
