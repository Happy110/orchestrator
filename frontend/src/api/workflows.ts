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
  enable: (id: number) => client.put<Workflow>(`/workflows/${id}`, { is_active: true }).then(r => r.data),
  disable: (id: number) => client.put<Workflow>(`/workflows/${id}`, { is_active: false }).then(r => r.data),
  cancelExecution: (execId: number) =>
    client.post(`/workflow-executions/${execId}/cancel`).then(r => r.data),
  listExecutions: (id: number, limit = 1) =>
    client.get(`/workflows/${id}/executions?limit=${limit}`).then(r => r.data),
}
