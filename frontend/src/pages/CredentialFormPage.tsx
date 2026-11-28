import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { credentialsApi, type Credential, type CredentialCreate, type CredentialType } from '../api/credentials'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import { ArrowLeft } from 'lucide-react'

const typeOptions = [
  { value: 'username_password', label: 'Username / Password' },
  { value: 'jdbc', label: 'JDBC Connection' },
  { value: 'database', label: 'Database Connection' },
  { value: 'aws', label: 'AWS Credentials' },
  { value: 'api_key', label: 'API Key' },
  { value: 'token', label: 'Token' },
  { value: 'ssh_key', label: 'SSH Key' },
  { value: 'password', label: 'Password' },
  { value: 'certificate', label: 'Certificate' },
  { value: 'other', label: 'Other' },
]

interface FormState {
  name: string; service: string; cred_type: CredentialType
  value: string; description: string; username: string; tags: string
}

const defaultForm: FormState = { name: '', service: '', cred_type: 'other', value: '', description: '', username: '', tags: '' }

export function CredentialFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = Boolean(id)
  const [credential, setCredential] = useState<Credential | null>(null)
  const [loading, setLoading] = useState(isEdit)
  const [form, setForm] = useState<FormState>(defaultForm)
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isEdit) return
    credentialsApi.get(Number(id)).then(c => {
      setCredential(c)
      setForm({ name: c.name, service: c.service, cred_type: c.cred_type, value: '', description: c.description ?? '', username: c.username ?? '', tags: c.tags ?? '' })
      setLoading(false)
    })
  }, [id, isEdit])

  const handleSave = async () => {
    if (!form.name.trim() || !form.service.trim()) { setSaveError('Name and service are required'); return }
    if (!isEdit && !form.value.trim()) { setSaveError('Value is required'); return }
    setSaving(true); setSaveError('')
    try {
      if (isEdit && credential) {
        const payload: Partial<CredentialCreate> = { name: form.name, service: form.service, cred_type: form.cred_type, description: form.description || undefined, username: form.username || undefined, tags: form.tags || undefined }
        if (form.value) payload.value = form.value
        await credentialsApi.update(credential.id, payload)
      } else {
        await credentialsApi.create({ name: form.name, service: form.service, cred_type: form.cred_type, value: form.value, description: form.description || undefined, username: form.username || undefined, tags: form.tags || undefined })
      }
      navigate('/credentials')
    } catch (e: unknown) {
      setSaveError((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? String(e))
    } finally { setSaving(false) }
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="max-w-[768px]">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-[#59636e] mb-4">
        <button onClick={() => navigate('/credentials')} className="hover:text-[#0969da] flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Credentials
        </button>
        <span>/</span>
        <span className="text-[#1f2328] font-semibold">{isEdit ? credential?.name : 'New credential'}</span>
      </div>

      <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
        {/* Panel header */}
        <div className="px-4 py-3 bg-[#f6f8fa] border-b border-[#d1d9e0]">
          <h2 className="text-sm font-semibold text-[#1f2328]">{isEdit ? 'Edit credential' : 'Add a new credential'}</h2>
          <p className="text-xs text-[#59636e] mt-0.5">Credentials are encrypted at rest and injected at runtime.</p>
        </div>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="Name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. prod-db-password" />
            <Input label="Service" value={form.service} onChange={e => setForm(f => ({ ...f, service: e.target.value }))} placeholder="e.g. postgres, aws" />
          </div>

          <Select label="Type" value={form.cred_type} onChange={e => setForm(f => ({ ...f, cred_type: e.target.value as CredentialType }))} options={typeOptions} />

          <Input
            label={isEdit ? 'New value (leave blank to keep current)' : 'Value'}
            type="password"
            value={form.value}
            onChange={e => setForm(f => ({ ...f, value: e.target.value }))}
            placeholder={isEdit ? 'Leave blank to keep existing value' : 'The secret value'}
          />

          {['username_password', 'jdbc', 'database'].includes(form.cred_type) && (
            <Input label="Username" value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} placeholder="Optional" />
          )}

          <div className="border-t border-[#d1d9e0]" />

          <Input label="Description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="What is this credential for?" />
          <Input label="Tags" value={form.tags} onChange={e => setForm(f => ({ ...f, tags: e.target.value }))} placeholder="production, database" helpText="Comma-separated tags for filtering" />

          {saveError && (
            <div className="px-3 py-2 rounded-md border border-[#ff818266] bg-[#ffebe9] text-sm text-[#a40e26]">
              {saveError}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-4 py-3 bg-[#f6f8fa] border-t border-[#d1d9e0] flex justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate('/credentials')}>Cancel</Button>
          <Button onClick={handleSave} loading={saving}>{isEdit ? 'Save changes' : 'Add credential'}</Button>
        </div>
      </div>
    </div>
  )
}
