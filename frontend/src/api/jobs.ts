import client from './client'
import type { Job, PaginatedResponse } from '../types'

export const jobsApi = {
  list: (params?: { page?: number; size?: number; search?: string; is_active?: boolean }) => {
    const { size, ...rest } = params ?? {}
    return client.get<PaginatedResponse<Job>>('/jobs', { params: { ...rest, page_size: size } }).then(r => r.data)
  },
  get: (id: number) => client.get<Job>(`/jobs/${id}`).then(r => r.data),
  create: (data: Partial<Job>) => client.post<Job>('/jobs', data).then(r => r.data),
  update: (id: number, data: Partial<Job>) => client.put<Job>(`/jobs/${id}`, data).then(r => r.data),
  delete: (id: number) => client.delete(`/jobs/${id}`),
  run: (id: number) => client.post(`/jobs/${id}/run`).then(r => r.data),
  clone: (id: number) => client.post<Job>(`/jobs/${id}/clone`).then(r => r.data),
  bulkDelete: (ids: number[]) =>
    client.delete<{ deleted: number }>('/jobs?force=true', { data: ids }).then(r => r.data),
}
