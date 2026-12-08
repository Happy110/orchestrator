/**
 * WorkflowEditor — full-screen pipeline editor.
 * Option A: Focused & Calm — clean top bar, no mode tabs.
 */
import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { workflowsApi } from '../api/workflows'
import { jobsApi } from '../api/jobs'
import { WorkflowBuilder } from '../components/WorkflowBuilder'
import { useFetchPermissions, useHasPermission } from '../hooks/usePermissions'
import type { Job, Workflow, WorkflowDefinition } from '../types'
import {
  ArrowLeft, Play, GitBranch, Loader2, CheckCircle2, AlertCircle, FlaskConical, X, Pencil,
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
  const [testRunning, setTestRunning]   = useState(false)
  const [testRunError, setTestRunError] = useState<string | null>(null)
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [definition, setDefinition] = useState<WorkflowDefinition | undefined>()
  const [workflowId, setWorkflowId] = useState<number | null>(null)

  const [name, setName]           = useState('')
  const [desc, setDesc]           = useState('')
  const [nameError, setNameError] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const tasks: Promise<unknown>[] = [
      jobsApi.list({ size: 200 }).then(j => setJobs(j.items)),
      workflowsApi.list({ size: 200 }).then(w => {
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

  useEffect(() => {
    if (isNew) { setEditingName(true); setTimeout(() => nameRef.current?.focus(), 100) }
  }, [isNew])

  const back = () => isNew ? navigate('/workflows') : navigate(`/workflows/${id}`)

  const flash = (status: 'saved' | 'error') => {
    setSaveStatus(status)
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    savedTimerRef.current = setTimeout(() => setSaveStatus('idle'), 3000)
  }

  const handleSave = async (def: WorkflowDefinition) => {
    if (!name.trim()) {
      setNameError(true)
      setEditingName(true)
      setTimeout(() => nameRef.current?.focus(), 50)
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
    setTestRunError(null)
    let vars: Record<string, unknown> = {}
    try { vars = JSON.parse(testVarsText) } catch {
      setTestRunError('Invalid JSON — check the syntax and try again.')
      return
    }
    setTestRunning(true)
    try {
      await workflowsApi.testRun(workflowId, vars)
      setTestRunModal(false)
      navigate(`/workflows/${workflowId}`)
    } catch {
      setTestRunError('Test run failed. Check the pipeline and try again.')
    } finally {
      setTestRunning(false)
    }
  }

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-gray-50 dark:bg-gray-950">
        <Loader2 className="w-8 h-8 text-indigo-600 dark:text-indigo-400 animate-spin" />
      </div>
    )
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-50 dark:bg-gray-950 overflow-hidden">

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <header className="flex-shrink-0 flex items-center gap-3 px-4 h-14 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 z-10">

        <button
          onClick={back}
          className="flex-shrink-0 flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors px-2 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800"
          title="Back (Esc)"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="flex-shrink-0 w-px h-5 bg-gray-200 dark:bg-gray-700" />

        {/* Pipeline name */}
        <div className="flex items-center gap-2 min-w-0 group/name">
          {editingName ? (
            <input
              ref={nameRef}
              type="text"
              value={name}
              onChange={e => { setName(e.target.value); setNameError(false) }}
              onBlur={() => { if (name.trim()) setEditingName(false) }}
              onKeyDown={e => {
                if (e.key === 'Enter' && name.trim()) setEditingName(false)
                if (e.key === 'Escape') { if (!isNew) setEditingName(false) }
              }}
              placeholder="Pipeline name…"
              className={`text-sm font-semibold bg-transparent border-b outline-none transition-colors min-w-[160px] max-w-[320px] pb-0.5
                text-gray-900 dark:text-gray-100 placeholder:text-gray-400
                ${nameError
                  ? 'border-red-500 dark:border-red-400'
                  : 'border-gray-200 dark:border-gray-700 focus:border-indigo-600 dark:focus:border-indigo-400'
                }`}
              maxLength={120}
              autoFocus
            />
          ) : (
            <button
              onClick={() => setEditingName(true)}
              className="flex items-center gap-1.5 max-w-[320px] text-left"
            >
              <span className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                {name || (isNew ? 'Untitled pipeline' : 'Pipeline')}
              </span>
              <Pencil className="w-3 h-3 text-gray-400 opacity-0 group-hover/name:opacity-100 transition-opacity flex-shrink-0" />
            </button>
          )}
          {nameError && (
            <span className="flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 flex-shrink-0">
              <AlertCircle className="w-3 h-3" /> Required
            </span>
          )}
        </div>

        {/* Save status */}
        <div className="flex-shrink-0 min-w-[88px]">
          {saveStatus === 'saving' && (
            <span className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="flex items-center gap-1.5 text-xs text-green-700 dark:text-green-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isNew ? 'Created!' : 'Autosaved ✓'}
            </span>
          )}
          {saveStatus === 'error' && (
            <span className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
              <AlertCircle className="w-3.5 h-3.5" /> Error saving
            </span>
          )}
        </div>

        {/* Right actions */}
        <div className="ml-auto flex items-center gap-2 flex-shrink-0">
          {!isNew && workflowId && (
            <button
              onClick={() => setTestRunModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              title="Dry-run with test variables"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Test
            </button>
          )}
          {!isNew && workflowId && (
            <button
              onClick={handleRun}
              disabled={running}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white text-xs font-semibold hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-colors disabled:opacity-40"
            >
              {running
                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                : <Play className="w-3.5 h-3.5" />}
              Run
            </button>
          )}
        </div>
      </header>

      {/* ── Canvas ──────────────────────────────────────────────────────── */}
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

      {/* ── Test Run Modal ──────────────────────────────────────────────── */}
      {testRunModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/20 dark:bg-black/40" onClick={() => { setTestRunModal(false); setTestRunError(null) }} />
          <div className="relative bg-white dark:bg-gray-900 rounded-xl shadow-2xl border border-gray-200 dark:border-gray-700 w-full max-w-md mx-4 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Test Run (Dry Run)</h3>
              </div>
              <button onClick={() => { setTestRunModal(false); setTestRunError(null) }} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">Inject test variables and simulate execution without running actual tasks.</p>
            <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 block mb-1">Test Variables (JSON)</label>
            <textarea
              value={testVarsText}
              onChange={e => { setTestVarsText(e.target.value); setTestRunError(null) }}
              rows={8}
              className="w-full text-xs font-mono border border-gray-200 dark:border-gray-700 rounded-lg p-3 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 resize-none"
              placeholder='{"my_var": "value", "count": 5}'
            />
            {testRunError && (
              <p className="text-xs text-red-600 dark:text-red-400 mt-2 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 flex-shrink-0" /> {testRunError}
              </p>
            )}
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => { setTestRunModal(false); setTestRunError(null) }}
                className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleTestRun}
                disabled={testRunning}
                className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 dark:bg-indigo-500 text-white font-semibold disabled:opacity-50 flex items-center gap-1 hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-colors"
              >
                {testRunning ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3" />}
                Run Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
