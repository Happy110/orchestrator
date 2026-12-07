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
  Pencil, Monitor, Film, Radio,
} from 'lucide-react'

type EditorMode = 'design' | 'simulate' | 'live' | 'replay'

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
  const [testRunError, setTestRunError] = useState<string | null>(null)
  const [mode, setMode] = useState<EditorMode>('design')
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // For existing workflow
  const [definition, setDefinition] = useState<WorkflowDefinition | undefined>()
  const [workflowId, setWorkflowId] = useState<number | null>(null)

  // Name + description — editable in both modes
  const [name, setName]       = useState('')
  const [desc, setDesc]       = useState('')
  const [nameError, setNameError] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)

  // Load jobs (always) + existing workflow (edit mode)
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

  // Auto-focus name field when creating new
  useEffect(() => {
    if (isNew) { setEditingName(true); setTimeout(() => nameRef.current?.focus(), 100) }
  }, [isNew])

  const back = () =>
    isNew ? navigate('/workflows') : navigate(`/workflows/${id}`)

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
      setTestRunError('Test run failed. Check the workflow and try again.')
    } finally {
      setTestRunning(false)
    }
  }

  const MODES: { id: EditorMode; label: string; icon: React.ElementType; tip: string }[] = [
    { id: 'design',   label: 'Design',   icon: GitBranch, tip: 'Edit the workflow' },
    { id: 'simulate', label: 'Simulate', icon: FlaskConical, tip: 'Coming soon' },
    { id: 'live',     label: 'Live',     icon: Monitor,   tip: 'Coming soon' },
    { id: 'replay',   label: 'Replay',   icon: Film,      tip: 'Coming soon' },
  ]

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#F5F7FB] dark:bg-[#070A12]">
        <Loader2 className="w-8 h-8 text-[#0F6E66] dark:text-[#5EEAD4] animate-spin" />
      </div>
    )
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-[#F5F7FB] dark:bg-[#070A12] overflow-hidden">

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <header className="flex-shrink-0 flex items-center gap-3 px-4 h-14 bg-white dark:bg-[#0E1422] border-b border-[#D5DCEA] dark:border-[#25304A] z-10">

        {/* Back */}
        <button
          onClick={back}
          className="flex-shrink-0 flex items-center gap-1.5 text-sm text-[#47536B] dark:text-[#9AA8C7] hover:text-[#0F1729] dark:hover:text-[#EAF0FF] transition-colors px-2 py-1.5 rounded-[8px] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30]"
          title="Back (Esc)"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="flex-shrink-0 w-px h-5 bg-[#D5DCEA] dark:bg-[#25304A]" />

        {/* Name — click to edit */}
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
              placeholder="Workflow name…"
              className={`text-sm font-semibold bg-transparent border-b outline-none transition-colors min-w-[160px] max-w-[300px] pb-0.5
                text-[#0F1729] dark:text-[#EAF0FF] placeholder:text-[#9AA8C7]
                ${nameError
                  ? 'border-[#B81C34] dark:border-[#FF6B7A]'
                  : 'border-[#D5DCEA] dark:border-[#5A6888] focus:border-[#0F6E66] dark:focus:border-[#5EEAD4]'
                }`}
              maxLength={120}
              autoFocus
            />
          ) : (
            <button
              onClick={() => setEditingName(true)}
              className="flex items-center gap-1.5 max-w-[300px] text-left"
            >
              <span className="text-sm font-semibold text-[#0F1729] dark:text-[#EAF0FF] truncate">
                {name || (isNew ? 'Untitled workflow' : 'Workflow')}
              </span>
              <Pencil className="w-3 h-3 text-[#9AA8C7] opacity-0 group-hover/name:opacity-100 transition-opacity flex-shrink-0" />
            </button>
          )}
          {nameError && (
            <span className="flex items-center gap-1 text-[11px] text-[#B81C34] dark:text-[#FF6B7A] flex-shrink-0">
              <AlertCircle className="w-3 h-3" /> Required
            </span>
          )}
        </div>

        {/* Save status */}
        <div className="flex-shrink-0 min-w-[80px]">
          {saveStatus === 'saving' && (
            <span className="flex items-center gap-1.5 text-xs text-[#47536B] dark:text-[#9AA8C7]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="flex items-center gap-1.5 text-xs text-[#166F38] dark:text-[#4ADE80]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isNew ? 'Created!' : 'Draft saved'}
            </span>
          )}
          {saveStatus === 'error' && (
            <span className="flex items-center gap-1.5 text-xs text-[#B81C34] dark:text-[#FF6B7A]">
              <AlertCircle className="w-3.5 h-3.5" /> Error saving
            </span>
          )}
        </div>

        {/* Mode tabs */}
        <div className="flex items-center gap-0.5 bg-[#EDF1F8] dark:bg-[#151D30] rounded-[8px] p-0.5 flex-shrink-0">
          {MODES.map(m => {
            const Icon = m.icon
            const isActive = mode === m.id
            const isComingSoon = m.id !== 'design'
            return (
              <button
                key={m.id}
                onClick={() => !isComingSoon && setMode(m.id)}
                title={isComingSoon ? 'Coming soon' : m.tip}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-xs font-medium transition-colors
                  ${isActive
                    ? 'bg-white dark:bg-[#0E1422] text-[#0F1729] dark:text-[#EAF0FF] shadow-sm'
                    : isComingSoon
                      ? 'text-[#9AA8C7] cursor-not-allowed'
                      : 'text-[#47536B] dark:text-[#9AA8C7] hover:text-[#0F1729] dark:hover:text-[#EAF0FF]'
                  }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            )
          })}
        </div>

        {/* Right actions */}
        <div className="ml-auto flex items-center gap-2 flex-shrink-0">
          {!isNew && workflowId && (
            <button
              onClick={() => setTestRunModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#D5DCEA] dark:border-[#5A6888] text-xs font-medium text-[#47536B] dark:text-[#9AA8C7] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors"
              title="Dry-run with test variables"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Test Run
            </button>
          )}
          {!isNew && workflowId && (
            <button
              onClick={handleRun}
              disabled={running}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-40"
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
          <div className="relative bg-white dark:bg-[#0E1422] rounded-[14px] shadow-2xl border border-[#D5DCEA] dark:border-[#25304A] w-full max-w-md mx-4 p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#0F6E66] dark:text-[#5EEAD4]" />
                <h3 className="text-sm font-semibold text-[#0F1729] dark:text-[#EAF0FF]">Test Run (Dry Run)</h3>
              </div>
              <button onClick={() => { setTestRunModal(false); setTestRunError(null) }} className="text-[#9AA8C7] hover:text-[#47536B] dark:hover:text-[#EAF0FF] transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#47536B] dark:text-[#9AA8C7] mb-3">Inject test variables and simulate execution without running actual jobs.</p>
            <label className="text-xs font-semibold text-[#0F1729] dark:text-[#EAF0FF] block mb-1">Test Variables (JSON)</label>
            <textarea
              value={testVarsText}
              onChange={e => { setTestVarsText(e.target.value); setTestRunError(null) }}
              rows={8}
              className="w-full text-xs font-mono border border-[#D5DCEA] dark:border-[#5A6888] rounded-[8px] p-3 bg-white dark:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30 dark:focus:ring-[#5EEAD4]/30 resize-none"
              placeholder='{"my_var": "value", "count": 5}'
            />
            {testRunError && (
              <p className="text-xs text-[#B81C34] dark:text-[#FF6B7A] mt-2 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 flex-shrink-0" /> {testRunError}
              </p>
            )}
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => { setTestRunModal(false); setTestRunError(null) }}
                className="text-xs px-3 py-1.5 rounded-[8px] border border-[#D5DCEA] dark:border-[#5A6888] text-[#47536B] dark:text-[#9AA8C7] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleTestRun}
                disabled={testRunning}
                className="text-xs px-3 py-1.5 rounded-[8px] bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] font-semibold disabled:opacity-50 flex items-center gap-1 hover:opacity-90 transition-opacity"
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
