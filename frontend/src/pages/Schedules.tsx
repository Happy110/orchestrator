import { useEffect, useState } from 'react'
import { schedulesApi } from '../api/schedules'
import { jobsApi } from '../api/jobs'
import { workflowsApi } from '../api/workflows'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import type { Schedule, Job, Workflow } from '../types'
import {
  Plus, Trash2, ToggleLeft, ToggleRight, GitBranch, Briefcase, Clock,
} from 'lucide-react'
import { format } from 'date-fns'

type TargetType = 'job' | 'workflow'

interface FormState {
  targetType: TargetType
  job_id: number
  workflow_id: number
  cron_expression: string
  interval_seconds: string
  triggerMode: 'cron' | 'interval'
  timezone: string
  start_date: string
  end_date: string
  is_enabled: boolean
}

const DEFAULT_FORM: FormState = {
  targetType: 'job',
  job_id: 0,
  workflow_id: 0,
  cron_expression: '',
  interval_seconds: '',
  triggerMode: 'cron',
  timezone: 'UTC',
  start_date: '',
  end_date: '',
  is_enabled: true,
}

function TargetIcon({ type }: { type: string }) {
  return type === 'workflow'
    ? <GitBranch className="w-4 h-4 text-indigo-500" />
    : <Briefcase className="w-4 h-4 text-violet-500" />
}

