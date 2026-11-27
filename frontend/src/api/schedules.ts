import client from './client'
import type { Schedule, PaginatedResponse } from '../types'

export const schedulesApi = {
  list: (_params?: { page?: number; size?: number }) =>
    client.get<Schedule[]>('/schedules').then(r => ({
      items: r.data,
      total: r.data.length,
      page: 1,
      size: r.data.length,
    } as PaginatedResponse<Schedule>)),
  get: (id: number) => client.get<Schedule>(`/schedules/${id}`).then(r => r.data),
  create: (data: Partial<Schedule>) => client.post<Schedule>('/schedules', data).then(r => r.data),
  update: (id: number, data: Partial<Schedule>) => client.put<Schedule>(`/schedules/${id}`, data).then(r => r.data),
  delete: (id: number) => client.delete(`/schedules/${id}`),
  enable: (id: number) => client.post(`/schedules/${id}/enable`).then(r => r.data),
  disable: (id: number) => client.post(`/schedules/${id}/disable`).then(r => r.data),
}
