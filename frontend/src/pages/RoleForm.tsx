import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Minus, Trash2, AlertTriangle, Save } from 'lucide-react'
import { rolesApi, RESOURCES } from '../api/roles'
import { useAppStore } from '../store'
import { useHasPermission } from '../hooks/usePermissions'

// ─── Confirm Modals ───────────────────────────────────────────────────────────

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
      <div className="relative bg-white dark:bg-gray-900 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 w-full max-w-sm mx-4 p-5">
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

type Perm   = { read: boolean; edit: boolean; delete: boolean }
type Matrix = Record<string, Perm>

const ACTIONS: (keyof Perm)[] = ['read', 'edit', 'delete']

function empty(): Matrix {
  return Object.fromEntries(RESOURCES.map(r => [r.key, { read: false, edit: false, delete: false }]))
}

function rowLevel(p: Perm): 'full' | 'edit' | 'read' | 'none' {
  if (p.read && p.edit && p.delete) return 'full'
  if (p.read && p.edit)             return 'edit'
  if (p.read)                       return 'read'
  return 'none'
}

const LEVEL_BADGE: Record<string, string> = {
  full: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
  edit: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400',
  read: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700',
  none: 'bg-gray-50 dark:bg-gray-800/50 text-gray-400 dark:text-gray-500 border border-gray-100 dark:border-gray-700/50',
}

// ─── Toggle switch ────────────────────────────────────────────────────────────

