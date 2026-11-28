import React, { useState, useEffect } from 'react'
import { Button } from './ui/Button'
import { Input } from './ui/Input'
import { Select } from './ui/Select'
import type { Job, JobType } from '../types'
import { Plus, Trash2 } from 'lucide-react'

interface JobFormProps {
  initial?: Partial<Job>
  onSubmit: (data: Partial<Job>) => Promise<void>
  onCancel: () => void
}

const jobTypeOptions = [
  { value: 'command', label: 'Command' },
  { value: 'shell', label: 'Shell Script' },
  { value: 'python', label: 'Python Script' },
  { value: 'powershell', label: 'PowerShell' },
  { value: 'batch', label: 'Batch File' },
]

export function JobForm({ initial, onSubmit, onCancel }: JobFormProps) {
  const [form, setForm] = useState<Partial<Job>>({
    name: '',
    description: '',
    job_type: 'command',
    command: '',
    script_path: '',
    working_dir: '',
    env_vars: {},
    timeout: 3600,
    max_retries: 0,
    retry_delay: 60,
    is_active: true,
    ...initial,
  })
  const [envPairs, setEnvPairs] = useState<{ k: string; v: string }[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    const pairs = Object.entries(form.env_vars ?? {}).map(([k, v]) => ({ k, v }))
    setEnvPairs(pairs.length ? pairs : [])
  }, [])

  const set = (key: keyof Job, val: unknown) => setForm(f => ({ ...f, [key]: val }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(undefined)
    setLoading(true)
    try {
      const env_vars = Object.fromEntries(envPairs.filter(p => p.k).map(p => [p.k, p.v]))
      await onSubmit({ ...form, env_vars })
    } catch (err) {
      setError(String(err))
    } finally {
      setLoading(false)
    }
  }

  const isScriptType = form.job_type !== 'command'

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && <div className="px-3 py-2 rounded-md border border-[#ff818266] bg-[#ffebe9] text-sm text-[#a40e26]">{error}</div>}

      <Input label="Job Name *" value={form.name} onChange={e => set('name', e.target.value)} required placeholder="e.g. Daily Backup" />
      <Input label="Description" value={form.description ?? ''} onChange={e => set('description', e.target.value)} placeholder="Optional description" />

      <Select label="Job Type *" value={form.job_type} onChange={e => set('job_type', e.target.value as JobType)} options={jobTypeOptions} />

      {isScriptType ? (
        <Input label="Script Path *" value={form.script_path ?? ''} onChange={e => set('script_path', e.target.value)} placeholder="/path/to/script.sh" required />
      ) : (
        <Input label="Command *" value={form.command ?? ''} onChange={e => set('command', e.target.value)} placeholder="echo hello" required />
      )}

      <Input label="Working Directory" value={form.working_dir ?? ''} onChange={e => set('working_dir', e.target.value)} placeholder="/optional/working/dir" />

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-sm font-semibold text-[#1f2328]">Environment Variables</label>
          <Button type="button" variant="ghost" size="sm" icon={<Plus className="w-4 h-4" />} onClick={() => setEnvPairs(p => [...p, { k: '', v: '' }])}>Add</Button>
        </div>
        <div className="space-y-2">
          {envPairs.map((pair, i) => (
            <div key={i} className="flex gap-2">
              <input className="flex-1 rounded-md border border-[#d1d9e0] bg-[#f6f8fa] px-3 py-[5px] text-sm text-[#1f2328] placeholder-[#59636e] focus:outline-none focus:ring-2 focus:ring-[#0969da] focus:border-[#0969da] focus:bg-white font-mono" placeholder="KEY" value={pair.k} onChange={e => setEnvPairs(p => p.map((x, j) => j === i ? { ...x, k: e.target.value } : x))} />
              <input className="flex-1 rounded-md border border-[#d1d9e0] bg-[#f6f8fa] px-3 py-[5px] text-sm text-[#1f2328] placeholder-[#59636e] focus:outline-none focus:ring-2 focus:ring-[#0969da] focus:border-[#0969da] focus:bg-white" placeholder="VALUE" value={pair.v} onChange={e => setEnvPairs(p => p.map((x, j) => j === i ? { ...x, v: e.target.value } : x))} />
              <button type="button" onClick={() => setEnvPairs(p => p.filter((_, j) => j !== i))} className="p-1.5 text-[#59636e] hover:text-[#cf222e]"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Input label="Timeout (s)" type="number" value={form.timeout} onChange={e => set('timeout', Number(e.target.value))} min={0} />
        <Input label="Max Retries" type="number" value={form.max_retries} onChange={e => set('max_retries', Number(e.target.value))} min={0} />
        <Input label="Retry Delay (s)" type="number" value={form.retry_delay} onChange={e => set('retry_delay', Number(e.target.value))} min={0} />
      </div>

      <div className="flex items-center gap-2">
        <input type="checkbox" id="is_active" checked={form.is_active} onChange={e => set('is_active', e.target.checked)} className="rounded border-[#d1d9e0] text-[#1f883d] w-4 h-4 accent-[#1f883d]" />
        <label htmlFor="is_active" className="text-sm font-semibold text-[#1f2328]">Active</label>
      </div>

      <div className="-mx-4 -mb-4 mt-4 px-4 py-3 bg-[#f6f8fa] border-t border-[#d1d9e0] flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={loading}>{initial?.id ? 'Save changes' : 'Create job'}</Button>
      </div>
    </form>
  )
}
