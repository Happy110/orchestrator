import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus, Shield, Lock, Check, Minus, Trash2, AlertTriangle, Save, Copy,
} from 'lucide-react'
import { rolesApi, type Role, type RoleUpdate, RESOURCES } from '../api/roles'
import { usersApi } from '../api/users'
import { useAppStore } from '../store'
import { useHasPermission } from '../hooks/usePermissions'

// ─── Types ────────────────────────────────────────────────────────────────────

type Perm   = { read: boolean; edit: boolean; delete: boolean }
type Matrix = Record<string, Perm>
const ACTIONS: (keyof Perm)[] = ['read', 'edit', 'delete']

function emptyMatrix(): Matrix {
  return Object.fromEntries(RESOURCES.map(r => [r.key, { read: false, edit: false, delete: false }]))
}

function matrixFromRole(role: Role): Matrix {
  const m = emptyMatrix()
  for (const [res, p] of Object.entries(role.permissions || {})) {
    if (m[res]) m[res] = { read: !!p.read, edit: !!p.edit, delete: !!p.delete }
  }
  return m
}

// ─── Confirm modal ────────────────────────────────────────────────────────────

function ConfirmModal({ icon, iconBg, iconColor, title, body, confirmLabel, confirmCls, onConfirm, onCancel }: {
  icon: React.ReactNode
  iconBg: string
  iconColor: string
  title: string
  body: React.ReactNode
  confirmLabel: string
  confirmCls: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/20 dark:bg-black/40" onClick={onCancel} />
      <div className="relative bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-sm mx-4 p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className={`w-9 h-9 rounded-lg ${iconBg} flex items-center justify-center shrink-0`}>
            <span className={iconColor}>{icon}</span>
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</p>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{body}</div>
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={onCancel}
            className="px-3 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
            Cancel
          </button>
          <button onClick={onConfirm} className={`px-3 py-1.5 text-sm font-medium text-white rounded-lg transition-colors ${confirmCls}`}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Toggle ───────────────────────────────────────────────────────────────────

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onChange}
      disabled={disabled}
      className={`relative w-9 h-5 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 disabled:opacity-40 disabled:cursor-not-allowed ${
        on ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600'
      }`}
    >
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-150 ${on ? 'translate-x-4' : 'translate-x-0'}`} />
    </button>
  )
}

// ─── ColBox ───────────────────────────────────────────────────────────────────

function ColBox({ state, onChange, disabled }: { state: 'all' | 'some' | 'none'; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onChange}
      disabled={disabled}
      className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed ${
        state === 'all'  ? 'bg-indigo-600 border-indigo-600 dark:bg-indigo-500 dark:border-indigo-500'
        : state === 'some' ? 'bg-indigo-50 dark:bg-indigo-900/30 border-indigo-500'
        : 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-600 hover:border-indigo-500'
      }`}
    >
      {state === 'all'  && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
      {state === 'some' && <Minus className="w-3 h-3 text-indigo-600 dark:text-indigo-400" strokeWidth={3} />}
    </button>
  )
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonList() {
  return (
    <div className="p-2 space-y-1 animate-pulse">
      {[1, 2, 3].map(i => (
        <div key={i} className="flex items-center gap-2 px-3 py-3 rounded-lg">
          <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-800 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3.5 w-24 bg-gray-100 dark:bg-gray-800 rounded" />
            <div className="h-3 w-16 bg-gray-100 dark:bg-gray-800 rounded" />
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Right panel: view/edit ───────────────────────────────────────────────────

function RoleDetail({ role, userCountMap, canManageSystemRoles, onSaved, onDeleted }: {
  role: Role
  userCountMap: Record<string, number>
  canManageSystemRoles: boolean
  onSaved: (updated: Role) => void
  onDeleted: (id: number) => void
}) {
  const addNotification = useAppStore(s => s.addNotification)
  const isSystem = role.is_system && !canManageSystemRoles

  const [name, setName]       = useState(role.name)
  const [desc, setDesc]       = useState(role.description || '')
  const [matrix, setMatrix]   = useState<Matrix>(() => matrixFromRole(role))
  const [dirty, setDirty]     = useState(false)
  const [saving, setSaving]   = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError]     = useState('')
  const [showSaveConfirm, setShowSaveConfirm]     = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    setName(role.name)
    setDesc(role.description || '')
    setMatrix(matrixFromRole(role))
    setDirty(false)
    setError('')
  }, [role.id])

  const userCount = userCountMap[role.name] ?? 0

  const toggle = (res: string, action: keyof Perm) => {
    if (isSystem) return
    setDirty(true)
    setMatrix(prev => {
      const p = { ...prev[res], [action]: !prev[res][action] }
      if ((action === 'edit' || action === 'delete') && p[action]) p.read = true
      if (action === 'read' && !p.read) { p.edit = false; p.delete = false }
      return { ...prev, [res]: p }
    })
  }

  const toggleCol = (action: keyof Perm) => {
    if (isSystem) return
    const allOn = RESOURCES.every(r => matrix[r.key][action])
    setDirty(true)
    setMatrix(prev => Object.fromEntries(
      Object.entries(prev).map(([k, v]) => {
        const u = { ...v, [action]: !allOn }
        if (action === 'read' && allOn) { u.edit = false; u.delete = false }
        if ((action === 'edit' || action === 'delete') && !allOn) u.read = true
        return [k, u]
      })
    ))
  }

  const colState = (action: keyof Perm): 'all' | 'some' | 'none' => {
    const on = RESOURCES.filter(r => matrix[r.key][action]).length
    return on === RESOURCES.length ? 'all' : on > 0 ? 'some' : 'none'
  }

  const handleSave = async () => {
    setShowSaveConfirm(false)
    setSaving(true)
    setError('')
    try {
      const payload: RoleUpdate = { name, description: desc || undefined, permissions: matrix }
      const updated = await rolesApi.update(role.id, payload)
      addNotification(`Role "${name}" updated`, 'success')
      setDirty(false)
      onSaved(updated)
    } catch (err) {
      setError((err as Error).message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setShowDeleteConfirm(false)
    setDeleting(true)
    try {
      await rolesApi.delete(role.id)
      addNotification(`Role "${role.name}" deleted`, 'success')
      onDeleted(role.id)
    } catch (err) {
      setError((err as Error).message || 'Delete failed')
    } finally {
      setDeleting(false)
    }
  }

  const handleDuplicate = async () => {
    try {
      const created = await rolesApi.create({
        name: `${role.name} (copy)`,
        description: role.description || undefined,
        is_system: false,
        permissions: matrix,
      })
      addNotification(`Duplicated as "${created.name}"`, 'success')
      onSaved(created)
    } catch (err) {
      addNotification((err as Error).message || 'Duplicate failed', 'error')
    }
  }

  const previewLines = RESOURCES.map(r => {
    const p = matrix[r.key]
    const actions = []
    if (p.read) actions.push('read')
    if (p.edit) actions.push('edit')
    if (p.delete) actions.push('delete')
    if (!actions.length) return `${r.label}: no access`
    return `${r.label}: ${actions.join(', ')}`
  })

  return (
    <div className="flex flex-col h-full">
      {showSaveConfirm && (
        <ConfirmModal
          icon={<Save className="w-4 h-4" />}
          iconBg="bg-indigo-50 dark:bg-indigo-900/30" iconColor="text-indigo-600 dark:text-indigo-400"
          title="Save changes?"
          body={<>Update <strong className="text-gray-900 dark:text-gray-100">"{name}"</strong> with the new permissions?</>}
          confirmLabel="Save changes"
          confirmCls="bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
          onConfirm={handleSave}
          onCancel={() => setShowSaveConfirm(false)}
        />
      )}
      {showDeleteConfirm && (
        <ConfirmModal
          icon={<AlertTriangle className="w-4 h-4" />}
          iconBg="bg-red-50 dark:bg-red-900/20" iconColor="text-red-600 dark:text-red-400"
          title="Delete role?"
          body={<><strong className="text-gray-900 dark:text-gray-100">"{name}"</strong> will be permanently removed.</>}
          confirmLabel="Delete role"
          confirmCls="bg-red-600 hover:bg-red-700"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}

      {/* Panel header */}
      <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isSystem ? 'bg-amber-100 dark:bg-amber-900/30' : 'bg-indigo-50 dark:bg-indigo-900/20'}`}>
            {isSystem
              ? <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              : <Shield className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            }
          </div>
          <div>
            {isSystem ? (
              <p className="font-semibold text-gray-900 dark:text-gray-100">{role.name}</p>
            ) : (
              <input
                value={name}
                onChange={e => { setName(e.target.value); setDirty(true) }}
                className="font-semibold text-gray-900 dark:text-gray-100 bg-transparent border-b border-transparent focus:border-indigo-500 focus:outline-none"
              />
            )}
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {userCount} {userCount === 1 ? 'user' : 'users'} · {isSystem ? 'System' : 'Custom'}
              {dirty && !isSystem && <span className="ml-2 text-amber-500 font-medium">Unsaved changes</span>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowPreview(!showPreview)}
            className="px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            Preview as
          </button>
          {isSystem && (
            <button
              onClick={handleDuplicate}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors"
            >
              <Copy className="w-3 h-3" />
              Duplicate to customise
            </button>
          )}
        </div>
      </div>

      {/* System role banner */}
      {isSystem && (
        <div className="mx-6 mt-4 px-4 py-3 rounded-lg bg-amber-50 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-700 dark:text-amber-400 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          System role — read only. Duplicate to customise.
        </div>
      )}

      {/* Preview panel */}
      {showPreview && (
        <div className="mx-6 mt-4 px-4 py-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs space-y-1">
          <p className="font-semibold text-gray-900 dark:text-gray-100 mb-2">A user with this role can:</p>
          {previewLines.map(l => (
            <p key={l} className={l.includes('no access') ? 'text-gray-400 dark:text-gray-500' : 'text-gray-700 dark:text-gray-300'}>{l}</p>
          ))}
        </div>
      )}

      {/* Description (editable for custom) */}
      {!isSystem && (
        <div className="px-6 mt-4">
          <input
            value={desc}
            onChange={e => { setDesc(e.target.value); setDirty(true) }}
            placeholder="Description (optional)"
            className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
          />
        </div>
      )}

      {/* Permission matrix */}
      <div className="flex-1 overflow-y-auto px-6 mt-4">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
          {/* Col headers */}
          <div className="grid grid-cols-[1fr_72px_72px_72px] items-center px-5 py-3 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700">
            <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Resource</span>
            {ACTIONS.map(a => (
              <div key={a} className="flex flex-col items-center gap-1.5">
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest capitalize">{a}</span>
                <ColBox state={colState(a)} onChange={() => toggleCol(a)} disabled={isSystem} />
              </div>
            ))}
          </div>
          {/* Rows */}
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {RESOURCES.map(res => {
              const p = matrix[res.key]
              return (
                <div key={res.key}
                  className="grid grid-cols-[1fr_72px_72px_72px] items-center px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{res.label}</span>
                  {ACTIONS.map(a => (
                    <div key={a} className="flex justify-center">
                      <Toggle on={!!p?.[a]} onChange={() => toggle(res.key, a)} disabled={isSystem} />
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
          <div className="px-5 py-2.5 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-200 dark:border-gray-700">
            <p className="text-[10px] text-gray-400 dark:text-gray-500">
              Enabling Edit or Delete automatically enables Read. Column headers bulk-toggle all rows.
            </p>
          </div>
        </div>
      </div>

      {/* Footer actions */}
      {error && (
        <div className="mx-6 mt-3 px-4 py-2.5 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {!isSystem && (
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 dark:border-gray-700 mt-4">
          <div>
            {userCount === 0 ? (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={deleting}
                className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Deleting…' : 'Delete role'}
              </button>
            ) : (
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Cannot delete — {userCount} {userCount === 1 ? 'user' : 'users'} assigned
              </span>
            )}
          </div>
          <button
            onClick={() => setShowSaveConfirm(true)}
            disabled={saving || !dirty || !name.trim()}
            className="flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {saving && (
              <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            )}
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Empty right panel ────────────────────────────────────────────────────────

function EmptyRight() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center p-8">
      <Shield className="w-12 h-12 text-gray-200 dark:text-gray-700 mb-4" />
      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1">Select a role</p>
      <p className="text-xs text-gray-500 dark:text-gray-400">Click a role on the left to view or edit its permissions.</p>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function Roles() {
  const navigate = useNavigate()
  const canManageSystemRoles = useHasPermission('system_roles', 'edit')

  const [roles, setRoles]       = useState<Role[]>([])
  const [loading, setLoading]   = useState(true)
  const [selected, setSelected] = useState<Role | null>(null)
  const [userCountMap, setUserCountMap] = useState<Record<string, number>>({})

  useEffect(() => {
    Promise.all([
      rolesApi.list().then(r => r.items),
      usersApi.list().then(r => r.items),
    ]).then(([roleList, userList]) => {
      setRoles(roleList)
      const counts: Record<string, number> = {}
      for (const u of userList) {
        counts[u.role] = (counts[u.role] ?? 0) + 1
      }
      setUserCountMap(counts)
      if (roleList.length > 0) setSelected(roleList[0])
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const handleSaved = (updated: Role) => {
    setRoles(prev => {
      const idx = prev.findIndex(r => r.id === updated.id)
      if (idx === -1) return [...prev, updated]
      const next = [...prev]
      next[idx] = updated
      return next
    })
    setSelected(updated)
  }

  const handleDeleted = (id: number) => {
    setRoles(prev => prev.filter(r => r.id !== id))
    setSelected(null)
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">Access</h1>
          <div className="flex gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg">
            <button
              onClick={() => navigate('/users')}
              className="px-3 py-1.5 text-sm font-medium rounded-md text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
            >
              Users
            </button>
            <span className="px-3 py-1.5 text-sm font-semibold rounded-md bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm">
              Roles
            </span>
          </div>
        </div>
        <button
          onClick={() => navigate('/roles/new')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white transition-colors"
        >
          <Plus className="w-4 h-4" />
          New role
        </button>
      </div>

      {/* 2-panel layout */}
      <div className="flex gap-0 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden" style={{ minHeight: '600px' }}>
        {/* Left: role list */}
        <div className="w-60 shrink-0 border-r border-gray-200 dark:border-gray-700 flex flex-col">
          <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Roles</p>
          </div>
          {loading ? (
            <SkeletonList />
          ) : roles.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 p-4 text-center">
              <Shield className="w-8 h-8 text-gray-200 dark:text-gray-700 mb-2" />
              <p className="text-xs text-gray-500 dark:text-gray-400">No roles yet</p>
            </div>
          ) : (
            <div className="p-2 space-y-0.5 flex-1 overflow-y-auto">
              {roles.map(role => {
                const isActive = selected?.id === role.id
                const count = userCountMap[role.name] ?? 0
                return (
                  <button
                    key={role.id}
                    onClick={() => setSelected(role)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300'
                        : 'hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-900 dark:text-gray-100'
                    }`}
                  >
                    <div className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${role.is_system ? 'bg-amber-100 dark:bg-amber-900/30' : isActive ? 'bg-indigo-100 dark:bg-indigo-900/40' : 'bg-gray-100 dark:bg-gray-800'}`}>
                      {role.is_system
                        ? <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        : <Shield className={`w-3 h-3 ${isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-400 dark:text-gray-500'}`} />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{role.name}</p>
                    </div>
                    {count > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 shrink-0">
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: detail panel */}
        <div className="flex-1 min-w-0">
          {selected ? (
            <RoleDetail
              key={selected.id}
              role={selected}
              userCountMap={userCountMap}
              canManageSystemRoles={canManageSystemRoles}
              onSaved={handleSaved}
              onDeleted={handleDeleted}
            />
          ) : (
            <EmptyRight />
          )}
        </div>
      </div>
    </div>
  )
}
