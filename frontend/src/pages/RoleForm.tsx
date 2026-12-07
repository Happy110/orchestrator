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
      <div className="absolute inset-0" onClick={onCancel} />
      <div className="relative bg-white rounded-xl shadow-xl border border-[#d1d9e0] w-full max-w-sm mx-4 p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className={`w-9 h-9 rounded-lg ${iconBg} flex items-center justify-center shrink-0`}>
            <span className={iconColor}>{icon}</span>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#1f2328]">{title}</p>
            <div className="text-xs text-[#57606a] mt-0.5">{body}</div>
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={onCancel}
            className="px-3 py-1.5 text-sm font-medium text-[#24292f] bg-white border border-[#d1d9e0] rounded-md hover:bg-[#f6f8fa] transition-colors">
            Cancel
          </button>
          <button onClick={onConfirm} className={`px-3 py-1.5 text-sm font-medium text-white rounded-md transition-colors ${confirmCls}`}>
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
  full: 'bg-[#dafbe1] text-[#1a7f37]',
  edit: 'bg-[#ddf4ff] text-[#0969da]',
  read: 'bg-[#f6f8fa] text-[#57606a] border border-[#d1d9e0]',
  none: 'bg-[#f6f8fa] text-[#b0b8c1] border border-[#eaeef2]',
}

// ─── Toggle switch ────────────────────────────────────────────────────────────

