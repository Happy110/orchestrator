import client from './client'
import type { Variable, PaginatedResponse } from '../types'

export const variablesApi = {
  list: (_params?: { page?: number; size?: number; scope?: string }) =>
    client.get<Variable[]>('/variables').then(r => ({
      items: r.data,
      total: r.data.length,
      page: 1,
      size: r.data.length,
    } as PaginatedResponse<Variable>)),
  get: (id: number) => client.get<Variable>(`/variables/${id}`).then(r => r.data),
  create: (data: Partial<Variable>) => client.post<Variable>('/variables', data).then(r => r.data),
  update: (id: number, data: Partial<Variable>) => client.put<Variable>(`/variables/${id}`, data).then(r => r.data),
  delete: (id: number) => client.delete(`/variables/${id}`),
}
