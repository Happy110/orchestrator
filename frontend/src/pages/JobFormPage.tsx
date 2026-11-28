import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { jobsApi } from '../api/jobs'
import { JobForm } from '../components/JobForm'
import { Spinner } from '../components/ui/Spinner'
import { ArrowLeft, Terminal, FileText, Info } from 'lucide-react'
import type { Job } from '../types'

const jobTypeHelp = [
  { icon: Terminal, label: 'Command', desc: 'Run a shell command inline, e.g. echo hello or python -m script' },
  { icon: FileText, label: 'Shell / Python / PowerShell', desc: 'Point to a script file on disk — the runner executes it directly' },
]

export function JobFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = Boolean(id)
  const [job, setJob] = useState<Job | null>(null)
  const [loading, setLoading] = useState(isEdit)

  useEffect(() => {
    if (!isEdit) return
    jobsApi.get(Number(id)).then(j => { setJob(j); setLoading(false) })
  }, [id, isEdit])

  const handleSubmit = async (data: Partial<Job>) => {
    if (isEdit && job) {
      await jobsApi.update(job.id, data)
      navigate(`/jobs/${job.id}`)
    } else {
      const created = await jobsApi.create(data)
      navigate(`/jobs/${created.id}`)
    }
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div>
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-[#59636e] mb-4">
        <button onClick={() => navigate('/jobs')} className="hover:text-[#0969da] flex items-center gap-1.5">
          <ArrowLeft className="w-3.5 h-3.5" />Jobs
        </button>
        <span className="text-[#d1d9e0]">/</span>
        <span className="text-[#1f2328] font-semibold">{isEdit ? job?.name : 'New job'}</span>
      </div>

      {/* Two-column layout */}
      <div className="flex gap-6 items-start">

        {/* ── Left: form panel ── */}
        <div className="flex-1 min-w-0 bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
          <div className="px-4 py-3 bg-[#f6f8fa] border-b border-[#d1d9e0]">
            <h2 className="text-sm font-semibold text-[#1f2328]">
              {isEdit ? 'Edit job' : 'Create a new job'}
            </h2>
            <p className="text-xs text-[#59636e] mt-0.5">
              {isEdit ? 'Update the job configuration.' : 'Configure a command, script, or scheduled task.'}
            </p>
          </div>
          <div className="p-4">
            <JobForm
              initial={job ?? undefined}
              onSubmit={handleSubmit}
              onCancel={() => navigate(isEdit && job ? `/jobs/${job.id}` : '/jobs')}
            />
          </div>
        </div>

        {/* ── Right: help panel ── */}
        <div className="w-72 flex-shrink-0 space-y-3">
          <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
            <div className="px-3 py-2.5 bg-[#f6f8fa] border-b border-[#d1d9e0] flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#59636e]" />
              <span className="text-xs font-semibold text-[#1f2328]">Job types</span>
            </div>
            <div className="p-3 space-y-3">
              {jobTypeHelp.map(({ icon: Icon, label, desc }) => (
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
              <span className="text-xs font-semibold text-[#1f2328]">Tips</span>
            </div>
            <div className="p-3 space-y-2 text-xs text-[#59636e] leading-relaxed">
              <p>Use <code className="bg-[#f6f8fa] border border-[#d1d9e0] px-1 rounded text-[#1f2328]">{'{{VAR}}'}</code> syntax to inject environment variables into your command at runtime.</p>
              <p>Set <strong className="text-[#1f2328]">Max Retries</strong> &gt; 0 to automatically retry on failure with the configured delay between attempts.</p>
              <p>Jobs set to <strong className="text-[#1f2328]">Inactive</strong> won't be triggered by schedules but can still be run manually.</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
