import { useEffect, useRef, useState } from 'react'
import { executionsApi } from '../api/executions'
import { Spinner } from './ui/Spinner'

export function ExecutionLog({ executionId, autoRefresh = false }: { executionId: number; autoRefresh?: boolean }) {
  const [execution, setExecution] = useState<{ stdout?: string; stderr?: string; status?: string } | null>(null)
  const [tab, setTab] = useState<'stdout' | 'stderr'>('stdout')
  const [loading, setLoading] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)

  const fetchLogs = async () => {
    try {
      const data = await executionsApi.get(executionId)
      setExecution(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchLogs() }, [executionId])

  useEffect(() => {
    if (!autoRefresh || execution?.status !== 'running') return
    const interval = setInterval(fetchLogs, 2000)
    return () => clearInterval(interval)
  }, [autoRefresh, execution?.status])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [execution])

  if (loading) return <div className="flex justify-center py-8"><Spinner /></div>

  const content = tab === 'stdout' ? execution?.stdout : execution?.stderr
  return (
    <div className="flex flex-col h-full">
      <div className="flex gap-2 mb-3">
        {(['stdout', 'stderr'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="flex-1 bg-gray-900 rounded-xl p-4 font-mono text-xs text-green-400 overflow-auto min-h-[200px] max-h-[500px]">
        <pre className="whitespace-pre-wrap">{content || `(no ${tab})`}</pre>
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