export function Schedules() {
  const [schedules, setSchedules]   = useState<Schedule[]>([])
  const [jobs, setJobs]             = useState<Job[]>([])
  const [workflows, setWorkflows]   = useState<Workflow[]>([])
  const [loading, setLoading]       = useState(true)
  const [modalOpen, setModalOpen]   = useState(false)
  const [form, setForm]             = useState<FormState>(DEFAULT_FORM)
  const [saving, setSaving]         = useState(false)
  const [formError, setFormError]   = useState('')

  const fetchData = async () => {
    setLoading(true)
    const [s, j, w] = await Promise.all([
      schedulesApi.list({ size: 200 }),
      jobsApi.list({ size: 200 }),
      workflowsApi.list({ size: 200 }),
    ])
    setSchedules(s.items)
    setJobs(j.items)
    setWorkflows(w.items)
    setLoading(false)
  }

  useEffect(() => { fetchData() }, [])

  const openModal = () => {
    setForm(DEFAULT_FORM)
    setFormError('')
    setModalOpen(true)
  }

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
    setFormError('')

    // Validate target
    if (form.targetType === 'job' && !form.job_id)
      return setFormError('Please select a job.')
    if (form.targetType === 'workflow' && !form.workflow_id)
      return setFormError('Please select a workflow.')

    // Validate trigger
    if (form.triggerMode === 'cron' && !form.cron_expression.trim())
      return setFormError('Please enter a cron expression.')
    if (form.triggerMode === 'interval') {
      const secs = Number(form.interval_seconds)
      if (!secs || secs < 1) return setFormError('Please enter a valid interval in seconds.')
    }

    const payload: Record<string, unknown> = {
      timezone: form.timezone || 'UTC',
      is_enabled: form.is_enabled,
    }
    if (form.targetType === 'job') payload.job_id = form.job_id
    else payload.workflow_id = form.workflow_id
    if (form.triggerMode === 'cron') payload.cron_expression = form.cron_expression.trim()
    else payload.interval_seconds = Number(form.interval_seconds)
    if (form.start_date) payload.start_date = form.start_date
    if (form.end_date)   payload.end_date   = form.end_date

    setSaving(true)
    try {
      await schedulesApi.create(payload as Parameters<typeof schedulesApi.create>[0])
      setModalOpen(false)
      fetchData()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setFormError(msg ?? 'Failed to save schedule.')
    } finally { setSaving(false) }
  }

  const jobOptions   = [{ value: '0', label: 'Select a job…' }, ...jobs.map(j => ({ value: String(j.id), label: j.name }))]
  const wfOptions    = [{ value: '0', label: 'Select a workflow…' }, ...workflows.map(w => ({ value: String(w.id), label: w.name }))]

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">

      {/* ---------------------------------------------------------------- */}
      {/* Header                                                            */}
      {/* ---------------------------------------------------------------- */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          {schedules.length} schedule{schedules.length !== 1 ? 's' : ''}
        </p>
        <Button icon={<Plus className="w-4 h-4" />} onClick={openModal}>
          New Schedule
        </Button>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Table                                                             */}
      {/* ---------------------------------------------------------------- */}
      <Card padding={false}>
        {schedules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 flex items-center justify-center mb-4">
              <Clock className="w-7 h-7 text-indigo-400" />
            </div>
            <p className="text-base font-semibold text-gray-700 mb-1">No schedules yet</p>
            <p className="text-sm text-gray-400 mb-5">Trigger jobs or workflows automatically on a cron or interval.</p>
            <Button icon={<Plus className="w-4 h-4" />} onClick={openModal}>
              Create your first schedule
            </Button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                {['Type', 'Target', 'Trigger', 'Timezone', 'Active window', 'Status', 'Next Run', 'Last Run', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {schedules.map(s => (
                <tr key={s.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">

                  {/* Type */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <TargetIcon type={s.target_type} />
                      <span className="text-xs font-medium text-gray-500 capitalize">{s.target_type}</span>
                    </div>
                  </td>

                  {/* Target name */}
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {s.target_name ?? (s.job_id ? `Job #${s.job_id}` : s.workflow_id ? `Workflow #${s.workflow_id}` : '—')}
                  </td>

                  {/* Trigger */}
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                      {s.cron_expression || `every ${s.interval_seconds}s`}
                    </span>
                    {s.description && (
                      <p className="text-xs text-gray-400 mt-0.5">{s.description}</p>
                    )}
                  </td>

                  {/* Timezone */}
                  <td className="px-4 py-3 text-gray-500 text-xs">{s.timezone}</td>

                  {/* Active window */}
                  <td className="px-4 py-3 text-xs text-gray-500">
                    {(s.start_date || s.end_date) ? (
                      <div className="space-y-0.5">
                        {s.start_date && <div><span className="text-gray-400">From </span>{format(new Date(s.start_date), 'MMM d HH:mm')}</div>}
                        {s.end_date   && <div><span className="text-gray-400">Until </span>{format(new Date(s.end_date), 'MMM d HH:mm')}</div>}
                      </div>
                    ) : (
                      <span className="text-gray-300">Always</span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">
                    <Badge color={s.is_enabled ? 'green' : 'gray'}>
                      {s.is_enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </td>

                  {/* Next run */}
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {s.next_run ? format(new Date(s.next_run), 'MMM d HH:mm') : '—'}
                  </td>

                  {/* Last run */}
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {s.last_run ? format(new Date(s.last_run), 'MMM d HH:mm') : '—'}
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleToggle(s)}
                        className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
                        title={s.is_enabled ? 'Disable' : 'Enable'}
                      >
                        {s.is_enabled
                          ? <ToggleRight className="w-5 h-5 text-green-600" />
                          : <ToggleLeft  className="w-5 h-5 text-gray-400" />}
                      </button>
                      <button
                        onClick={() => handleDelete(s.id)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"
                        title="Delete"
                      >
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

      {/* ---------------------------------------------------------------- */}
      {/* Create modal                                                      */}
      {/* ---------------------------------------------------------------- */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Schedule">
        <div className="space-y-4">

          {/* ---- Target type toggle ---- */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Schedule type</label>
            <div className="flex rounded-xl border border-gray-200 overflow-hidden">
              {(['job', 'workflow'] as TargetType[]).map(t => (
                <button
                  key={t}
                  onClick={() => setForm(f => ({ ...f, targetType: t, job_id: 0, workflow_id: 0 }))}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-semibold transition-colors ${
                    form.targetType === t
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  {t === 'job'
                    ? <Briefcase className="w-4 h-4" />
                    : <GitBranch className="w-4 h-4" />}
                  {t === 'job' ? 'Job' : 'Workflow'}
                </button>
              ))}
            </div>
          </div>

          {/* ---- Target selector ---- */}
          {form.targetType === 'job' ? (
            <Select
              label="Job *"
              value={String(form.job_id)}
              onChange={e => setForm(f => ({ ...f, job_id: Number(e.target.value) }))}
              options={jobOptions}
            />
          ) : (
            <Select
              label="Workflow *"
              value={String(form.workflow_id)}
              onChange={e => setForm(f => ({ ...f, workflow_id: Number(e.target.value) }))}
              options={wfOptions}
            />
          )}

          {/* ---- Trigger mode toggle ---- */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Trigger</label>
            <div className="flex rounded-xl border border-gray-200 overflow-hidden">
              {(['cron', 'interval'] as const).map(mode => (
                <button
                  key={mode}
                  onClick={() => setForm(f => ({ ...f, triggerMode: mode }))}
                  className={`flex-1 py-2 text-sm font-semibold transition-colors ${
                    form.triggerMode === mode
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  {mode === 'cron' ? 'Cron expression' : 'Interval (seconds)'}
                </button>
              ))}
            </div>
          </div>

          {form.triggerMode === 'cron' ? (
            <Input
              label="Cron Expression *"
              value={form.cron_expression}
              onChange={e => setForm(f => ({ ...f, cron_expression: e.target.value }))}
              placeholder="0 * * * *  (every hour)"
              helpText="Standard 5-field cron: minute hour day month weekday"
            />
          ) : (
            <Input
              label="Interval (seconds) *"
              type="number"
              value={form.interval_seconds}
              onChange={e => setForm(f => ({ ...f, interval_seconds: e.target.value }))}
              placeholder="3600"
              helpText="Minimum 1 second, maximum 1 year (31536000)"
            />
          )}

          <Input
            label="Timezone"
            value={form.timezone}
            onChange={e => setForm(f => ({ ...f, timezone: e.target.value }))}
            placeholder="UTC"
          />

          {/* ---- Date range ---- */}
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Start date (optional)"
              type="datetime-local"
              value={form.start_date}
              onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))}
              helpText="Schedule begins at this time"
            />
            <Input
              label="End date (optional)"
              type="datetime-local"
              value={form.end_date}
              onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))}
              helpText="Schedule stops after this time"
            />
          </div>

          {/* ---- Enabled toggle ---- */}
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <div
              onClick={() => setForm(f => ({ ...f, is_enabled: !f.is_enabled }))}
              className={`w-10 h-5 rounded-full transition-colors flex items-center px-0.5 ${form.is_enabled ? 'bg-indigo-600' : 'bg-gray-300'}`}
            >
              <div className={`w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_enabled ? 'translate-x-5' : ''}`} />
            </div>
            <span className="text-sm text-gray-700">{form.is_enabled ? 'Enabled' : 'Disabled'}</span>
          </label>

          {formError && (
            <p className="text-sm text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{formError}</p>
          )}

          <div className="flex gap-3 pt-2">
            <Button onClick={handleSave} loading={saving} className="flex-1">Save Schedule</Button>
            <Button variant="secondary" onClick={() => setModalOpen(false)} className="flex-1">Cancel</Button>
          </div>
        </div>
      </Modal>

    </div>
  )
}
