import React, { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { variablesApi } from '../api/variables'
import { useHasPermission } from '../hooks/usePermissions'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { TableSkeleton } from '../components/ui/Skeleton'
import type { Variable } from '../types'
import { Plus, Trash2, Edit, Eye, EyeOff, Search, Variable as VariableIcon } from 'lucide-react'

const typeColorMap: Record<string, 'indigo' | 'blue' | 'green' | 'yellow' | 'red'> = {
  string: 'indigo', integer: 'blue', boolean: 'green', json: 'yellow', secret: 'red',
}

interface VariableRowProps {
  v: Variable
  shown: boolean
  onToggleShow: (id: number) => void
  onEdit: (id: number) => void
  onDelete: (id: number) => void
  canEdit: boolean
  canDelete: boolean
}

const VariableRow = React.memo(function VariableRow({ v, shown, onToggleShow, onEdit, onDelete, canEdit, canDelete }: VariableRowProps) {
  return (
    <tr className="border-b border-[#d1d9e0] last:border-0 hover:bg-[#f6f8fa] transition-colors">
      <td className="px-4 py-3 font-mono font-semibold text-[#0969da] text-xs">{v.name}</td>
      <td className="px-4 py-3"><Badge color={typeColorMap[v.var_type] ?? 'gray'}>{v.var_type}</Badge></td>
      <td className="px-4 py-3"><Badge color="gray">{v.scope}</Badge></td>
      <td className="px-4 py-3 font-mono text-xs text-[#1f2328] max-w-[180px]">
        <div className="flex items-center gap-1">
          <span className="truncate">
            {v.is_encrypted && !shown ? '••••••••' : (v.value ?? '—')}
          </span>
          {v.is_encrypted && (
            <button
              onClick={() => onToggleShow(v.id)}
              className="text-[#59636e] hover:text-[#1f2328] flex-shrink-0"
              title={shown ? 'Hide value' : 'Show value'}
            >
              {shown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-[#59636e] text-xs">{v.description || '—'}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onEdit(v.id)}
            disabled={!canEdit}
            className="p-1.5 rounded-md hover:bg-[#eff2f5] text-[#59636e] hover:text-[#1f2328] disabled:opacity-30 disabled:cursor-not-allowed"
            title="Edit variable"
          >
            <Edit className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDelete(v.id)}
            disabled={!canDelete}
            className="p-1.5 rounded-md hover:bg-[#ffebe9] text-[#59636e] hover:text-[#cf222e] disabled:opacity-30 disabled:cursor-not-allowed"
            title="Delete variable"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  )
})

export function Variables() {
  const navigate = useNavigate()
  const canEdit = useHasPermission('variables', 'edit')
  const canDelete = useHasPermission('variables', 'delete')
  const [variables, setVariables] = useState<Variable[]>([])
  const [loading, setLoading] = useState(true)
  const [showValues, setShowValues] = useState<Record<number, boolean>>({})
  const [search, setSearch] = useState('')

  const fetchVars = async () => {
    setLoading(true)
    try {
      const res = await variablesApi.list({})
      setVariables(res.items)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchVars() }, [])

  const handleDelete = useCallback(async (id: number) => {
    if (!confirm('Delete this variable?')) return
    await variablesApi.delete(id)
    fetchVars()
  }, [])

  const handleEdit = useCallback((id: number) => { navigate(`/variables/${id}/edit`) }, [navigate])

  const handleToggleShow = useCallback((id: number) => {
    setShowValues(s => ({ ...s, [id]: !s[id] }))
  }, [])

  const filtered = variables.filter(v =>
    v.name.toLowerCase().includes(search.toLowerCase()) ||
    (v.description ?? '').toLowerCase().includes(search.toLowerCase()) ||
    v.var_type.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#59636e]" />
          <input
            type="text"
            placeholder="Search variables…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-sm border border-[#d1d9e0] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0969da]/30 focus:border-[#0969da]"
          />
        </div>
        <div className="ml-auto">
          <Button icon={<Plus className="w-3.5 h-3.5" />} onClick={() => navigate('/variables/new')} disabled={!canEdit}>
            New Variable
          </Button>
        </div>
      </div>

      <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
        {loading ? (
          <>
            <div className="border-b border-[#d1d9e0] bg-[#f6f8fa] px-4 py-2.5">
              <div className="flex gap-8">
                {['Name','Type','Scope','Value','Description','Actions'].map(h => (
                  <span key={h} className="text-xs font-semibold text-[#59636e] uppercase tracking-wide">{h}</span>
                ))}
              </div>
            </div>
            <TableSkeleton rows={5} cols={6} />
          </>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            {search ? (
              <p className="text-sm text-[#59636e]">No variables match "<span className="font-semibold text-[#1f2328]">{search}</span>".</p>
            ) : (
              <>
                <VariableIcon className="w-10 h-10 text-[#d1d9e0] mx-auto mb-3" />
                <p className="text-sm font-semibold text-[#1f2328] mb-1">No variables yet</p>
                <p className="text-xs text-[#59636e] mb-4">Store reusable values and secrets for your jobs.</p>
                <Button variant="secondary" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => navigate('/variables/new')}>
                  Create your first variable
                </Button>
              </>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#d1d9e0] bg-[#f6f8fa]">
                {['Name', 'Type', 'Scope', 'Value', 'Description', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-[#59636e] uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(v => (
                <VariableRow
                  key={v.id}
                  v={v}
                  shown={!!showValues[v.id]}
                  onToggleShow={handleToggleShow}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  canEdit={canEdit}
                  canDelete={canDelete}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
