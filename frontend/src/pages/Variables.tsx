import { useEffect, useState } from 'react'
import { variablesApi } from '../api/variables'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import type { Variable, VariableType, VariableScope } from '../types'
import { Plus, Trash2, Edit, Eye, EyeOff } from 'lucide-react'

const typeOptions = [
  { value: 'string', label: 'String' },
  { value: 'integer', label: 'Integer' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'json', label: 'JSON' },
  { value: 'secret', label: 'Secret (encrypted)' },
]

const scopeOptions = [
  { value: 'global', label: 'Global' },
  { value: 'project', label: 'Project' },
]

const typeColorMap: Record<string, 'indigo' | 'blue' | 'green' | 'yellow' | 'red'> = {
  string: 'indigo', integer: 'blue', boolean: 'green', json: 'yellow', secret: 'red',
}

const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

interface FormState {
  name: string
  value: string
  var_type: VariableType
  scope: VariableScope
  description: string
}

const defaultForm: FormState = {
  name: '',
  value: '',
  var_type: 'string',
  scope: 'global',
  description: '',
}

export function Variables() {
  const [variables, setVariables] = useState<Variable[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Variable | null>(null)
  const [form, setForm] = useState<FormState>(defaultForm)
  const [nameError, setNameError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [showValues, setShowValues] = useState<Record<number, boolean>>({})
  const [saving, setSaving] = useState(false)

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

  const openCreate = () => {
    setEditing(null)
    setForm(defaultForm)
    setNameError('')
    setSaveError('')
    setModalOpen(true)
  }

  const openEdit = (v: Variable) => {
    setEditing(v)
    setForm({
      name: v.name,
      value: v.value ?? '',
      var_type: v.var_type,
      scope: v.scope,
      description: v.description ?? '',
    })
    setNameError('')
    setSaveError('')
    setModalOpen(true)
  }

  const validateName = (name: string) => {
    if (!name) return 'Name is required'
    if (!NAME_PATTERN.test(name)) return 'Name must start with a letter/underscore and contain only letters, digits, underscores (e.g. MY_VAR)'
    return ''
  }

  const handleSave = async () => {
    const err = validateName(form.name)
    if (err) { setNameError(err); return }

    setSaving(true)
    setSaveError('')
    try {
      // Send only fields the backend expects — no is_encrypted
      const payload = {
        name: form.name,
        value: form.value,
        var_type: form.var_type,
        scope: form.scope,
        description: form.description || undefined,
      }
      if (editing) {
        await variablesApi.update(editing.id, payload)
      } else {
        await variablesApi.create(payload)
      }
      setModalOpen(false)
      fetchVars()
    } catch (e) {
      setSaveError(String(e))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this variable?')) return
    await variablesApi.delete(id)
    fetchVars()
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button icon={<Plus className="w-4 h-4" />} onClick={openCreate}>New Variable</Button>
      </div>

      <Card padding={false}>
        {variables.length === 0 ? (
          <p className="text-center py-12 text-gray-500">No variables yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                {['Name', 'Type', 'Scope', 'Value', 'Description', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {variables.map(v => (
                <tr key={v.id} className="border-b border-gray-100">
                  <td className="px-4 py-3 font-mono font-medium text-indigo-700">{v.name}</td>
                  <td className="px-4 py-3"><Badge color={typeColorMap[v.var_type] ?? 'gray'}>{v.var_type}</Badge></td>
                  <td className="px-4 py-3"><Badge color="gray">{v.scope}</Badge></td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-700 max-w-[180px]">
                    <div className="flex items-center gap-1">
                      <span className="truncate">
                        {v.is_encrypted && !showValues[v.id] ? '••••••••' : (v.value ?? '—')}
                      </span>
                      {v.is_encrypted && (
                        <button
                          onClick={() => setShowValues(s => ({ ...s, [v.id]: !s[v.id] }))}
                          className="text-gray-400 hover:text-gray-600 flex-shrink-0"
                        >
                          {showValues[v.id] ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{v.description || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(v)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"><Edit className="w-4 h-4" /></button>
                      <button onClick={() => handleDelete(v.id)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Variable' : 'Create Variable'}>
        <div className="space-y-4">
          {saveError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{saveError}</div>
          )}

          <Input
            label="Name *"
            value={form.name}
            onChange={e => { setForm(f => ({ ...f, name: e.target.value })); setNameError('') }}
            placeholder="MY_VARIABLE"
            error={nameError}
            helpText="Letters, digits, underscores only. Must start with a letter or underscore."
          />

          <Input
            label="Value"
            value={form.value}
            onChange={e => setForm(f => ({ ...f, value: e.target.value }))}
            type={form.var_type === 'secret' ? 'password' : 'text'}
            placeholder="Variable value"
          />

          <Select
            label="Type"
            value={form.var_type}
            onChange={e => setForm(f => ({ ...f, var_type: e.target.value as VariableType }))}
            options={typeOptions}
            helpText={form.var_type === 'secret' ? 'Secret values are encrypted at rest.' : undefined}
          />

          <Select
            label="Scope"
            value={form.scope}
            onChange={e => setForm(f => ({ ...f, scope: e.target.value as VariableScope }))}
            options={scopeOptions}
          />

          <Input
            label="Description"
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="Optional description"
          />

          <div className="flex gap-3 pt-2">
            <Button onClick={handleSave} loading={saving} className="flex-1">Save</Button>
            <Button variant="secondary" onClick={() => setModalOpen(false)} className="flex-1">Cancel</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
