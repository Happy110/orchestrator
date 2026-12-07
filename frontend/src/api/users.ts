import client from './client'

export interface UserCreate {
  username: string
  email?: string
  full_name?: string
  role: string
  is_active?: boolean
  password: string
}

export interface UserUpdate {
  email?: string
  full_name?: string
  role?: string
  is_active?: boolean
  password?: string
}

export interface UserRead {
  id: number
  username: string
  email: string | null
  full_name: string | null
  role: string
  is_active: boolean
}

export interface UserList {
  items: UserRead[]
  total: number
}

export const usersApi = {
  list: (skip = 0, limit = 50) =>
    client.get<UserList>('/users', { params: { skip, limit } }).then(r => r.data),
  get: (id: number) => client.get<UserRead>(`/users/${id}`).then(r => r.data),
  create: (body: UserCreate) => client.post<UserRead>('/users', body).then(r => r.data),
  update: (id: number, body: UserUpdate) =>
    client.patch<UserRead>(`/users/${id}`, body).then(r => r.data),
  delete: (id: number) => client.delete(`/users/${id}`),
}
