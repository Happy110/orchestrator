import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, MoreHorizontal, X, Users as UsersIcon, ChevronRight } from 'lucide-react'
import { usersApi, type UserRead } from '../api/users'
import { rolesApi, type Role, RESOURCES } from '../api/roles'
import { useAppStore } from '../store'

// ─── Avatar ───────────────────────────────────────────────────────────────────

function Avatar({ name, username }: { name: string | null; username: string }) {
  const text = name
    ? name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : username.slice(0, 2).toUpperCase()
  const palettes = [
    'bg-[#5EEAD4]/20 text-[#0F6E66] dark:bg-[#5EEAD4]/15 dark:text-[#5EEAD4]',
    'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
    'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
    'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  ]
  const color = palettes[username.charCodeAt(0) % palettes.length]
  return (
    <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold shrink-0 ${color}`}>
      {text}
    </div>
  )
}

// ─── Status chip ──────────────────────────────────────────────────────────────

function StatusChip({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
      active
        ? 'bg-[#4ADE80]/15 text-[#166F38] dark:text-[#4ADE80]'
        : 'bg-[#8793B0]/15 text-[#566178] dark:text-[#8793B0]'
    }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-[#166F38] dark:bg-[#4ADE80]' : 'bg-[#566178] dark:bg-[#8793B0]'}`} />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

// ─── Skeleton row ─────────────────────────────────────────────────────────────

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#EDF1F8] dark:bg-[#151D30]" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-28 bg-[#EDF1F8] dark:bg-[#151D30] rounded" />
            <div className="h-3 w-20 bg-[#EDF1F8] dark:bg-[#151D30] rounded" />
          </div>
        </div>
      </td>
      <td className="px-6 py-4"><div className="h-3.5 w-36 bg-[#EDF1F8] dark:bg-[#151D30] rounded" /></td>
      <td className="px-6 py-4"><div className="h-6 w-20 bg-[#EDF1F8] dark:bg-[#151D30] rounded-full" /></td>
      <td className="px-6 py-4"><div className="h-6 w-16 bg-[#EDF1F8] dark:bg-[#151D30] rounded-full" /></td>
      <td className="px-6 py-4" />
    </tr>
  )
}

// ─── More menu ────────────────────────────────────────────────────────────────

