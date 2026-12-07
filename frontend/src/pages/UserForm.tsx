import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { usersApi } from '../api/users'
import { rolesApi, type Role } from '../api/roles'
import { useAppStore } from '../store'

export function UserForm() {
  const navigate = useNavigate()
  const { id } = useParams()
  const isEdit = !!id
  const addNotification = useAppStore(s => s.addNotification)

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState('operator')
  const [password, setPassword] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    rolesApi.all().then(setRoles).catch(() => {})
    if (isEdit) {
      usersApi.get(Number(id)).then(u => {
        setUsername(u.username)
        setEmail(u.email || '')
        setFullName(u.full_name || '')
        setRole(u.role)
        setIsActive(u.is_active)
      }).catch(() => navigate('/users'))
    }
  }, [id, isEdit, navigate])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (isEdit) {
        const body: Record<string, unknown> = { email: email || undefined, full_name: fullName || undefined, role, is_active: isActive }
        if (password) body.password = password
        await usersApi.update(Number(id), body)
        addNotification('User updated', 'success')
      } else {
        await usersApi.create({ username, email: email || undefined, full_name: fullName || undefined, role, is_active: isActive, password })
        addNotification('User created', 'success')
      }
      navigate('/users')
    } catch (err) {
      setError((err as Error).message || 'Save failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="max-w-lg">
      <h2 className="text-base font-semibold text-[#1f2328] mb-5">{isEdit ? 'Edit User' : 'New User'}</h2>

      {error && (
        <div className="mb-4 px-3 py-2 bg-[#ffebe9] border border-[#cf222e]/30 rounded-md text-sm text-[#cf222e]">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-[#d1d9e0] rounded-lg p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-[#1f2328] mb-1">Username</label>
          <input
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            required={!isEdit}
            disabled={isEdit}
            className="w-full px-3 py-2 border border-[#d1d9e0] rounded-md text-sm focus:outline-none focus:border-[#0969da] disabled:bg-[#f6f8fa] disabled:text-[#59636e]"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#1f2328] mb-1">Full Name</label>
          <input
            type="text"
            value={fullName}
            onChange={e => setFullName(e.target.value)}
            className="w-full px-3 py-2 border border-[#d1d9e0] rounded-md text-sm focus:outline-none focus:border-[#0969da]"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#1f2328] mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="w-full px-3 py-2 border border-[#d1d9e0] rounded-md text-sm focus:outline-none focus:border-[#0969da]"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#1f2328] mb-1">Role</label>
          <select
            value={role}
            onChange={e => setRole(e.target.value)}
            className="w-full px-3 py-2 border border-[#d1d9e0] rounded-md text-sm focus:outline-none focus:border-[#0969da]"
          >
            <option value="admin">admin</option>
            <option value="operator">operator</option>
            <option value="viewer">viewer</option>
            {roles.map(r => (
              <option key={r.id} value={r.name}>{r.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-[#1f2328] mb-1">
            {isEdit ? 'New Password (leave blank to keep)' : 'Password'}
          </label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required={!isEdit}
            className="w-full px-3 py-2 border border-[#d1d9e0] rounded-md text-sm focus:outline-none focus:border-[#0969da]"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="is_active"
            checked={isActive}
            onChange={e => setIsActive(e.target.checked)}
            className="rounded border-[#d1d9e0]"
          />
          <label htmlFor="is_active" className="text-sm text-[#1f2328]">Active</label>
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-[#1f883d] hover:bg-[#1a7f37] text-white text-sm font-medium rounded-md transition-colors disabled:opacity-50"
          >
            {loading ? 'Saving…' : isEdit ? 'Update User' : 'Create User'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/users')}
            className="px-4 py-2 border border-[#d1d9e0] text-sm font-medium rounded-md hover:bg-[#f6f8fa] transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
