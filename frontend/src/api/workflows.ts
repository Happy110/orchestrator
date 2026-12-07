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
  run: (id: number, dry_run = false) => client.post(`/workflows/${id}/run${dry_run ? '?dry_run=true' : ''}`).then(r => r.data),
  testRun: (id: number, testVariables: Record<string, unknown> = {}) =>
    client.post(`/workflows/${id}/test-run`, testVariables).then(r => r.data),
  enable: (id: number) => client.put<Workflow>(`/workflows/${id}`, { is_active: true }).then(r => r.data),
  disable: (id: number) => client.put<Workflow>(`/workflows/${id}`, { is_active: false }).then(r => r.data),
  cancelExecution: (execId: number) =>
    client.post(`/workflow-executions/${execId}/cancel`).then(r => r.data),
  listExecutions: (id: number, limit = 1) =>
    client.get(`/workflows/${id}/executions?limit=${limit}`).then(r => r.data),
  exportWorkflow: (id: number) => client.get(`/workflows/${id}/export`).then(r => r.data),
  importWorkflow: (payload: Record<string, unknown>) => client.post<Workflow>('/workflows/import', payload).then(r => r.data),
  // Template endpoints
  listTemplates: () => client.get<Workflow[]>('/workflow-templates/').then(r => r.data),
  saveAsTemplate: (id: number) => client.post(`/workflow-templates/${id}/save-as-template`).then(r => r.data),
  unmarkTemplate: (id: number) => client.post(`/workflow-templates/${id}/unmark-template`).then(r => r.data),
  cloneWorkflow: (id: number, name: string) =>
    client.post<Workflow>(`/workflow-templates/${id}/clone?name=${encodeURIComponent(name)}`).then(r => r.data),
}
