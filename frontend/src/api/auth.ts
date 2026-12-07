import client from './client'

export interface LoginRequest {
  username: string
  password: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  user_id: number
  username: string
  role: string
  full_name: string | null
}

export interface UserRead {
  id: number
  username: string
  email: string | null
  full_name: string | null
  role: string
  is_active: boolean
}

export const authApi = {
  login: (body: LoginRequest) => client.post<TokenResponse>('/auth/login', body).then(r => r.data),
  me: () => client.get<UserRead>('/auth/me').then(r => r.data),
  permissions: () => client.get<Record<string, Record<string, boolean>>>('/auth/permissions').then(r => r.data),
}
