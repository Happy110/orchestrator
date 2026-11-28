import { useEffect, useState, useCallback } from 'react'
import { credentialsApi, type Credential, type CredentialCreate, type CredentialType } from '../api/credentials'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import { Plus, Trash2, Edit, Eye, EyeOff, Copy, Check } from 'lucide-react'

const typeOptions = [
  { value: 'password', label: 'Password' },
  { value: 'api_key', label: 'API Key' },
  { value: 'token', label: 'Token' },
  { value: 'ssh_key', label: 'SSH Key' },
  { value: 'certificate', label: 'Certificate' },
  { value: 'other', label: 'Other' },
]

const typeColorMap: Record<string, 'indigo' | 'blue' | 'green' | 'yellow' | 'red' | 'purple'> = {
  password: 'red',
  api_key: 'blue',
  token: 'green',
  ssh_key: 'purple',
  certificate: 'yellow',
  other: 'indigo',
}

interface FormState {
  name: string
  service: string
  cred_type: CredentialType
  value: string
  description: string
  username: string
  tags: string
}

const defaultForm: FormState = {
  name: '',
  service: '',
  cred_type: 'other',
  value: '',
  description: '',
  username: '',
  tags: '',
}

interface RevealState {
  id: number
  value: string
  expiry: number
}

export function Credentials() {
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Credential | null>(null)
  const [form, setForm] = useState<FormState>(defaultForm)
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [revealed, setRevealed] = useState<RevealState | null>(null)
  const [copied, setCopied] = useState(false)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const fetchCreds = useCallback(async () => {
    setLoading(true)
    try {
      const data = await credentialsApi.list({ search: search || undefined })
      setCredentials(data)
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => { fetchCreds() }, [fetchCreds])

  // Auto-hide revealed value after 10s
  useEffect(() => {
    if (!revealed) return
    const remaining = revealed.expiry - Date.now()
    if (remaining <= 0) { setRevealed(null); return }
    const t = setTimeout(() => setRevealed(null), remaining)
    return () => clearTimeout(t)
  }, [revealed])

  const openCreate = () => {
    setEditing(null)
    setForm(defaultForm)
    setSaveError('')
    setModalOpen(true)
  }

  const openEdit = (c: Credential) => {
    setEditing(c)
    setForm({
      name: c.name,
      service: c.service,
      cred_type: c.cred_type,
      value: '',
      description: c.description ?? '',
      username: c.username ?? '',
      tags: c.tags ?? '',
    })
    setSaveError('')
    setModalOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.service.trim()) {
      setSaveError('Name and service are required')
      return
    }
    if (!editing && !form.value.trim()) {
      setSaveError('Value is required')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      if (editing) {
        const payload: Partial<CredentialCreate> = {
          name: form.name,
          service: form.service,
          cred_type: form.cred_type,
          description: form.description || undefined,
          username: form.username || undefined,
          tags: form.tags || undefined,
        }
        if (form.value) payload.value = form.value
        await credentialsApi.update(editing.id, payload)
      } else {
        await credentialsApi.create({
          name: form.name,
          service: form.service,
          cred_type: form.cred_type,
          value: form.value,
          description: form.description || undefined,
          username: form.username || undefined,
          tags: form.tags || undefined,
        })
      }
      setModalOpen(false)
      fetchCreds()
    } catch (e: any) {
      const msg = e?.response?.data?.detail ?? String(e)
      setSaveError(msg)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this credential?')) return
    await credentialsApi.delete(id)
    fetchCreds()
  }

  const handleReveal = async (id: number) => {
    if (revealed?.id === id) { setRevealed(null); return }
    try {
      const data = await credentialsApi.reveal(id)
      setRevealed({ id, value: data.value, expiry: Date.now() + 10000 })
    } catch {
      alert('Failed to reveal credential')
    }
  }

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      alert('Copy failed')
    }
  }

  const toggleSelect = (id: number) => {
    setSelected(s => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  }

  const handleBulkDelete = async () => {
    if (selected.size === 0) return
    if (!confirm(`Delete ${selected.size} credential(s)?`)) return
    setBulkDeleting(true)
    try {
      await credentialsApi.bulkDelete(Array.from(selected))
      setSelected(new Set())
      fetchCreds()
    } finally {
      setBulkDeleting(false)
    }
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <input
          className="flex-1 max-w-xs rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Search credentials..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {selected.size > 0 && (
          <Button
            variant="danger"
            size="sm"
            onClick={handleBulkDelete}
            loading={bulkDeleting}
          >
            Delete {selected.size} selected
          </Button>
        )}
        <Button icon={<Plus className="w-4 h-4" />} onClick={openCreate} className="ml-auto">
          New Credential
        </Button>
      </div>

      <Card padding={false}>
        {credentials.length === 0 ? (
          <p className="text-center py-12 text-gray-500">No credentials yet. Add secrets to the vault.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-4 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={selected.size === credentials.length}
                    onChange={e => setSelected(e.target.checked ? new Set(credentials.map(c => c.id)) : new Set())}
                    className="rounded"
                  />
                </th>
                {['Name', 'Service', 'Type', 'Username', 'Value', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {credentials.map(c => (
                <tr key={c.id} className="border-b border-gray-100">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selected.has(c.id)}
                      onChange={() => toggleSelect(c.id)}
                      className="rounded"
                    />
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900">{c.name}</td>
                  <td className="px-4 py-3 text-gray-600">{c.service}</td>
                  <td className="px-4 py-3">
                    <Badge color={typeColorMap[c.cred_type] ?? 'indigo'}>{c.cred_type}</Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{c.username || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    <div className="flex items-center gap-1">
                      {revealed?.id === c.id ? (
                        <>
                          <span className="text-gray-900 max-w-[180px] truncate">{revealed.value}</span>
                          <button onClick={() => handleCopy(revealed.value)} className="text-gray-400 hover:text-gray-600 flex-shrink-0" title="Copy">
                            {copied ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                          </button>
                          <button onClick={() => setRevealed(null)} className="text-gray-400 hover:text-gray-600 flex-shrink-0">
                            <EyeOff className="w-3 h-3" />
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-gray-400">••••••••</span>
                          <button onClick={() => handleReveal(c.id)} className="text-gray-400 hover:text-gray-600 flex-shrink-0" title="Reveal (10s)">
                            <Eye className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(c)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title="Edit">
                        <Edit className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Credential' : 'Add Credential'}
      >
        <div className="space-y-4">
          {saveError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{saveError}</div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Name *"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="my-api-key"
            />
            <Input
              label="Service *"
              value={form.service}
              onChange={e => setForm(f => ({ ...f, service: e.target.value }))}
              placeholder="github"
            />
          </div>

          <Select
            label="Type"
            value={form.cred_type}
            onChange={e => setForm(f => ({ ...f, cred_type: e.target.value as CredentialType }))}
            options={typeOptions}
          />

          <Input
            label={editing ? 'New Value (leave blank to keep current)' : 'Value *'}
            value={form.value}
            onChange={e => setForm(f => ({ ...f, value: e.target.value }))}
            type="password"
            placeholder={editing ? 'Leave blank to keep existing value' : 'Secret value'}
          />

          <Input
            label="Username"
            value={form.username}
            onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
            placeholder="Optional username or email"
          />

          <Input
            label="Description"
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="What is this credential for?"
          />

          <Input
            label="Tags"
            value={form.tags}
            onChange={e => setForm(f => ({ ...f, tags: e.target.value }))}
            placeholder="production, ci, readonly"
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
