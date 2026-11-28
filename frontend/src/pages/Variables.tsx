import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { variablesApi } from '../api/variables'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Spinner } from '../components/ui/Spinner'
import type { Variable } from '../types'
import { Plus, Trash2, Edit, Eye, EyeOff } from 'lucide-react'

const typeColorMap: Record<string, 'indigo' | 'blue' | 'green' | 'yellow' | 'red'> = {
  string: 'indigo', integer: 'blue', boolean: 'green', json: 'yellow', secret: 'red',
}

export function Variables() {
  const navigate = useNavigate()
  const [variables, setVariables] = useState<Variable[]>([])
  const [loading, setLoading] = useState(true)
  const [showValues, setShowValues] = useState<Record<number, boolean>>({})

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

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this variable?')) return
    await variablesApi.delete(id)
    fetchVars()
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button icon={<Plus className="w-3.5 h-3.5" />} onClick={() => navigate('/variables/new')}>
          New Variable
        </Button>
      </div>

      <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
        {variables.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-[#59636e] mb-3">No variables yet.</p>
            <Button variant="secondary" size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => navigate('/variables/new')}>
              Create your first variable
            </Button>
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
              {variables.map(v => (
                <tr key={v.id} className="border-b border-[#d1d9e0] last:border-0 hover:bg-[#f6f8fa] transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-[#0969da] text-xs">{v.name}</td>
                  <td className="px-4 py-3"><Badge color={typeColorMap[v.var_type] ?? 'gray'}>{v.var_type}</Badge></td>
                  <td className="px-4 py-3"><Badge color="gray">{v.scope}</Badge></td>
                  <td className="px-4 py-3 font-mono text-xs text-[#1f2328] max-w-[180px]">
                    <div className="flex items-center gap-1">
                      <span className="truncate">
                        {v.is_encrypted && !showValues[v.id] ? '••••••••' : (v.value ?? '—')}
                      </span>
                      {v.is_encrypted && (
                        <button onClick={() => setShowValues(s => ({ ...s, [v.id]: !s[v.id] }))} className="text-[#59636e] hover:text-[#1f2328] flex-shrink-0">
                          {showValues[v.id] ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[#59636e] text-xs">{v.description || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => navigate(`/variables/${v.id}/edit`)} className="p-1.5 rounded-md hover:bg-[#eff2f5] text-[#59636e] hover:text-[#1f2328]" title="Edit">
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(v.id)} className="p-1.5 rounded-md hover:bg-[#ffebe9] text-[#59636e] hover:text-[#cf222e]" title="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
