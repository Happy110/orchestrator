import { useEffect, useState } from 'react'
import { schedulesApi } from '../api/schedules'
import { jobsApi } from '../api/jobs'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import type { Schedule, Job } from '../types'
import { Plus, Trash2, ToggleLeft, ToggleRight } from 'lucide-react'
import { format } from 'date-fns'

export function Schedules() {
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ job_id: 0, cron_expression: '', timezone: 'UTC', is_enabled: true })
  const [saving, setSaving] = useState(false)

  const fetchData = async () => {
    setLoading(true)
    const [s, j] = await Promise.all([
      schedulesApi.list({ size: 100 }),
      jobsApi.list({ size: 100 }),
    ])
    setSchedules(s.items)
    setJobs(j.items)
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [])

  const handleToggle = async (s: Schedule) => {
    if (s.is_enabled) await schedulesApi.disable(s.id)
    else await schedulesApi.enable(s.id)
    fetchData()
  }

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this schedule?')) return
    await schedulesApi.delete(id)
    fetchData()
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await schedulesApi.create(form)
      setModalOpen(false)
      fetchData()
    } finally { setSaving(false) }
  }

  const jobOptions = [{ value: '0', label: 'Select a job...' }, ...jobs.map(j => ({ value: String(j.id), label: j.name }))]

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => setModalOpen(true)}>New Schedule</Button>
      </div>

      <Card padding={false}>
        {schedules.length === 0 ? (
          <p className="text-center py-12 text-gray-500">No schedules yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                {['Job', 'Cron Expression', 'Timezone', 'Status', 'Next Run', 'Last Run', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {schedules.map(s => (
                <tr key={s.id} className="border-b border-gray-100">
                  <td className="px-4 py-3 font-medium">{s.job_name ?? `Job #${s.job_id}`}</td>
                  <td className="px-4 py-3 font-mono text-xs text-indigo-700">{s.cron_expression || `every ${s.interval_seconds}s`}</td>
                  <td className="px-4 py-3 text-gray-500">{s.timezone}</td>
                  <td className="px-4 py-3"><Badge color={s.is_enabled ? 'green' : 'gray'}>{s.is_enabled ? 'Enabled' : 'Disabled'}</Badge></td>
                  <td className="px-4 py-3 text-gray-500">{s.next_run ? format(new Date(s.next_run), 'MMM d HH:mm') : '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{s.last_run ? format(new Date(s.last_run), 'MMM d HH:mm') : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => handleToggle(s)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title={s.is_enabled ? 'Disable' : 'Enable'}>
                        {s.is_enabled ? <ToggleRight className="w-5 h-5 text-green-600" /> : <ToggleLeft className="w-5 h-5 text-gray-400" />}
                      </button>
                      <button onClick={() => handleDelete(s.id)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Schedule">
        <div className="space-y-4">
          <Select label="Job *" value={String(form.job_id)} onChange={e => setForm(f => ({ ...f, job_id: Number(e.target.value) }))} options={jobOptions} />
          <Input label="Cron Expression" value={form.cron_expression} onChange={e => setForm(f => ({ ...f, cron_expression: e.target.value }))} placeholder="0 * * * * (every hour)" helpText="Standard cron syntax: minute hour day month weekday" />
          <Input label="Timezone" value={form.timezone} onChange={e => setForm(f => ({ ...f, timezone: e.target.value }))} placeholder="UTC" />
          <div className="flex gap-3 pt-2">
            <Button onClick={handleSave} loading={saving} className="flex-1">Save Schedule</Button>
            <Button variant="secondary" onClick={() => setModalOpen(false)} className="flex-1">Cancel</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