function MoreMenu({ user, currentUser, adminCount, onEdit, onToggleActive, onDelete, onClose }: {
  user: UserRead
  currentUser: { id: number } | null
  adminCount: number
  onEdit: () => void
  onToggleActive: () => void
  onDelete: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const isSelf = currentUser?.id === user.id
  const isLastAdmin = user.role === 'admin' && adminCount <= 1

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  const blockReason = isSelf
    ? 'You cannot modify your own account'
    : isLastAdmin
    ? 'At least one admin must remain'
    : ''

  const menuItem = (label: string, onClick: () => void, danger = false, blocked = false, reason = '') => (
    <button
      onClick={blocked ? undefined : () => { onClick(); onClose() }}
      disabled={blocked}
      title={reason}
      className={`w-full text-left px-3 py-2 text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed
        ${danger
          ? 'text-[#B81C34] dark:text-[#FF6B7A] hover:bg-[#FF6B7A]/10'
          : 'text-[#0F1729] dark:text-[#EAF0FF] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]'
        }`}
    >
      {label}
      {blocked && reason && (
        <span className="block text-[11px] text-[#47536B] dark:text-[#9AA8C7] mt-0.5 font-normal">{reason}</span>
      )}
    </button>
  )

  return (
    <div ref={ref} className="absolute right-0 top-8 z-50 bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[8px] shadow-xl w-56 py-1 overflow-hidden">
      {menuItem('Edit', onEdit)}
      {menuItem(
        user.is_active ? 'Disable' : 'Enable',
        onToggleActive,
        false,
        !!blockReason,
        blockReason
      )}
      <div className="border-t border-[#D5DCEA] dark:border-[#25304A] my-1" />
      {menuItem('Delete', onDelete, true, !!blockReason, blockReason)}
    </div>
  )
}

// ─── Drawer ───────────────────────────────────────────────────────────────────

function UserDrawer({ user, roles, currentUserId, onClose }: {
  user: UserRead
  roles: Role[]
  currentUserId: number | undefined
  onClose: () => void
}) {
  const [tab, setTab] = useState<'profile' | 'permissions'>('profile')
  const role = roles.find(r => r.name === user.role)
  const isAdmin = user.role === 'admin'

  return (
    <div className="fixed inset-0 z-40" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="absolute inset-y-0 right-0 w-[420px] bg-white dark:bg-[#0E1422] border-l border-[#D5DCEA] dark:border-[#25304A] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D5DCEA] dark:border-[#25304A]">
          <div className="flex items-center gap-3">
            <Avatar name={user.full_name} username={user.username} />
            <div>
              <div className="flex items-center gap-2">
                <p className="font-semibold text-[#0F1729] dark:text-[#EAF0FF]">{user.full_name || user.username}</p>
                {currentUserId === user.id && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-[#0F6E66]/10 text-[#0F6E66] dark:text-[#5EEAD4] rounded font-semibold">You</span>
                )}
              </div>
              <p className="text-sm text-[#47536B] dark:text-[#9AA8C7]">@{user.username}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] text-[#47536B] dark:text-[#9AA8C7] transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-6 border-b border-[#D5DCEA] dark:border-[#25304A]">
          {(['profile', 'permissions'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-3 py-3 text-sm font-medium capitalize transition-colors border-b-2 ${
                tab === t
                  ? 'text-[#0F6E66] dark:text-[#5EEAD4] border-[#0F6E66] dark:border-[#5EEAD4]'
                  : 'text-[#47536B] dark:text-[#9AA8C7] border-transparent hover:text-[#0F1729] dark:hover:text-[#EAF0FF]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'profile' && (
            <dl className="space-y-5">
              {[
                { label: 'Full name', value: user.full_name || '—' },
                { label: 'Username', value: `@${user.username}` },
                { label: 'Email', value: user.email || '—' },
                { label: 'Role', value: user.role },
              ].map(f => (
                <div key={f.label}>
                  <dt className="text-xs font-medium text-[#47536B] dark:text-[#9AA8C7] mb-1">{f.label}</dt>
                  <dd className="text-sm text-[#0F1729] dark:text-[#EAF0FF]">{f.value}</dd>
                </div>
              ))}
              <div>
                <dt className="text-xs font-medium text-[#47536B] dark:text-[#9AA8C7] mb-1">Status</dt>
                <dd><StatusChip active={user.is_active} /></dd>
              </div>
            </dl>
          )}

          {tab === 'permissions' && (
            <div className="space-y-4">
              <p className="text-xs text-[#47536B] dark:text-[#9AA8C7]">
                Effective permissions for role <strong className="text-[#0F1729] dark:text-[#EAF0FF]">{user.role}</strong>
              </p>
              {isAdmin ? (
                <div className="p-4 rounded-[8px] bg-[#EDF1F8] dark:bg-[#151D30] text-sm text-[#0F1729] dark:text-[#EAF0FF]">
                  Admin bypasses all permission checks — full access to everything.
                </div>
              ) : role ? (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[#47536B] dark:text-[#9AA8C7]">
                      <th className="text-left py-2 font-semibold">Resource</th>
                      <th className="text-center py-2 font-semibold">Read</th>
                      <th className="text-center py-2 font-semibold">Edit</th>
                      <th className="text-center py-2 font-semibold">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DCEA] dark:divide-[#25304A]">
                    {RESOURCES.map(r => {
                      const p = role.permissions?.[r.key] || {}
                      return (
                        <tr key={r.key}>
                          <td className="py-2 text-[#0F1729] dark:text-[#EAF0FF]">{r.label}</td>
                          {(['read', 'edit', 'delete'] as const).map(a => (
                            <td key={a} className={`py-2 text-center font-mono text-sm ${
                              p[a] ? 'text-[#166F38] dark:text-[#4ADE80]' : 'text-[#D5DCEA] dark:text-[#25304A]'
                            }`}>
                              {p[a] ? '✓' : '–'}
                            </td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-[#47536B] dark:text-[#9AA8C7]">Role permissions unavailable.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Users() {
  const navigate = useNavigate()
  const addNotification = useAppStore(s => s.addNotification)
  const currentUser = useAppStore(s => s.user)

  const [users, setUsers] = useState<UserRead[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterRole, setFilterRole] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [openMenu, setOpenMenu] = useState<number | null>(null)
  const [drawer, setDrawer] = useState<UserRead | null>(null)

  useEffect(() => {
    Promise.all([
      usersApi.list().then(r => setUsers(r.items)),
      rolesApi.list().then(r => setRoles(r.items)),
    ]).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const adminCount = users.filter(u => u.role === 'admin' && u.is_active).length

  const filtered = users.filter(u => {
    const q = search.toLowerCase()
    const matchSearch = !search
      || u.username.toLowerCase().includes(q)
      || (u.full_name || '').toLowerCase().includes(q)
      || (u.email || '').toLowerCase().includes(q)
    const matchRole = !filterRole || u.role === filterRole
    const matchStatus = !filterStatus || (filterStatus === 'active' ? u.is_active : !u.is_active)
    return matchSearch && matchRole && matchStatus
  })

  const handleToggleActive = async (u: UserRead) => {
    try {
      const updated = await usersApi.update(u.id, { is_active: !u.is_active })
      setUsers(prev => prev.map(x => x.id === u.id ? updated : x))
      addNotification(`User "${u.username}" ${updated.is_active ? 'enabled' : 'disabled'}`, 'success')
    } catch (err) {
      addNotification((err as Error).message, 'error')
    }
  }

  const handleDelete = async (u: UserRead) => {
    if (!confirm(`Permanently delete "${u.username}"? This cannot be undone.`)) return
    try {
      await usersApi.delete(u.id)
      setUsers(prev => prev.filter(x => x.id !== u.id))
      addNotification(`User "${u.username}" deleted`, 'success')
      if (drawer?.id === u.id) setDrawer(null)
    } catch (err) {
      addNotification((err as Error).message, 'error')
    }
  }

  const uniqueRoles = [...new Set(users.map(u => u.role))]

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-[28px] font-[600] text-[#0F1729] dark:text-[#EAF0FF] leading-none">Access</h1>
          <div className="flex gap-1 p-1 bg-[#EDF1F8] dark:bg-[#151D30] rounded-[8px]">
            <span className="px-3 py-1.5 text-sm font-semibold rounded-[6px] bg-white dark:bg-[#0E1422] text-[#0F1729] dark:text-[#EAF0FF] shadow-sm">
              Users
            </span>
            <button
              onClick={() => navigate('/roles')}
              className="px-3 py-1.5 text-sm font-medium rounded-[6px] text-[#47536B] dark:text-[#9AA8C7] hover:text-[#0F1729] dark:hover:text-[#EAF0FF] transition-colors"
            >
              Roles
            </button>
          </div>
        </div>
        <button
          onClick={() => navigate('/users/new')}
          className="flex items-center gap-2 px-4 py-2 bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] text-sm font-semibold rounded-[8px] hover:opacity-90 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          New user
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-5 flex-wrap">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search users…"
          className="px-3 py-2 text-sm border border-[#D5DCEA] dark:border-[#25304A] rounded-[8px] bg-white dark:bg-[#0E1422] text-[#0F1729] dark:text-[#EAF0FF] placeholder:text-[#47536B] dark:placeholder:text-[#9AA8C7] focus:outline-none focus:border-[#0F6E66] dark:focus:border-[#5EEAD4] w-64 transition-colors"
        />
        <select
          value={filterRole}
          onChange={e => setFilterRole(e.target.value)}
          className="px-3 py-2 text-sm border border-[#D5DCEA] dark:border-[#25304A] rounded-[8px] bg-white dark:bg-[#0E1422] text-[#0F1729] dark:text-[#EAF0FF] focus:outline-none focus:border-[#0F6E66] dark:focus:border-[#5EEAD4] transition-colors"
        >
          <option value="">All roles</option>
          {uniqueRoles.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value)}
          className="px-3 py-2 text-sm border border-[#D5DCEA] dark:border-[#25304A] rounded-[8px] bg-white dark:bg-[#0E1422] text-[#0F1729] dark:text-[#EAF0FF] focus:outline-none focus:border-[#0F6E66] dark:focus:border-[#5EEAD4] transition-colors"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[14px] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#EDF1F8] dark:bg-[#151D30] border-b border-[#D5DCEA] dark:border-[#25304A]">
              <th className="text-left px-6 py-3 text-xs font-semibold text-[#47536B] dark:text-[#9AA8C7]">User</th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-[#47536B] dark:text-[#9AA8C7]">Email</th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-[#47536B] dark:text-[#9AA8C7]">Role</th>
              <th className="text-left px-6 py-3 text-xs font-semibold text-[#47536B] dark:text-[#9AA8C7]">Status</th>
              <th className="px-6 py-3 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D5DCEA] dark:divide-[#25304A]">
            {loading ? (
              [1, 2, 3].map(i => <SkeletonRow key={i} />)
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-16 text-center">
                  <UsersIcon className="w-10 h-10 text-[#D5DCEA] dark:text-[#25304A] mx-auto mb-3" />
                  <p className="text-sm font-semibold text-[#0F1729] dark:text-[#EAF0FF] mb-1">
                    {search || filterRole || filterStatus ? 'No users match your filters' : 'No users yet'}
                  </p>
                  {!search && !filterRole && !filterStatus && (
                    <button
                      onClick={() => navigate('/users/new')}
                      className="mt-3 text-sm text-[#0F6E66] dark:text-[#5EEAD4] hover:underline"
                    >
                      Create the first user
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filtered.map(u => {
                const isSelf = currentUser?.id === u.id
                return (
                  <tr
                    key={u.id}
                    onClick={() => setDrawer(u)}
                    className="h-14 hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] cursor-pointer transition-colors group"
                  >
                    {/* User cell */}
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.full_name} username={u.username} />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-[#0F1729] dark:text-[#EAF0FF]">
                              {u.full_name || u.username}
                            </span>
                            {isSelf && (
                              <span className="text-[10px] px-1.5 py-0.5 bg-[#0F6E66]/10 text-[#0F6E66] dark:text-[#5EEAD4] rounded font-semibold">
                                You
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[#47536B] dark:text-[#9AA8C7]">@{u.username}</span>
                        </div>
                      </div>
                    </td>

                    {/* Email */}
                    <td className="px-6 py-3 text-[#47536B] dark:text-[#9AA8C7]">
                      {u.email || '—'}
                    </td>

                    {/* Role */}
                    <td className="px-6 py-3">
                      <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-[#EDF1F8] dark:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF]">
                        {u.role}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-6 py-3">
                      <StatusChip active={u.is_active} />
                    </td>

                    {/* More menu */}
                    <td className="px-6 py-3" onClick={e => e.stopPropagation()}>
                      <div className="relative flex justify-end">
                        <button
                          onClick={() => setOpenMenu(openMenu === u.id ? null : u.id)}
                          className="p-1.5 rounded-[8px] hover:bg-[#D5DCEA] dark:hover:bg-[#25304A] text-[#47536B] dark:text-[#9AA8C7] opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {openMenu === u.id && (
                          <MoreMenu
                            user={u}
                            currentUser={currentUser}
                            adminCount={adminCount}
                            onEdit={() => navigate(`/users/${u.id}/edit`)}
                            onToggleActive={() => handleToggleActive(u)}
                            onDelete={() => handleDelete(u)}
                            onClose={() => setOpenMenu(null)}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Drawer */}
      {drawer && (
        <UserDrawer
          user={drawer}
          roles={roles}
          currentUserId={currentUser?.id}
          onClose={() => setDrawer(null)}
        />
      )}
    </div>
  )
}
