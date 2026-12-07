import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Trash2, User } from 'lucide-react'
import { usersApi, type UserRead } from '../api/users'
import { useAppStore } from '../store'

export function Users() {
  const navigate = useNavigate()
  const addNotification = useAppStore(s => s.addNotification)
  const [users, setUsers] = useState<UserRead[]>([])
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState<number | null>(null)

  useEffect(() => {
    usersApi.list().then(r => setUsers(r.items)).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const handleDelete = async (u: UserRead) => {
    if (!confirm(`Delete user "${u.username}"?`)) return
    setDeleting(u.id)
    try {
      await usersApi.delete(u.id)
      setUsers(prev => prev.filter(x => x.id !== u.id))
      addNotification(`User "${u.username}" deleted`, 'success')
    } catch (err) {
      addNotification((err as Error).message, 'error')
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-base font-semibold text-[#1f2328]">Users</h2>
          <p className="text-sm text-[#59636e] mt-0.5">Manage platform users and roles</p>
        </div>
        <button
          onClick={() => navigate('/users/new')}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1f883d] hover:bg-[#1a7f37] text-white text-sm font-medium rounded-md transition-colors"
        >
          <Plus className="w-4 h-4" />
          New User
        </button>
      </div>

      {loading ? (
        <div className="text-sm text-[#59636e]">Loading…</div>
      ) : (
        <div className="bg-white border border-[#d1d9e0] rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-[#f6f8fa] border-b border-[#d1d9e0]">
              <tr>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e]">Username</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e]">Full Name</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e]">Email</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e]">Role</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e]">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d1d9e0]">
              {users.map(u => (
                <tr key={u.id} className="hover:bg-[#f6f8fa]">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-[#ddf4ff] flex items-center justify-center">
                        <User className="w-3.5 h-3.5 text-[#0969da]" />
                      </div>
                      <span className="font-medium text-[#1f2328]">{u.username}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-[#59636e]">{u.full_name || '—'}</td>
                  <td className="px-4 py-2.5 text-[#59636e]">{u.email || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-[#ddf4ff] text-[#0969da]">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${u.is_active ? 'bg-[#dafbe1] text-[#1f883d]' : 'bg-[#ffebe9] text-[#cf222e]'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => navigate(`/users/${u.id}/edit`)}
                        className="p-1.5 rounded hover:bg-[#eff2f5] text-[#59636e] hover:text-[#1f2328]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(u)}
                        disabled={deleting === u.id}
                        className="p-1.5 rounded hover:bg-[#ffebe9] text-[#59636e] hover:text-[#cf222e] disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#59636e]">No users yet</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
