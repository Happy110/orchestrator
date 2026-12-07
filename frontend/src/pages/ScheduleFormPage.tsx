import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { schedulesApi } from '../api/schedules'
import { jobsApi } from '../api/jobs'
import { workflowsApi } from '../api/workflows'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Spinner } from '../components/ui/Spinner'
import type { Job, Workflow } from '../types'
import { ArrowLeft, Briefcase, GitBranch, Info } from 'lucide-react'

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
  targetType: 'job', job_id: 0, workflow_id: 0,
  cron_expression: '', interval_seconds: '',
  triggerMode: 'cron', timezone: 'UTC',
  start_date: '', end_date: '', is_enabled: true,
}

export function ScheduleFormPage() {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const [jobs, setJobs] = useState<Job[]>([])
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (isEdit) {
      Promise.all([
        schedulesApi.get(Number(id)),
        jobsApi.list({ size: 200 }),
        workflowsApi.list({ size: 200 }),
      ]).then(([s, j, w]) => {
        setJobs(j.items); setWorkflows(w.items)
        const targetType: TargetType = s.workflow_id ? 'workflow' : 'job'
        const triggerMode: 'cron' | 'interval' = s.cron_expression ? 'cron' : 'interval'
        setForm({
          targetType,
          job_id: s.job_id ?? 0,
          workflow_id: s.workflow_id ?? 0,
          cron_expression: s.cron_expression ?? '',
          interval_seconds: s.interval_seconds ? String(s.interval_seconds) : '',
          triggerMode,
          timezone: s.timezone ?? 'UTC',
          start_date: s.start_date ? s.start_date.replace('Z', '').slice(0, 16) : '',
          end_date: s.end_date ? s.end_date.replace('Z', '').slice(0, 16) : '',
          is_enabled: s.is_enabled,
        })
        setLoading(false)
      })
    } else {
      Promise.all([jobsApi.list({ size: 200 }), workflowsApi.list({ size: 200 })]).then(([j, w]) => {
        setJobs(j.items); setWorkflows(w.items); setLoading(false)
      })
    }
  }, [id, isEdit])

  const handleSave = async () => {
    setFormError('')
    if (form.targetType === 'job' && !form.job_id) return setFormError('Please select a job.')
    if (form.targetType === 'workflow' && !form.workflow_id) return setFormError('Please select a workflow.')
    if (form.triggerMode === 'cron' && !form.cron_expression.trim()) return setFormError('Please enter a cron expression.')
    if (form.triggerMode === 'interval') {
      const secs = Number(form.interval_seconds)
      if (!secs || secs < 1) return setFormError('Please enter a valid interval in seconds.')
    }
    const payload: Record<string, unknown> = { timezone: form.timezone || 'UTC', is_enabled: form.is_enabled }
    if (form.targetType === 'job') payload.job_id = form.job_id
    else payload.workflow_id = form.workflow_id
    if (form.triggerMode === 'cron') payload.cron_expression = form.cron_expression.trim()
    else payload.interval_seconds = Number(form.interval_seconds)
    if (form.start_date) payload.start_date = form.start_date
    if (form.end_date) payload.end_date = form.end_date
    setSaving(true)
    try {
      if (isEdit) {
        await schedulesApi.update(Number(id), payload as Parameters<typeof schedulesApi.update>[1])
      } else {
        await schedulesApi.create(payload as Parameters<typeof schedulesApi.create>[0])
      }
      navigate('/schedules')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setFormError(msg ?? 'Failed to save schedule.')
    } finally { setSaving(false) }
  }

  const jobOptions = [{ value: '0', label: 'Select a job…' }, ...jobs.map(j => ({ value: String(j.id), label: j.name }))]
  const wfOptions = [{ value: '0', label: 'Select a workflow…' }, ...workflows.map(w => ({ value: String(w.id), label: w.name }))]

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="max-w-[768px]">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-[#59636e] mb-4">
        <button onClick={() => navigate('/schedules')} className="hover:text-[#0969da] flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Schedules
        </button>
        <span>/</span>
        <span className="text-[#1f2328] font-semibold">{isEdit ? 'Edit schedule' : 'New schedule'}</span>
      </div>

      <div className="flex gap-6 items-start">
      <div className="flex-1 min-w-0 bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
        <div className="px-4 py-3 bg-[#f6f8fa] border-b border-[#d1d9e0]">
          <h2 className="text-sm font-semibold text-[#1f2328]">{isEdit ? 'Edit schedule' : 'Create a new schedule'}</h2>
          <p className="text-xs text-[#59636e] mt-0.5">Trigger a job or workflow automatically on a cron or interval.</p>
        </div>

        <div className="p-4 space-y-4">
          {/* Target type */}
          <div>
            <label className="block text-sm font-semibold text-[#1f2328] mb-1.5">Schedule type</label>
            <div className="flex border border-[#d1d9e0] rounded-md overflow-hidden w-fit">
              {(['job', 'workflow'] as TargetType[]).map(t => (
                <button key={t}
                  onClick={() => setForm(f => ({ ...f, targetType: t, job_id: 0, workflow_id: 0 }))}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold transition-colors ${
                    form.targetType === t
                      ? 'bg-[#0969da] text-white'
                      : 'bg-[#f6f8fa] text-[#25292e] hover:bg-[#eff2f5]'
                  } ${t === 'workflow' ? '' : 'border-r border-[#d1d9e0]'}`}
                >
                  {t === 'job' ? <Briefcase className="w-3.5 h-3.5" /> : <GitBranch className="w-3.5 h-3.5" />}
                  {t === 'job' ? 'Job' : 'Workflow'}
                </button>
              ))}
            </div>
          </div>

          {form.targetType === 'job'
            ? <Select label="Job" value={String(form.job_id)} onChange={e => setForm(f => ({ ...f, job_id: Number(e.target.value) }))} options={jobOptions} />
            : <Select label="Workflow" value={String(form.workflow_id)} onChange={e => setForm(f => ({ ...f, workflow_id: Number(e.target.value) }))} options={wfOptions} />
          }

          {/* Divider */}
          <div className="border-t border-[#d1d9e0]" />

          {/* Trigger mode */}
          <div>
            <label className="block text-sm font-semibold text-[#1f2328] mb-1.5">Trigger</label>
            <div className="flex border border-[#d1d9e0] rounded-md overflow-hidden w-fit">
              {(['cron', 'interval'] as const).map((mode, i) => (
                <button key={mode}
                  onClick={() => setForm(f => ({ ...f, triggerMode: mode }))}
                  className={`px-3 py-1.5 text-sm font-semibold transition-colors ${
                    form.triggerMode === mode
                      ? 'bg-[#0969da] text-white'
                      : 'bg-[#f6f8fa] text-[#25292e] hover:bg-[#eff2f5]'
                  } ${i === 0 ? 'border-r border-[#d1d9e0]' : ''}`}
                >
                  {mode === 'cron' ? 'Cron expression' : 'Interval'}
                </button>
              ))}
            </div>
          </div>

          {form.triggerMode === 'cron'
            ? <Input label="Cron expression" value={form.cron_expression} onChange={e => setForm(f => ({ ...f, cron_expression: e.target.value }))} placeholder="0 9 * * 1-5" helpText="Standard 5-field cron: minute hour day month weekday" />
            : <Input label="Interval (seconds)" type="number" value={form.interval_seconds} onChange={e => setForm(f => ({ ...f, interval_seconds: e.target.value }))} placeholder="3600" helpText="Minimum 1 second" />
          }

          <Input label="Timezone" value={form.timezone} onChange={e => setForm(f => ({ ...f, timezone: e.target.value }))} placeholder="UTC" />

          <div className="grid grid-cols-2 gap-4">
            <Input label="Start date (optional)" type="datetime-local" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} />
            <Input label="End date (optional)" type="datetime-local" value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} />
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <div onClick={() => setForm(f => ({ ...f, is_enabled: !f.is_enabled }))}
              className={`relative w-9 h-5 rounded-full transition-colors ${form.is_enabled ? 'bg-[#1f883d]' : 'bg-[#818b98]'}`}>
              <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${form.is_enabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
            </div>
            <span className="text-sm text-[#1f2328]">Enable schedule immediately</span>
          </label>

          {formError && (
            <div className="px-3 py-2 rounded-md border border-[#ff818266] bg-[#ffebe9] text-sm text-[#a40e26]">
              {formError}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-4 py-3 bg-[#f6f8fa] border-t border-[#d1d9e0] flex justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate('/schedules')}>Cancel</Button>
          <Button onClick={handleSave} loading={saving}>{isEdit ? 'Save changes' : 'Create schedule'}</Button>
        </div>
      </div>

        {/* Right help panel */}
        <div className="w-72 flex-shrink-0 space-y-3">
          <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
            <div className="px-3 py-2.5 bg-[#f6f8fa] border-b border-[#d1d9e0] flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#59636e]" />
              <span className="text-xs font-semibold text-[#1f2328]">Cron examples</span>
            </div>
            <div className="p-3 space-y-2">
              {[
                ['0 9 * * 1-5', 'Weekdays at 9am'],
                ['0 0 * * *', 'Every day at midnight'],
                ['*/15 * * * *', 'Every 15 minutes'],
                ['0 0 1 * *', 'First of each month'],
                ['0 12 * * 0', 'Sundays at noon'],
              ].map(([expr, label]) => (
                <div key={expr} className="flex items-center justify-between gap-2">
                  <code className="text-xs bg-[#f6f8fa] border border-[#d1d9e0] px-1.5 py-0.5 rounded text-[#1f2328] font-mono">{expr}</code>
                  <span className="text-xs text-[#59636e]">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
            <div className="px-3 py-2.5 bg-[#f6f8fa] border-b border-[#d1d9e0]">
              <span className="text-xs font-semibold text-[#1f2328]">Tips</span>
            </div>
            <div className="p-3 space-y-2 text-xs text-[#59636e] leading-relaxed">
              <p>Cron uses 5 fields: <strong className="text-[#1f2328]">minute hour day month weekday</strong>. Use <code className="bg-[#f6f8fa] border border-[#d1d9e0] px-1 rounded">*</code> for "every".</p>
              <p>Interval mode runs every N seconds from when the schedule is first triggered, not at wall-clock times.</p>
              <p>Disabled schedules can be re-enabled at any time from the Schedules list.</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
