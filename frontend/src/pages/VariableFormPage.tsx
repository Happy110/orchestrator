import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { variablesApi } from '../api/variables'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import type { Variable, VariableType, VariableScope } from '../types'
import { ArrowLeft, Info, Shield, Code2, Hash, ToggleLeft } from 'lucide-react'

const typeOptions = [
  { value: 'string', label: 'String' },
  { value: 'integer', label: 'Integer' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'json', label: 'JSON' },
  { value: 'secret', label: 'Secret (encrypted)' },
]

const scopeOptions = [
  { value: 'global', label: 'Global — available to all jobs and workflows' },
  { value: 'project', label: 'Project — scoped to this project' },
]

const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/

const typeHelp = [
  { icon: Code2, label: 'String', desc: 'Plain text value. Use for URLs, paths, names.' },
  { icon: Hash, label: 'Integer', desc: 'Numeric value without decimals.' },
  { icon: ToggleLeft, label: 'Boolean', desc: 'true or false.' },
  { icon: Code2, label: 'JSON', desc: 'Structured data. Must be valid JSON.' },
  { icon: Shield, label: 'Secret', desc: 'Encrypted at rest. Value is masked in the UI.' },
]

interface FormState {
  name: string
  value: string
  var_type: VariableType
  scope: VariableScope
  description: string
}

const defaultForm: FormState = { name: '', value: '', var_type: 'string', scope: 'global', description: '' }

export function VariableFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const [form, setForm] = useState<FormState>(defaultForm)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [nameError, setNameError] = useState('')
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (!isEdit) return
    variablesApi.get(Number(id)).then((v: Variable) => {
      setForm({ name: v.name, value: v.value ?? '', var_type: v.var_type, scope: v.scope, description: v.description ?? '' })
      setLoading(false)
    })
  }, [id, isEdit])

  const handleSave = async () => {
    setNameError(''); setSaveError('')
    if (!form.name) { setNameError('Name is required'); return }
    if (!NAME_PATTERN.test(form.name)) { setNameError('Letters, digits, underscores only. Must start with a letter or underscore.'); return }
    setSaving(true)
    try {
      const payload = { name: form.name, value: form.value, var_type: form.var_type, scope: form.scope, description: form.description || undefined }
      if (isEdit) await variablesApi.update(Number(id), payload)
      else await variablesApi.create(payload)
      navigate('/variables')
    } catch (e: unknown) {
      setSaveError(String(e))
    } finally { setSaving(false) }
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div>
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-[#59636e] mb-4">
        <button onClick={() => navigate('/variables')} className="hover:text-[#0969da] flex items-center gap-1.5">
          <ArrowLeft className="w-3.5 h-3.5" />Variables
        </button>
        <span className="text-[#d1d9e0]">/</span>
        <span className="text-[#1f2328] font-semibold">{isEdit ? 'Edit variable' : 'New variable'}</span>
      </div>

      <div className="flex gap-6 items-start">
        {/* Left: form panel */}
        <div className="flex-1 min-w-0 bg-white border border-[#d1d9e0] rounded-md overflow-hidden" style={{ maxWidth: 600 }}>
          <div className="px-4 py-3 bg-[#f6f8fa] border-b border-[#d1d9e0]">
            <h2 className="text-sm font-semibold text-[#1f2328]">{isEdit ? 'Edit variable' : 'Create a new variable'}</h2>
            <p className="text-xs text-[#59636e] mt-0.5">Variables can be injected into jobs using {'{{VAR_NAME}}'} syntax.</p>
          </div>

          <div className="p-4 space-y-4">
            {saveError && (
              <div className="px-3 py-2 rounded-md border border-[#ff818266] bg-[#ffebe9] text-sm text-[#a40e26]">{saveError}</div>
            )}

            <Input
              label="Name"
              value={form.name}
              onChange={e => { setForm(f => ({ ...f, name: e.target.value })); setNameError('') }}
              placeholder="MY_VARIABLE"
              error={nameError}
              helpText="Letters, digits, and underscores only. Must start with a letter or underscore."
            />

            <Input
              label="Value"
              value={form.value}
              onChange={e => setForm(f => ({ ...f, value: e.target.value }))}
              type={form.var_type === 'secret' ? 'password' : 'text'}
              placeholder={form.var_type === 'secret' ? '••••••••' : 'Variable value'}
            />

            <Select
              label="Type"
              value={form.var_type}
              onChange={e => setForm(f => ({ ...f, var_type: e.target.value as VariableType }))}
              options={typeOptions}
              helpText={form.var_type === 'secret' ? 'Secret values are encrypted at rest and masked in the UI.' : undefined}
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
              placeholder="Optional — describe what this variable is used for"
            />
          </div>

          {/* Footer */}
          <div className="px-4 py-3 bg-[#f6f8fa] border-t border-[#d1d9e0] flex justify-end gap-2">
            <Button variant="secondary" onClick={() => navigate('/variables')}>Cancel</Button>
            <Button onClick={handleSave} loading={saving}>{isEdit ? 'Save changes' : 'Create variable'}</Button>
          </div>
        </div>

        {/* Right: help panel */}
        <div className="w-72 flex-shrink-0 space-y-3">
          <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
            <div className="px-3 py-2.5 bg-[#f6f8fa] border-b border-[#d1d9e0] flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#59636e]" />
              <span className="text-xs font-semibold text-[#1f2328]">Variable types</span>
            </div>
            <div className="p-3 space-y-3">
              {typeHelp.map(({ icon: Icon, label, desc }) => (
                <div key={label} className="flex gap-2.5">
                  <div className="w-7 h-7 rounded-md bg-[#f6f8fa] border border-[#d1d9e0] flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon className="w-3.5 h-3.5 text-[#59636e]" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1f2328]">{label}</p>
                    <p className="text-xs text-[#59636e] mt-0.5 leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
            <div className="px-3 py-2.5 bg-[#f6f8fa] border-b border-[#d1d9e0]">
              <span className="text-xs font-semibold text-[#1f2328]">Usage</span>
            </div>
            <div className="p-3 space-y-2 text-xs text-[#59636e] leading-relaxed">
              <p>Inject variables in job commands using <code className="bg-[#f6f8fa] border border-[#d1d9e0] px-1 rounded text-[#1f2328] font-mono">{'{{MY_VAR}}'}</code> syntax.</p>
              <p>Global variables are available across all jobs. Project-scoped variables are isolated per project.</p>
              <p>Secret variables are never shown in logs or output — only the masked value is displayed.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
