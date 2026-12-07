/**
 * WorkflowEditor — full-screen DAG editor.
 *
 * Two modes:
 *   NEW    /workflows/new       — inline name + description in header, creates on save
 *   EDIT   /workflows/:id/edit  — loads existing workflow, updates on save
 */
import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { workflowsApi } from '../api/workflows'
import { jobsApi } from '../api/jobs'
import { WorkflowBuilder } from '../components/WorkflowBuilder'
import { useFetchPermissions, useHasPermission } from '../hooks/usePermissions'
import type { Job, Workflow, WorkflowDefinition } from '../types'
import {
  ArrowLeft, Play, GitBranch, Loader2, CheckCircle2, AlertCircle, FlaskConical, X,
} from 'lucide-react'

export function WorkflowEditor() {
  useFetchPermissions()
  const canEdit = useHasPermission('workflows', 'edit')
  const { id } = useParams<{ id: string }>()
  const navigate  = useNavigate()
  const isNew     = !id || id === 'new'

  const [jobs, setJobs]           = useState<Job[]>([])
  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [loading, setLoading]     = useState(!isNew)
  const [running, setRunning]     = useState(false)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [testRunModal, setTestRunModal] = useState(false)
  const [testVarsText, setTestVarsText] = useState('{}')
  const [testRunning, setTestRunning] = useState(false)
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // For existing workflow
  const [definition, setDefinition] = useState<WorkflowDefinition | undefined>()
  const [workflowId, setWorkflowId] = useState<number | null>(null)

  // Name + description — editable in both modes
  const [name, setName]       = useState('')
  const [desc, setDesc]       = useState('')
  const [nameError, setNameError] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  // Load jobs (always) + existing workflow (edit mode)
  useEffect(() => {
    const tasks: Promise<unknown>[] = [
      jobsApi.list({ size: 200 }).then(j => setJobs(j.items)),
      workflowsApi.list({ size: 200 }).then(w => {
        // exclude the current workflow from the palette to avoid self-reference
        setWorkflows(w.items.filter(w => isNew || w.id !== Number(id)))
      }),
    ]
    if (!isNew && id) {
      tasks.push(
        workflowsApi.get(Number(id)).then(w => {
          setName(w.name)
          setDesc(w.description ?? '')
          setDefinition(w.definition)
          setWorkflowId(w.id)
        })
      )
    }
    Promise.all(tasks).finally(() => setLoading(false))
  }, [id, isNew])

  // Auto-focus name field when creating new
  useEffect(() => {
    if (isNew) setTimeout(() => nameRef.current?.focus(), 100)
  }, [isNew])

  // Escape → back
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') back()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const back = () =>
    isNew ? navigate('/workflows') : navigate(`/workflows/${id}`)

  const flash = (status: 'saved' | 'error') => {
    setSaveStatus(status)
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    savedTimerRef.current = setTimeout(() => setSaveStatus('idle'), 3000)
  }

  // ------------------------------------------------------------------ //
  // Save handler
  // ------------------------------------------------------------------ //
  const handleSave = async (def: WorkflowDefinition) => {
    if (!name.trim()) {
      setNameError(true)
      nameRef.current?.focus()
      return
    }
    setNameError(false)
    setSaveStatus('saving')
    try {
      if (isNew) {
        const created = await workflowsApi.create({
          name: name.trim(),
          description: desc.trim() || undefined,
          definition: def,
          is_active: true,
        })
        flash('saved')
        // Navigate to detail page of the newly created workflow
        setTimeout(() => navigate(`/workflows/${created.id}`), 600)
      } else {
        await workflowsApi.update(Number(id), {
          name: name.trim(),
          description: desc.trim() || undefined,
          definition: def,
        })
        setDefinition(def)
        flash('saved')
      }
    } catch {
      flash('error')
    }
  }

  const handleRun = async () => {
    if (!workflowId) return
    setRunning(true)
    try {
      await workflowsApi.run(workflowId)
      navigate(`/workflows/${workflowId}`)
    } finally {
      setRunning(false)
    }
  }

  const handleTestRun = async () => {
    if (!workflowId) return
    let vars: Record<string, unknown> = {}
    try { vars = JSON.parse(testVarsText) } catch { alert('Invalid JSON in test variables'); return }
    setTestRunning(true)
    try {
      await workflowsApi.testRun(workflowId, vars)
      setTestRunModal(false)
      navigate(`/workflows/${workflowId}`)
    } catch {
      alert('Test run failed')
    } finally {
      setTestRunning(false)
    }
  }

  // ------------------------------------------------------------------ //
  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
      </div>
    )
  }

  // ------------------------------------------------------------------ //
  return (
    <div className="fixed inset-0 flex flex-col bg-white overflow-hidden">

      {/* ============================================================== */}
      {/* Top bar                                                         */}
      {/* ============================================================== */}
      <header className="flex-shrink-0 flex items-center gap-3 px-4 h-16 bg-gradient-to-r from-slate-900 to-indigo-900 border-b border-indigo-800/40 shadow-sm z-10">

        {/* Back */}
        <button
          onClick={back}
          className="flex-shrink-0 flex items-center gap-1.5 text-sm text-indigo-300 hover:text-white transition-colors px-2 py-1.5 rounded-lg hover:bg-white/10"
          title="Back (Esc)"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline text-xs">Back</span>
        </button>

        <div className="flex-shrink-0 w-px h-6 bg-indigo-700/60" />

        {/* Icon */}
        <div className="flex-shrink-0 w-7 h-7 rounded-lg bg-indigo-600/50 flex items-center justify-center">
          <GitBranch className="w-4 h-4 text-indigo-200" />
        </div>

        {/* ---- Name + Description inline inputs ---- */}
        <div className="flex-1 flex flex-col justify-center min-w-0 gap-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <input
              ref={nameRef}
              type="text"
              placeholder={isNew ? 'Workflow name…' : 'Workflow name'}
              value={name}
              onChange={e => { setName(e.target.value); setNameError(false) }}
              className={`
                bg-transparent text-white text-sm font-semibold placeholder-indigo-400
                border-b outline-none focus:border-indigo-400 transition-colors
                min-w-[160px] max-w-[300px] truncate pb-0.5
                ${nameError ? 'border-rose-400 placeholder-rose-400' : 'border-indigo-700/60'}
              `}
              maxLength={120}
            />
            {nameError && (
              <span className="text-rose-400 text-[11px] flex items-center gap-1 flex-shrink-0">
                <AlertCircle className="w-3 h-3" /> Required
              </span>
            )}
          </div>
          <input
            type="text"
            placeholder="Description (optional)"
            value={desc}
            onChange={e => setDesc(e.target.value)}
            className="
              bg-transparent text-indigo-300 text-[11px] placeholder-indigo-500
              border-none outline-none max-w-[360px] truncate
            "
            maxLength={300}
          />
        </div>

        {/* ---- Status ---- */}
        {saveStatus === 'saving' && (
          <span className="flex-shrink-0 flex items-center gap-1.5 text-xs text-indigo-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…
          </span>
        )}
        {saveStatus === 'saved' && (
          <span className="flex-shrink-0 flex items-center gap-1.5 text-xs text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isNew ? 'Created!' : 'Saved'}
          </span>
        )}
        {saveStatus === 'error' && (
          <span className="flex-shrink-0 flex items-center gap-1.5 text-xs text-rose-400">
            <AlertCircle className="w-3.5 h-3.5" /> Failed
          </span>
        )}

        <div className="flex-shrink-0 w-px h-6 bg-indigo-700/60" />

        {/* ---- Actions ---- */}
        {!isNew && workflowId && (
          <>
            <button
              onClick={() => setTestRunModal(true)}
              className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
              title="Dry-run with test variables"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Test Run
            </button>
            <button
              onClick={handleRun}
              disabled={running}
              className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {running
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <Play className="w-3.5 h-3.5" />}
              Run
            </button>
          </>
        )}

        <button
          onClick={back}
          className="flex-shrink-0 px-3 py-1.5 rounded-lg border border-indigo-700 text-indigo-200 text-xs font-medium hover:bg-indigo-800 transition-colors"
        >
          {isNew ? 'Cancel' : 'Done'}
        </button>
      </header>

      {/* ============================================================== */}
      {/* Canvas                                                          */}
      {/* ============================================================== */}
      <div className="flex-1 overflow-hidden">
        <WorkflowBuilder
          jobs={jobs}
          workflows={workflows}
          initial={definition}
          onSave={handleSave}
          onRun={!isNew && workflowId ? handleRun : undefined}
          canSave={name.trim().length > 0 && canEdit}
          fullScreen
        />
      </div>

      {/* ============================================================== */}
      {/* Test Run Modal                                                  */}
      {/* ============================================================== */}
      {testRunModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/20" onClick={() => setTestRunModal(false)} />
          <div className="relative bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md mx-4 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-violet-600" />
                <h3 className="text-sm font-semibold text-slate-800">Test Run (Dry Run)</h3>
              </div>
              <button onClick={() => setTestRunModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">Inject test variables and simulate execution without running actual jobs.</p>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Test Variables (JSON)</label>
            <textarea
              value={testVarsText}
              onChange={e => setTestVarsText(e.target.value)}
              rows={8}
              className="w-full text-xs font-mono border border-slate-200 rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-violet-400/30 resize-none"
              placeholder='{"my_var": "value", "count": 5}'
            />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setTestRunModal(false)} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Cancel</button>
              <button
                onClick={handleTestRun}
                disabled={testRunning}
                className="text-xs px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold disabled:opacity-50 flex items-center gap-1"
              >
                {testRunning ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3" />}
                Run Test
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* Bottom hint                                                     */}
      {/* ============================================================== */}
      <div className="flex-shrink-0 flex items-center justify-between px-4 h-7 bg-slate-900 border-t border-slate-800">
        <span className="text-[11px] text-slate-500">
          {isNew ? 'New Workflow' : name} · {isNew ? 'Fill in the name above, then add jobs' : 'DAG Editor'}
        </span>
        <span className="text-[11px] text-slate-600">
          Press <kbd className="px-1 py-0.5 rounded bg-slate-700 text-slate-400 text-[10px] font-mono">Esc</kbd> to exit
        </span>
      </div>
    </div>
  )
}
