import { useEffect } from 'react'
import { authApi } from '../api/auth'
import { useAppStore } from '../store'

export function useFetchPermissions() {
  const token       = useAppStore(s => s.token)
  const user        = useAppStore(s => s.user)
  const setAuth     = useAppStore(s => s.setAuth)
  const setPermissions = useAppStore(s => s.setPermissions)

  useEffect(() => {
    if (!token) return
    // Restore user from /auth/me on page refresh (user is null but token exists)
    if (!user) {
      authApi.me()
        .then(u => setAuth(token, { id: u.id, username: u.username, role: u.role, full_name: u.full_name }))
        .catch(() => {})
    }
    authApi.permissions().then(setPermissions).catch(() => {})
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps
}

export function useHasPermission(resource: string, action: 'read' | 'edit' | 'delete'): boolean {
  const permissions = useAppStore(s => s.permissions)
  const user = useAppStore(s => s.user)
  if (user?.role === 'admin') return true
  if (!permissions) return true  // optimistic allow while loading
  const r = permissions[resource]
  if (!r) return false
  return !!r[action]
}
