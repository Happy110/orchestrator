import client from './client'
import type { Execution, PaginatedResponse } from '../types'

export const executionsApi = {
  list: (params?: { page?: number; size?: number; job_id?: number; status?: string }) => {
    const { size, ...rest } = params ?? {}
    return client.get<PaginatedResponse<Execution>>('/executions', { params: { ...rest, page_size: size } }).then(r => r.data)
  },
  get: (id: number) => client.get<Execution>(`/executions/${id}`).then(r => r.data),
  cancel: (id: number) => client.post(`/executions/${id}/cancel`).then(r => r.data),
  retry: (id: number) => client.post(`/executions/${id}/retry`).then(r => r.data),
  bulkDelete: (ids: number[]) =>
    client.delete<{ deleted: number }>('/executions', { data: ids }).then(r => r.data),
}
