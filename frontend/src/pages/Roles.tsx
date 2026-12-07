import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus, Shield, Lock, Check, Minus, Trash2, AlertTriangle, Save, Copy, Users,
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
      <div className="absolute inset-0" onClick={onCancel} />
      <div className="relative bg-white dark:bg-[#0E1422] rounded-[14px] shadow-2xl border border-[#D5DCEA] dark:border-[#25304A] w-full max-w-sm mx-4 p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className={`w-9 h-9 rounded-[8px] ${iconBg} flex items-center justify-center shrink-0`}>
            <span className={iconColor}>{icon}</span>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#0F1729] dark:text-[#EAF0FF]">{title}</p>
            <div className="text-xs text-[#47536B] dark:text-[#9AA8C7] mt-0.5">{body}</div>
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={onCancel}
            className="px-3 py-1.5 text-sm font-medium text-[#0F1729] dark:text-[#EAF0FF] bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors">
            Cancel
          </button>
          <button onClick={onConfirm} className={`px-3 py-1.5 text-sm font-medium text-white rounded-[8px] transition-colors ${confirmCls}`}>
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
      className={`relative w-9 h-5 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6E66]/30 disabled:opacity-40 disabled:cursor-not-allowed ${
        on ? 'bg-[#0F6E66] dark:bg-[#5EEAD4]' : 'bg-[#D5DCEA] dark:bg-[#25304A] hover:bg-[#c0c8d0]'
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
        state === 'all'  ? 'bg-[#0F6E66] dark:bg-[#5EEAD4] border-[#0F6E66] dark:border-[#5EEAD4]'
        : state === 'some' ? 'bg-[#EDF1F8] dark:bg-[#151D30] border-[#0F6E66] dark:border-[#5EEAD4]'
        : 'bg-white dark:bg-[#0E1422] border-[#D5DCEA] dark:border-[#25304A] hover:border-[#0F6E66]'
      }`}
    >
      {state === 'all'  && <Check className="w-3 h-3 text-white dark:text-[#070A12]" strokeWidth={3} />}
      {state === 'some' && <Minus className="w-3 h-3 text-[#0F6E66] dark:text-[#5EEAD4]" strokeWidth={3} />}
    </button>
  )
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonList() {
  return (
    <div className="p-2 space-y-1 animate-pulse">
      {[1, 2, 3].map(i => (
        <div key={i} className="flex items-center gap-2 px-3 py-3 rounded-[8px]">
          <div className="w-7 h-7 rounded-[8px] bg-[#EDF1F8] dark:bg-[#151D30] shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3.5 w-24 bg-[#EDF1F8] dark:bg-[#151D30] rounded" />
            <div className="h-3 w-16 bg-[#EDF1F8] dark:bg-[#151D30] rounded" />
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
  const navigate = useNavigate()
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

  // Reset when role changes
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
      navigate(`/roles`)
      onSaved(created)
    } catch (err) {
      addNotification((err as Error).message || 'Duplicate failed', 'error')
    }
  }

  // Preview text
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
          iconBg="bg-[#0F6E66]/10" iconColor="text-[#0F6E66] dark:text-[#5EEAD4]"
          title="Save changes?"
          body={<>Update <strong className="text-[#0F1729] dark:text-[#EAF0FF]">"{name}"</strong> with the new permissions?</>}
          confirmLabel="Save changes"
          confirmCls="bg-[#0F6E66] hover:opacity-90"
          onConfirm={handleSave}
          onCancel={() => setShowSaveConfirm(false)}
        />
      )}
      {showDeleteConfirm && (
        <ConfirmModal
          icon={<AlertTriangle className="w-4 h-4" />}
          iconBg="bg-[#FF6B7A]/10" iconColor="text-[#B81C34] dark:text-[#FF6B7A]"
          title="Delete role?"
          body={<><strong className="text-[#0F1729] dark:text-[#EAF0FF]">"{name}"</strong> will be permanently removed.</>}
          confirmLabel="Delete role"
          confirmCls="bg-[#B81C34] dark:bg-[#FF6B7A] hover:opacity-90"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}

      {/* Panel header */}
      <div className="px-6 py-4 border-b border-[#D5DCEA] dark:border-[#25304A] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${isSystem ? 'bg-[#FCD34D]/20' : 'bg-[#0F6E66]/10 dark:bg-[#5EEAD4]/10'}`}>
            {isSystem ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Shield className="w-3.5 h-3.5 text-[#0F6E66] dark:text-[#5EEAD4]" />}
          </div>
          <div>
            {isSystem ? (
              <p className="font-semibold text-[#0F1729] dark:text-[#EAF0FF]">{role.name}</p>
            ) : (
              <input
                value={name}
                onChange={e => { setName(e.target.value); setDirty(true) }}
                className="font-semibold text-[#0F1729] dark:text-[#EAF0FF] bg-transparent border-b border-transparent focus:border-[#0F6E66] dark:focus:border-[#5EEAD4] focus:outline-none"
              />
            )}
            <p className="text-xs text-[#47536B] dark:text-[#9AA8C7] mt-0.5">
              {userCount} {userCount === 1 ? 'user' : 'users'} · {isSystem ? 'System' : 'Custom'}
              {dirty && !isSystem && <span className="ml-2 text-amber-500 font-medium">Unsaved changes</span>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowPreview(!showPreview)}
            className="px-3 py-1.5 text-xs font-medium text-[#47536B] dark:text-[#9AA8C7] border border-[#D5DCEA] dark:border-[#25304A] rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors"
          >
            Preview as
          </button>
          {isSystem && (
            <button
              onClick={handleDuplicate}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F6E66] dark:text-[#5EEAD4] border border-[#0F6E66]/30 dark:border-[#5EEAD4]/30 rounded-[8px] hover:bg-[#0F6E66]/10 dark:hover:bg-[#5EEAD4]/10 transition-colors"
            >
              <Copy className="w-3 h-3" />
              Duplicate to customise
            </button>
          )}
        </div>
      </div>

      {/* System role banner */}
      {isSystem && (
        <div className="mx-6 mt-4 px-4 py-3 rounded-[8px] bg-amber-50 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-700 dark:text-amber-400 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          System role — read only. Duplicate to customise.
        </div>
      )}

      {/* Preview panel */}
      {showPreview && (
        <div className="mx-6 mt-4 px-4 py-3 rounded-[8px] bg-[#EDF1F8] dark:bg-[#151D30] text-xs space-y-1">
          <p className="font-semibold text-[#0F1729] dark:text-[#EAF0FF] mb-2">A user with this role can:</p>
          {previewLines.map(l => (
            <p key={l} className={l.includes('no access') ? 'text-[#47536B] dark:text-[#9AA8C7]' : 'text-[#0F1729] dark:text-[#EAF0FF]'}>{l}</p>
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
            className="w-full px-3 py-2 text-sm border border-[#D5DCEA] dark:border-[#25304A] rounded-[8px] bg-white dark:bg-[#0E1422] text-[#0F1729] dark:text-[#EAF0FF] placeholder:text-[#47536B] dark:placeholder:text-[#9AA8C7] focus:outline-none focus:border-[#0F6E66] dark:focus:border-[#5EEAD4]"
          />
        </div>
      )}

      {/* Permission matrix */}
      <div className="flex-1 overflow-y-auto px-6 mt-4">
        <div className="bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[14px] overflow-hidden">
          {/* Col headers */}
          <div className="grid grid-cols-[1fr_72px_72px_72px] items-center px-5 py-3 bg-[#EDF1F8] dark:bg-[#151D30] border-b border-[#D5DCEA] dark:border-[#25304A]">
            <span className="text-[10px] font-bold text-[#47536B] dark:text-[#9AA8C7] uppercase tracking-widest">Resource</span>
            {ACTIONS.map(a => (
              <div key={a} className="flex flex-col items-center gap-1.5">
                <span className="text-[10px] font-bold text-[#47536B] dark:text-[#9AA8C7] uppercase tracking-widest capitalize">{a}</span>
                <ColBox state={colState(a)} onChange={() => toggleCol(a)} disabled={isSystem} />
              </div>
            ))}
          </div>
          {/* Rows */}
          <div className="divide-y divide-[#EDF1F8] dark:divide-[#25304A]">
            {RESOURCES.map(res => {
              const p = matrix[res.key]
              return (
                <div key={res.key}
                  className="grid grid-cols-[1fr_72px_72px_72px] items-center px-5 py-3.5 hover:bg-[#EDF1F8]/50 dark:hover:bg-[#151D30]/50 transition-colors">
                  <span className="text-sm font-medium text-[#0F1729] dark:text-[#EAF0FF]">{res.label}</span>
                  {ACTIONS.map(a => (
                    <div key={a} className="flex justify-center">
                      <Toggle on={!!p?.[a]} onChange={() => toggle(res.key, a)} disabled={isSystem} />
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
          <div className="px-5 py-2.5 bg-[#EDF1F8] dark:bg-[#151D30] border-t border-[#D5DCEA] dark:border-[#25304A]">
            <p className="text-[10px] text-[#47536B] dark:text-[#9AA8C7]">
              Enabling Edit or Delete automatically enables Read. Column headers bulk-toggle all rows.
            </p>
          </div>
        </div>
      </div>

      {/* Footer actions */}
      {error && (
        <div className="mx-6 mt-3 px-4 py-2.5 rounded-[8px] bg-[#FF6B7A]/10 border border-[#FF6B7A]/30 text-sm text-[#B81C34] dark:text-[#FF6B7A]">
          {error}
        </div>
      )}

      {!isSystem && (
        <div className="flex items-center justify-between px-6 py-4 border-t border-[#D5DCEA] dark:border-[#25304A] mt-4">
          <div>
            {userCount === 0 ? (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={deleting}
                className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-[#B81C34] dark:text-[#FF6B7A] border border-[#B81C34]/30 dark:border-[#FF6B7A]/30 rounded-[8px] hover:bg-[#FF6B7A]/10 transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Deleting…' : 'Delete role'}
              </button>
            ) : (
              <span className="text-xs text-[#47536B] dark:text-[#9AA8C7]">
                Cannot delete — {userCount} {userCount === 1 ? 'user' : 'users'} assigned
              </span>
            )}
          </div>
          <button
            onClick={() => setShowSaveConfirm(true)}
            disabled={saving || !dirty || !name.trim()}
            className="flex items-center gap-2 px-5 py-2 bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] text-sm font-semibold rounded-[8px] hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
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
      <Shield className="w-12 h-12 text-[#D5DCEA] dark:text-[#25304A] mb-4" />
      <p className="text-sm font-semibold text-[#0F1729] dark:text-[#EAF0FF] mb-1">Select a role</p>
      <p className="text-xs text-[#47536B] dark:text-[#9AA8C7]">Click a role on the left to view or edit its permissions.</p>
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
          <h1 className="text-[28px] font-[600] text-[#0F1729] dark:text-[#EAF0FF] leading-none">Access</h1>
          <div className="flex gap-1 p-1 bg-[#EDF1F8] dark:bg-[#151D30] rounded-[8px]">
            <button
              onClick={() => navigate('/users')}
              className="px-3 py-1.5 text-sm font-medium rounded-[6px] text-[#47536B] dark:text-[#9AA8C7] hover:text-[#0F1729] dark:hover:text-[#EAF0FF] transition-colors"
            >
              Users
            </button>
            <span className="px-3 py-1.5 text-sm font-semibold rounded-[6px] bg-white dark:bg-[#0E1422] text-[#0F1729] dark:text-[#EAF0FF] shadow-sm">
              Roles
            </span>
          </div>
        </div>
        <button
          onClick={() => navigate('/roles/new')}
          className="flex items-center gap-2 px-4 py-2 bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] text-sm font-semibold rounded-[8px] hover:opacity-90 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          New role
        </button>
      </div>

      {/* 2-panel layout */}
      <div className="flex gap-0 bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[14px] overflow-hidden" style={{ minHeight: '600px' }}>
        {/* Left: role list */}
        <div className="w-60 shrink-0 border-r border-[#D5DCEA] dark:border-[#25304A] flex flex-col">
          <div className="px-4 py-3 border-b border-[#D5DCEA] dark:border-[#25304A]">
            <p className="text-xs font-semibold text-[#47536B] dark:text-[#9AA8C7] uppercase tracking-widest">Roles</p>
          </div>
          {loading ? (
            <SkeletonList />
          ) : roles.length === 0 ? (
            <div className="flex flex-col items-center justify-center flex-1 p-4 text-center">
              <Shield className="w-8 h-8 text-[#D5DCEA] dark:text-[#25304A] mb-2" />
              <p className="text-xs text-[#47536B] dark:text-[#9AA8C7]">No roles yet</p>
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
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[8px] text-left transition-colors ${
                      isActive
                        ? 'bg-[#0F6E66]/10 dark:bg-[#5EEAD4]/10 text-[#0F6E66] dark:text-[#5EEAD4]'
                        : 'hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF]'
                    }`}
                  >
                    <div className={`w-6 h-6 rounded-[6px] flex items-center justify-center shrink-0 ${role.is_system ? 'bg-amber-100 dark:bg-amber-900/30' : 'bg-[#EDF1F8] dark:bg-[#151D30]'}`}>
                      {role.is_system
                        ? <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        : <Shield className="w-3 h-3 text-[#47536B] dark:text-[#9AA8C7]" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{role.name}</p>
                    </div>
                    {count > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#EDF1F8] dark:bg-[#151D30] text-[#47536B] dark:text-[#9AA8C7] shrink-0">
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
