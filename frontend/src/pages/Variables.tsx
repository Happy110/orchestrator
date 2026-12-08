import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { variablesApi } from '../api/variables'
import { useHasPermission } from '../hooks/usePermissions'
import { TableSkeleton } from '../components/ui/Skeleton'
import type { Variable } from '../types'
import {
  Plus, Search, Variable as VariableIcon, Eye, EyeOff,
  Copy, Edit2, Trash2, MoreHorizontal, X, CheckCircle2,
  Lock, AlertCircle,
} from 'lucide-react'

// ─── helpers ─────────────────────────────────────────────────────────────────

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const s = Math.floor(diff / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function typeColor(t: string) {
  const map: Record<string, string> = {
    string:  'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300',
    integer: 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300',
    boolean: 'bg-green-50 dark:bg-green-950 text-green-700 dark:text-green-300',
    json:    'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300',
    secret:  'bg-red-50 text-red-600 dark:text-red-400',
  }
  return map[t] ?? 'bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
}

function copyToClipboard(text: string, onDone?: () => void) {
  navigator.clipboard.writeText(text).then(() => onDone?.())
}

// ─── Drawer ───────────────────────────────────────────────────────────────────

function VarDrawer({ v, onClose, onEdit, canEdit, canDelete, onDelete }: {
  v: Variable
  onClose: () => void
  onEdit: () => void
  canEdit: boolean
  canDelete: boolean
  onDelete: () => void
}) {
  const [revealed, setRevealed] = useState(false)
  const [copied, setCopied] = useState<'value' | 'ref' | null>(null)
  const [editing, setEditing] = useState(false)
  const [editValue, setEditValue] = useState(v.value ?? '')
  const [saving, setSaving] = useState(false)

  const handleCopy = (type: 'value' | 'ref') => {
    const text = type === 'ref' ? `{{${v.name}}}` : (v.value ?? '')
    copyToClipboard(text, () => {
      setCopied(type)
      setTimeout(() => setCopied(null), 1500)
    })
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await variablesApi.update(v.id, { value: editValue })
      setEditing(false)
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-y-0 right-0 w-[420px] bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-700 flex flex-col z-50 shadow-2xl">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-200 dark:border-gray-700">
        <div className="w-9 h-9 rounded-[8px] bg-gray-50 dark:bg-gray-800 flex items-center justify-center flex-shrink-0">
          {v.is_encrypted ? <Lock className="w-4 h-4 text-red-600 dark:text-red-400" /> : <VariableIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-mono font-semibold text-[14px] text-gray-900 dark:text-gray-100 truncate">{v.name}</p>
          <p className="text-[12px] text-gray-500 dark:text-gray-400">{v.var_type} · {v.scope}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-[8px] hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {/* Reference syntax */}
        <div>
          <p className="text-[12px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Reference syntax</p>
          <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-800 rounded-[8px] px-3 py-2">
            <code className="font-mono text-[13px] text-indigo-600 dark:text-indigo-400 flex-1">{'{{' + v.name + '}}'}</code>
            <button onClick={() => handleCopy('ref')} className="text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400" title="Copy reference">
              {copied === 'ref' ? <CheckCircle2 className="w-3.5 h-3.5 text-green-700 dark:text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Value */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[12px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">Value</p>
            <div className="flex items-center gap-2">
              {v.is_encrypted && (
                <button onClick={() => setRevealed(r => !r)} className="text-[12px] text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 flex items-center gap-1">
                  {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {revealed ? 'Hide' : 'Reveal'}
                </button>
              )}
              {canEdit && !editing && (
                <button onClick={() => setEditing(true)} className="text-[12px] text-indigo-600 dark:text-indigo-400 flex items-center gap-1 hover:underline">
                  <Edit2 className="w-3 h-3" /> Edit
                </button>
              )}
            </div>
          </div>
          {editing ? (
            <div className="space-y-2">
              {v.var_type === 'boolean' ? (
                <select
                  value={editValue}
                  onChange={e => setEditValue(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-[14px] text-gray-900 dark:text-gray-100"
                >
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
              ) : v.var_type === 'json' ? (
                <textarea
                  value={editValue}
                  onChange={e => setEditValue(e.target.value)}
                  rows={8}
                  className="w-full px-3 py-2 rounded-[8px] border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-[13px] font-mono text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  spellCheck={false}
                />
              ) : (
                <input
                  type={v.is_encrypted ? 'password' : 'text'}
                  value={editValue}
                  onChange={e => setEditValue(e.target.value)}
                  className="w-full h-9 px-3 rounded-[8px] border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-[14px] text-gray-900 dark:text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              )}
              <div className="flex gap-2">
                <button onClick={handleSave} disabled={saving} className="h-7 px-3 rounded-[8px] bg-indigo-600 dark:bg-indigo-500 text-white dark:text-gray-900 text-[12px] font-medium disabled:opacity-40">
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button onClick={() => { setEditing(false); setEditValue(v.value ?? '') }} className="h-7 px-3 rounded-[8px] border border-gray-200 dark:border-gray-700 text-[12px] text-gray-500 dark:text-gray-400">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2 bg-gray-50 dark:bg-gray-800 rounded-[8px] px-3 py-2">
              <span className="font-mono text-[13px] text-gray-900 dark:text-gray-100 flex-1 break-all">
                {v.is_encrypted && !revealed ? '•••••••••••' : (v.value ?? '—')}
              </span>
              {!v.is_encrypted && (
                <button onClick={() => handleCopy('value')} className="text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 flex-shrink-0" title="Copy value">
                  {copied === 'value' ? <CheckCircle2 className="w-3.5 h-3.5 text-green-700 dark:text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Description */}
        {v.description && (
          <div>
            <p className="text-[12px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1">Description</p>
            <p className="text-[13px] text-gray-500 dark:text-gray-400">{v.description}</p>
          </div>
        )}

        {/* Used in */}
        <div>
          <p className="text-[12px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-2">Used in</p>
          <p className="text-[13px] text-gray-500 dark:text-gray-400">
            Reference lookup requires a <code className="font-mono bg-gray-50 dark:bg-gray-800 px-1 rounded">GET /variables/{'{id}'}/usages</code> endpoint (not yet available).
          </p>
        </div>

        {/* Meta */}
        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <p className="text-[12px] text-gray-500 dark:text-gray-400">Created {relativeTime(v.created_at)}</p>
        </div>
      </div>

      {/* Footer actions */}
      {canDelete && (
        <div className="px-5 py-4 border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={onDelete}
            className="flex items-center gap-2 text-[13px] text-red-600 dark:text-red-400 hover:underline"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete variable
          </button>
        </div>
      )}
    </div>
  )
}

// ─── More menu ────────────────────────────────────────────────────────────────

function VarMenu({ v, onEdit, onDelete, canEdit, canDelete, onCopyRef }: {
  v: Variable
  onEdit: () => void
  onDelete: () => void
  canEdit: boolean
  canDelete: boolean
  onCopyRef: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])
  return (
    <div ref={ref} className="relative">
      <button
        onClick={e => { e.stopPropagation(); setOpen(o => !o) }}
        className="p-1.5 rounded-[8px] hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-48 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-[8px] shadow-lg z-30 py-1 text-[13px]">
          <button onClick={() => { onEdit(); setOpen(false) }} disabled={!canEdit} className="w-full text-left px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-900 dark:text-gray-100 disabled:opacity-40 flex items-center gap-2">
            <Edit2 className="w-3.5 h-3.5" /> Edit
          </button>
          <button onClick={() => { onCopyRef(); setOpen(false) }} className="w-full text-left px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Copy className="w-3.5 h-3.5" /> Copy reference
          </button>
          <div className="my-1 border-t border-gray-200 dark:border-gray-700" />
          <button onClick={() => { onDelete(); setOpen(false) }} disabled={!canDelete} className="w-full text-left px-3 py-2 hover:bg-red-50 dark:hover:bg-red-950 text-red-600 dark:text-red-400 disabled:opacity-40 flex items-center gap-2">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export function Variables() {
  const navigate = useNavigate()
  const canEdit = useHasPermission('variables', 'edit')
  const canDelete = useHasPermission('variables', 'delete')
  const [variables, setVariables] = useState<Variable[]>([])
  const [loading, setLoading] = useState(true)
  const [revealed, setRevealed] = useState<Record<number, boolean>>({})
  const [search, setSearch] = useState('')
  const [scopeFilter, setScopeFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [drawerVar, setDrawerVar] = useState<Variable | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2500)
  }

  const fetchVars = useCallback(async () => {
    setLoading(true)
    try {
      const res = await variablesApi.list({})
      setVariables(res.items)
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchVars() }, [fetchVars])

  const handleDelete = useCallback(async (id: number) => {
    if (!confirm('Delete this variable? This cannot be undone.')) return
    await variablesApi.delete(id)
    showToast('Variable deleted')
    if (drawerVar?.id === id) setDrawerVar(null)
    fetchVars()
  }, [drawerVar, fetchVars])

  const handleEdit = useCallback((id: number) => { navigate(`/variables/${id}/edit`) }, [navigate])

  const handleCopyRef = useCallback((name: string) => {
    copyToClipboard(`{{${name}}}`, () => showToast(`Copied {{${name}}}`))
  }, [])

  const filtered = variables.filter(v => {
    if (scopeFilter && v.scope !== scopeFilter) return false
    if (typeFilter && v.var_type !== typeFilter) return false
    if (search) {
      const q = search.toLowerCase()
      return v.name.toLowerCase().includes(q) || (v.description ?? '').toLowerCase().includes(q)
    }
    return true
  })

  const varTypes = Array.from(new Set(variables.map(v => v.var_type)))

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-[28px] font-semibold text-gray-900 dark:text-gray-100 leading-none">Variables</h1>
        <button
          onClick={() => navigate('/variables/new')}
          disabled={!canEdit}
          className="flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-indigo-600 dark:bg-indigo-500 text-white dark:text-gray-900 text-[14px] font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          title={!canEdit ? 'You do not have permission to create variables' : undefined}
        >
          <Plus className="w-4 h-4" /> New variable
        </button>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500 dark:text-gray-400" />
          <input
            className="pl-9 pr-4 h-9 rounded-[8px] border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-[14px] text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 w-60"
            placeholder="Search variables…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          value={scopeFilter}
          onChange={e => setScopeFilter(e.target.value)}
          className="h-9 px-3 rounded-[8px] border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-[14px] text-gray-900 dark:text-gray-100 focus:outline-none"
        >
          <option value="">Scope ▾</option>
          <option value="global">Global</option>
          <option value="project">Project</option>
        </select>
        <select
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
          className="h-9 px-3 rounded-[8px] border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-[14px] text-gray-900 dark:text-gray-100 focus:outline-none"
        >
          <option value="">Type ▾</option>
          {varTypes.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-[14px] overflow-hidden">
        {loading ? (
          <TableSkeleton rows={5} cols={7} />
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <VariableIcon className="w-10 h-10 text-gray-200 dark:text-gray-700 mx-auto mb-3" />
            <p className="text-[14px] font-semibold text-gray-900 dark:text-gray-100 mb-1">
              {search ? `No variables match "${search}"` : 'Vault is empty'}
            </p>
            <p className="text-[12px] text-gray-500 dark:text-gray-400 mb-4">
              {!search && 'Store reusable values and secrets for your jobs.'}
            </p>
            {!search && canEdit && (
              <button
                onClick={() => navigate('/variables/new')}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] bg-indigo-600 dark:bg-indigo-500 text-white dark:text-gray-900 text-[13px] font-medium"
              >
                <Plus className="w-3.5 h-3.5" /> New variable
              </button>
            )}
          </div>
        ) : (
          <table className="w-full text-[14px]">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                {['Name', 'Type', 'Scope', 'Value', 'Used in', 'Changed', ''].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-[12px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {filtered.map(v => {
                const isShown = !!revealed[v.id]
                return (
                  <tr
                    key={v.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer transition-colors"
                    style={{ height: 56 }}
                    onClick={() => setDrawerVar(v)}
                  >
                    {/* Name */}
                    <td className="px-4">
                      <div className="flex items-center gap-2">
                        {v.is_encrypted && <Lock className="w-3.5 h-3.5 text-red-600 dark:text-red-400 flex-shrink-0" />}
                        <span className="font-mono font-semibold text-[13px] text-gray-900 dark:text-gray-100">{v.name}</span>
                      </div>
                    </td>
                    {/* Type */}
                    <td className="px-4">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-medium ${typeColor(v.var_type)}`}>
                        {v.var_type}
                      </span>
                    </td>
                    {/* Scope */}
                    <td className="px-4">
                      <span className="text-[12px] text-gray-500 dark:text-gray-400">{v.scope}</span>
                    </td>
                    {/* Value */}
                    <td className="px-4 max-w-[180px]" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[12px] text-gray-900 dark:text-gray-100 truncate max-w-[120px]">
                          {v.is_encrypted && !isShown ? '•••••••••' : (v.value ? v.value.slice(0, 40) + (v.value.length > 40 ? '…' : '') : '—')}
                        </span>
                        {v.is_encrypted && (
                          <button
                            onClick={() => setRevealed(r => ({ ...r, [v.id]: !r[v.id] }))}
                            className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 flex-shrink-0 p-1"
                            title={isShown ? 'Hide' : 'Reveal'}
                          >
                            {isShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        {!v.is_encrypted && v.value && (
                          <button
                            onClick={() => copyToClipboard(v.value, () => showToast('Copied'))}
                            className="text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 flex-shrink-0"
                            title="Copy value"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                    {/* Used in */}
                    <td className="px-4 text-[12px] text-gray-500 dark:text-gray-400">—</td>
                    {/* Changed */}
                    <td className="px-4 text-[12px] text-gray-500 dark:text-gray-400">
                      {relativeTime(v.created_at)}
                    </td>
                    {/* Actions */}
                    <td className="px-4" onClick={e => e.stopPropagation()}>
                      <VarMenu
                        v={v}
                        onEdit={() => handleEdit(v.id)}
                        onDelete={() => handleDelete(v.id)}
                        onCopyRef={() => handleCopyRef(v.name)}
                        canEdit={canEdit}
                        canDelete={canDelete}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Drawer */}
      {drawerVar && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setDrawerVar(null)} />
          <VarDrawer
            v={drawerVar}
            onClose={() => setDrawerVar(null)}
            onEdit={() => handleEdit(drawerVar.id)}
            canEdit={canEdit}
            canDelete={canDelete}
            onDelete={() => handleDelete(drawerVar.id)}
          />
        </>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 flex items-center gap-3 px-4 py-3 bg-gray-900 dark:bg-white border border-gray-700 dark:border-gray-200 rounded-xl shadow-xl z-50 text-[13px] text-gray-100 dark:text-gray-900">
          <CheckCircle2 className="w-4 h-4 text-green-400 dark:text-green-700" />
          {toast}
          <button onClick={() => setToast(null)} className="ml-2 text-gray-400"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
    </div>
  )
}