function Toggle({ on, onChange }: { on: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      className={`relative w-9 h-5 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0969da]/30 ${
        on ? 'bg-[#0969da]' : 'bg-[#d1d9e0] hover:bg-[#c0c8d0]'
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
        state === 'all'  ? 'bg-[#0969da] border-[#0969da]'
        : state === 'some' ? 'bg-[#ddf4ff] border-[#0969da]'
        : 'bg-white border-[#d1d9e0] hover:border-[#0969da]'
      }`}
    >
      {state === 'all'  && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
      {state === 'some' && <Minus className="w-3 h-3 text-[#0969da]" strokeWidth={3} />}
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
          <div className="w-6 h-6 rounded-lg bg-[#eaeef2]" />
          <div className="h-3.5 w-12 bg-[#eaeef2] rounded" />
          <div className="h-3.5 w-3 bg-[#eaeef2] rounded" />
          <div className="h-3.5 w-20 bg-[#eaeef2] rounded" />
        </div>
        <div className="flex gap-6 items-start">
          <div className="w-60 shrink-0 space-y-3">
            <div className="h-52 bg-[#eaeef2] rounded-xl" />
            <div className="h-32 bg-[#eaeef2] rounded-xl" />
          </div>
          <div className="flex-1 h-[420px] bg-[#eaeef2] rounded-xl" />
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
          iconBg="bg-[#ddf4ff]" iconColor="text-[#0969da]"
          title="Save changes?"
          body={<>Update <span className="font-medium text-[#1f2328]">"{name}"</span> with the new permissions?</>}
          confirmLabel="Save changes"
          confirmCls="bg-[#0969da] hover:bg-[#0550ae]"
          onConfirm={doSave}
          onCancel={() => setShowSaveConfirm(false)}
        />
      )}

      {/* Delete confirm */}
      {showDeleteConfirm && (
        <ConfirmModal
          icon={<AlertTriangle className="w-4 h-4" />}
          iconBg="bg-[#ffebe9]" iconColor="text-[#cf222e]"
          title="Delete role?"
          body={<><span className="font-medium text-[#1f2328]">"{name}"</span> will be permanently removed. Users assigned this role will lose its permissions.</>}
          confirmLabel="Delete role"
          confirmCls="bg-[#cf222e] hover:bg-[#a40e26]"
          onConfirm={doDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 mb-7">
        <button type="button" onClick={() => navigate('/roles')}
          className="p-1 rounded-md hover:bg-[#f0f3f6] text-[#8c959f] hover:text-[#1f2328] transition-colors">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => navigate('/roles')}
          className="text-sm text-[#57606a] hover:text-[#0969da] transition-colors">
          Roles
        </button>
        <span className="text-[#d1d9e0]">/</span>
        <span className="text-sm font-semibold text-[#1f2328]">
          {isEdit ? (name || 'Edit Role') : 'New Role'}
        </span>
      </div>

      <form onSubmit={validateAndConfirm}>
        <div className="flex gap-6 items-start">

          {/* ── Left: Details + Presets ─────────────────────────────── */}
          <div className="w-60 shrink-0 space-y-4">

            {/* Details */}
            <div className="bg-white border border-[#d1d9e0] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f6f8fa] border-b border-[#eaeef2]">
                <span className="text-[10px] font-bold text-[#8c959f] uppercase tracking-widest">Details</span>
              </div>
              <div className="p-4 space-y-3.5">

                <div>
                  <label className="block text-xs font-semibold text-[#1f2328] mb-1.5">
                    Name <span className="text-[#cf222e]">*</span>
                  </label>
                  <input
                    type="text" value={name} onChange={e => setName(e.target.value)}
                    required autoFocus={!isEdit} placeholder="e.g. Developer"
                    className="w-full px-3 py-2 text-sm border border-[#d1d9e0] rounded-lg placeholder:text-[#c0c8d0]
                      focus:outline-none focus:border-[#0969da] focus:ring-2 focus:ring-[#0969da]/15 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1f2328] mb-1.5">Description</label>
                  <textarea
                    value={desc} onChange={e => setDesc(e.target.value)}
                    rows={3} placeholder="What can this role do?"
                    className="w-full px-3 py-2 text-sm border border-[#d1d9e0] rounded-lg placeholder:text-[#c0c8d0] resize-none
                      focus:outline-none focus:border-[#0969da] focus:ring-2 focus:ring-[#0969da]/15 transition-colors"
                  />
                </div>

                {canManageSystemRoles && (
                  <div className="flex items-center justify-between pt-0.5">
                    <div>
                      <p className="text-xs font-semibold text-[#1f2328]">System role</p>
                      <p className="text-[10px] text-[#8c959f] leading-snug mt-0.5">Cannot be deleted once set</p>
                    </div>
                    <Toggle on={isSystem} onChange={() => setIsSystem(v => !v)} />
                  </div>
                )}
              </div>
            </div>

            {/* Apply to all */}
            <div className="bg-white border border-[#d1d9e0] rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f6f8fa] border-b border-[#eaeef2]">
                <span className="text-[10px] font-bold text-[#8c959f] uppercase tracking-widest">Apply to all</span>
              </div>
              <div className="p-3 space-y-1.5">
                {([
                  { label: 'Full access', preset: 'full' as const, cls: 'bg-[#dafbe1] text-[#1a7f37] hover:bg-[#c3f0d0] border border-[#2da44e]/20' },
                  { label: 'Edit only',   preset: 'edit' as const, cls: 'bg-[#ddf4ff] text-[#0969da] hover:bg-[#c5e8ff] border border-[#0969da]/20' },
                  { label: 'Read only',   preset: 'read' as const, cls: 'bg-[#f6f8fa] text-[#57606a] hover:bg-[#eaeef2] border border-[#d1d9e0]' },
                  { label: 'No access',   preset: 'none' as const, cls: 'bg-[#fff4f4] text-[#cf222e] hover:bg-[#ffd7d5] border border-[#cf222e]/20' },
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
            <div className="bg-white border border-[#d1d9e0] rounded-xl overflow-hidden">

              {/* Column headers */}
              <div className="grid grid-cols-[1fr_80px_80px_80px_72px] items-center px-5 py-3 bg-[#f6f8fa] border-b border-[#eaeef2]">
                <span className="text-[10px] font-bold text-[#8c959f] uppercase tracking-widest">Resource</span>
                {ACTIONS.map(a => (
                  <div key={a} className="flex flex-col items-center gap-1.5">
                    <span className="text-[10px] font-bold text-[#8c959f] uppercase tracking-widest capitalize">{a}</span>
                    <ColBox state={colState(a)} onChange={() => toggleCol(a)} />
                  </div>
                ))}
                <span className="text-[10px] font-bold text-[#8c959f] uppercase tracking-widest text-center">Level</span>
              </div>

              {/* Rows */}
              <div className="divide-y divide-[#f6f8fa]">
                {RESOURCES.map(res => {
                  const p  = matrix[res.key]
                  const lv = rowLevel(p)
                  return (
                    <div key={res.key}
                      className="grid grid-cols-[1fr_80px_80px_80px_72px] items-center px-5 py-3.5 hover:bg-[#fafbfd] transition-colors">
                      <span className="text-sm font-medium text-[#1f2328]">{res.label}</span>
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
              <div className="px-5 py-2.5 bg-[#f6f8fa] border-t border-[#eaeef2]">
                <p className="text-[10px] text-[#b0b8c1]">
                  Enabling <strong className="text-[#57606a]">Edit</strong> or <strong className="text-[#57606a]">Delete</strong> automatically enables Read.
                  Column headers bulk-toggle all rows.
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Error */}
        {error && (
          <div className="mt-5 px-4 py-2.5 bg-[#fff4f4] border border-[#cf222e]/20 rounded-lg text-sm text-[#cf222e]">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between mt-6 pt-5 border-t border-[#eaeef2]">
          {/* Delete — only in edit mode for non-system roles */}
          <div>
            {isEdit && !isSystem && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={deleting}
                className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-[#cf222e] border border-[#cf222e]/30
                  rounded-lg hover:bg-[#ffebe9] transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Deleting…' : 'Delete Role'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => navigate('/roles')}
              className="px-4 py-2 text-sm font-medium text-[#57606a] border border-[#d1d9e0] rounded-lg hover:bg-[#f6f8fa] transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={saving || !name.trim()}
              className="flex items-center gap-2 px-5 py-2 bg-[#1f883d] hover:bg-[#1a7f37] disabled:opacity-50 disabled:cursor-not-allowed
                text-white text-sm font-medium rounded-lg transition-colors shadow-sm">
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
