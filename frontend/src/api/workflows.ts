import client from './client'
import type { Workflow, PaginatedResponse } from '../types'

export const workflowsApi = {
  list: (_params?: { page?: number; size?: number }) =>
    client.get<Workflow[]>('/workflows').then(r => ({
      items: r.data,
      total: r.data.length,
      page: 1,
      size: r.data.length,
    } as PaginatedResponse<Workflow>)),
  get: (id: number) => client.get<Workflow>(`/workflows/${id}`).then(r => r.data),
  create: (data: Partial<Workflow>) => client.post<Workflow>('/workflows', data).then(r => r.data),
  update: (id: number, data: Partial<Workflow>) => client.put<Workflow>(`/workflows/${id}`, data).then(r => r.data),
  delete: (id: number) => client.delete(`/workflows/${id}`),
  run: (id: number) => client.post(`/workflows/${id}/run`).then(r => r.data),
}