function Toggle({ on, onChange }: { on: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={`relative w-9 h-5 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 ${
        on ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600'
      }`}
    >
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-150 ${
        on ? 'translate-x-4' : 'translate-x-0'
      }`} />
    </button>
  )
}

// ─── Column select-all checkbox ───────────────────────────────────────────────

function ColBox({ state, onChange }: { state: 'all' | 'some' | 'none'; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors focus:outline-none ${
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

// ─── Form ─────────────────────────────────────────────────────────────────────

export function RoleForm() {
  const navigate             = useNavigate()
  const { id }               = useParams()
  const isEdit               = !!id
  const addNotification      = useAppStore(s => s.addNotification)
  const canManageSystemRoles = useHasPermission('system_roles', 'edit')

  const [name, setName]         = useState('')
  const [desc, setDesc]         = useState('')
  const [isSystem, setIsSystem] = useState(false)
  const [matrix, setMatrix]     = useState<Matrix>(empty())
  const [saving, setSaving]     = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [fetching, setFetching] = useState(isEdit)
  const [error, setError]       = useState('')
  const [showSaveConfirm, setShowSaveConfirm]     = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  useEffect(() => {
    if (!isEdit) return
    rolesApi.get(Number(id))
      .then(role => {
        setName(role.name)
        setDesc(role.description || '')
        setIsSystem(role.is_system)
        const m = empty()
        for (const [res, p] of Object.entries(role.permissions || {})) {
          if (m[res]) m[res] = { read: !!p.read, edit: !!p.edit, delete: !!p.delete }
        }
        setMatrix(m)
      })
      .catch(() => navigate('/roles'))
      .finally(() => setFetching(false))
  }, [id, isEdit, navigate])

  // ── Helpers ───────────────────────────────────────────────────────────────

  const toggle = (res: string, action: keyof Perm) => {
    setMatrix(prev => {
      const p = { ...prev[res], [action]: !prev[res][action] }
      if ((action === 'edit' || action === 'delete') && p[action]) p.read = true
      if (action === 'read' && !p.read) { p.edit = false; p.delete = false }
      return { ...prev, [res]: p }
    })
  }

  const toggleCol = (action: keyof Perm) => {
    const allOn = RESOURCES.every(r => matrix[r.key][action])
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

  const setAll = (preset: 'full' | 'edit' | 'read' | 'none') => {
    const map = {
      full: { read: true,  edit: true,  delete: true  },
      edit: { read: true,  edit: true,  delete: false },
      read: { read: true,  edit: false, delete: false },
      none: { read: false, edit: false, delete: false },
    }
    setMatrix(Object.fromEntries(RESOURCES.map(r => [r.key, { ...map[preset] }])))
  }

  // ── Submit / Delete ───────────────────────────────────────────────────────

  const validateAndConfirm = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!RESOURCES.some(r => matrix[r.key].read)) {
      setError('At least one resource must have Read enabled.')
      return
    }
    if (isEdit) {
      setShowSaveConfirm(true)
    } else {
      doSave()
    }
  }

  const doSave = async () => {
    setShowSaveConfirm(false)
    setSaving(true)
    try {
      if (isEdit) {
        await rolesApi.update(Number(id), { name, description: desc || undefined, is_system: isSystem, permissions: matrix })
        addNotification('Role updated', 'success')
      } else {
        await rolesApi.create({ name, description: desc || undefined, is_system: isSystem, permissions: matrix })
        addNotification('Role created', 'success')
      }
      navigate('/roles')
    } catch (err) {
      setError((err as Error).message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const doDelete = async () => {
    setShowDeleteConfirm(false)
    setDeleting(true)
    try {
      await rolesApi.delete(Number(id))
      addNotification(`Role "${name}" deleted`, 'success')
      navigate('/roles')
    } catch (err) {
      setError((err as Error).message || 'Delete failed')
    } finally {
      setDeleting(false)
    }
  }

  // ── Skeleton ──────────────────────────────────────────────────────────────

  if (fetching) {
    return (
      <div className="max-w-4xl animate-pulse">
        <div className="flex items-center gap-2 mb-7">
          <div className="w-6 h-6 rounded-lg bg-gray-100 dark:bg-gray-800" />
          <div className="h-3.5 w-12 bg-gray-100 dark:bg-gray-800 rounded" />
          <div className="h-3.5 w-3 bg-gray-100 dark:bg-gray-800 rounded" />
          <div className="h-3.5 w-20 bg-gray-100 dark:bg-gray-800 rounded" />
        </div>
        <div className="flex gap-6 items-start">
          <div className="w-60 shrink-0 space-y-3">
            <div className="h-52 bg-gray-100 dark:bg-gray-800 rounded-xl" />
            <div className="h-32 bg-gray-100 dark:bg-gray-800 rounded-xl" />
          </div>
          <div className="flex-1 h-[420px] bg-gray-100 dark:bg-gray-800 rounded-xl" />
        </div>
      </div>
    )
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-4xl">

      {/* Save confirm */}
      {showSaveConfirm && (
        <ConfirmModal
          icon={<Save className="w-4 h-4" />}
          iconBg="bg-indigo-50 dark:bg-indigo-900/30" iconColor="text-indigo-600 dark:text-indigo-400"
          title="Save changes?"
          body={<>Update <span className="font-medium text-gray-900 dark:text-gray-100">"{name}"</span> with the new permissions?</>}
          confirmLabel="Save changes"
          confirmCls="bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600"
          onConfirm={doSave}
          onCancel={() => setShowSaveConfirm(false)}
        />
      )}

      {/* Delete confirm */}
      {showDeleteConfirm && (
        <ConfirmModal
          icon={<AlertTriangle className="w-4 h-4" />}
          iconBg="bg-red-50 dark:bg-red-900/20" iconColor="text-red-600 dark:text-red-400"
          title="Delete role?"
          body={<><span className="font-medium text-gray-900 dark:text-gray-100">"{name}"</span> will be permanently removed. Users assigned this role will lose its permissions.</>}
          confirmLabel="Delete role"
          confirmCls="bg-red-600 hover:bg-red-700"
          onConfirm={doDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 mb-7">
        <button type="button" onClick={() => navigate('/roles')}
          className="p-1 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => navigate('/roles')}
          className="text-sm text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
          Roles
        </button>
        <span className="text-gray-300 dark:text-gray-600">/</span>
        <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {isEdit ? (name || 'Edit Role') : 'New Role'}
        </span>
      </div>

      <form onSubmit={validateAndConfirm}>
        <div className="flex gap-6 items-start">

          {/* ── Left: Details + Presets ─────────────────────────────── */}
          <div className="w-60 shrink-0 space-y-4">

            {/* Details */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700">
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Details</span>
              </div>
              <div className="p-4 space-y-3.5">

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text" value={name} onChange={e => setName(e.target.value)}
                    required autoFocus={!isEdit} placeholder="e.g. Developer"
                    className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500
                      focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">Description</label>
                  <textarea
                    value={desc} onChange={e => setDesc(e.target.value)}
                    rows={3} placeholder="What can this role do?"
                    className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 resize-none
                      focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors"
                  />
                </div>

                {canManageSystemRoles && (
                  <div className="flex items-center justify-between pt-0.5">
                    <div>
                      <p className="text-xs font-semibold text-gray-700 dark:text-gray-300">System role</p>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 leading-snug mt-0.5">Cannot be deleted once set</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSystem(v => !v)}
                      className={`relative w-9 h-5 rounded-full transition-colors focus:outline-none ${isSystem ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-gray-200 dark:bg-gray-700'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-150 ${isSystem ? 'translate-x-4' : 'translate-x-0'}`} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Apply to all */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700">
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Apply to all</span>
              </div>
              <div className="p-3 space-y-1.5">
                {([
                  { label: 'Full access', preset: 'full' as const, cls: 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/30 border border-green-200 dark:border-green-800' },
                  { label: 'Edit only',   preset: 'edit' as const, cls: 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800' },
                  { label: 'Read only',   preset: 'read' as const, cls: 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700' },
                  { label: 'No access',   preset: 'none' as const, cls: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/30 border border-red-200 dark:border-red-800' },
                ]).map(item => (
                  <button key={item.preset} type="button" onClick={() => setAll(item.preset)}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${item.cls}`}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

          </div>

          {/* ── Right: Permissions table ─────────────────────────────── */}
          <div className="flex-1 min-w-0">
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">

              {/* Column headers */}
              <div className="grid grid-cols-[1fr_80px_80px_80px_72px] items-center px-5 py-3 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-700">
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Resource</span>
                {ACTIONS.map(a => (
                  <div key={a} className="flex flex-col items-center gap-1.5">
                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest capitalize">{a}</span>
                    <ColBox state={colState(a)} onChange={() => toggleCol(a)} />
                  </div>
                ))}
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest text-center">Level</span>
              </div>

              {/* Rows */}
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {RESOURCES.map(res => {
                  const p  = matrix[res.key]
                  const lv = rowLevel(p)
                  return (
                    <div key={res.key}
                      className="grid grid-cols-[1fr_80px_80px_80px_72px] items-center px-5 py-3.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{res.label}</span>
                      {ACTIONS.map(a => (
                        <div key={a} className="flex justify-center">
                          <Toggle on={!!p?.[a]} onChange={() => toggle(res.key, a)} />
                        </div>
                      ))}
                      <div className="flex justify-center">
                        <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${LEVEL_BADGE[lv]}`}>
                          {lv}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Footer */}
              <div className="px-5 py-2.5 bg-gray-50 dark:bg-gray-800/50 border-t border-gray-200 dark:border-gray-700">
                <p className="text-[10px] text-gray-400 dark:text-gray-500">
                  Enabling <strong className="text-gray-600 dark:text-gray-300">Edit</strong> or <strong className="text-gray-600 dark:text-gray-300">Delete</strong> automatically enables Read.
                  Column headers bulk-toggle all rows.
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Error */}
        {error && (
          <div className="mt-5 px-4 py-2.5 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between mt-6 pt-5 border-t border-gray-200 dark:border-gray-700">
          {/* Delete — only in edit mode for non-system roles */}
          <div>
            {isEdit && !isSystem && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={deleting}
                className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800
                  rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Deleting…' : 'Delete Role'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => navigate('/roles')}
              className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving || !name.trim()}
              className="inline-flex items-center gap-2 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed
                text-white text-sm font-medium rounded-lg transition-colors">
              {saving && (
                <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
              )}
              {saving ? 'Saving…' : isEdit ? 'Update Role' : 'Create Role'}
            </button>
          </div>
        </div>

      </form>
    </div>
  )
}
