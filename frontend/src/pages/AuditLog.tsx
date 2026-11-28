import { useCallback, useEffect, useState } from 'react'
import { auditApi, type AuditLogEntry } from '../api/audit_logs'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Spinner } from '../components/ui/Spinner'
import { format } from 'date-fns'
import { RefreshCw, Shield, CheckCircle, XCircle, Info, Search } from 'lucide-react'

const ACTION_ICONS: Record<string, { icon: typeof CheckCircle; color: string }> = {
  'webhook.trigger': { icon: Shield,       color: 'text-indigo-500' },
  'job.create':      { icon: CheckCircle,  color: 'text-emerald-500' },
  'job.update':      { icon: Info,         color: 'text-blue-500' },
  'job.delete':      { icon: XCircle,      color: 'text-red-500' },
  'execution.start': { icon: CheckCircle,  color: 'text-emerald-500' },
  'execution.fail':  { icon: XCircle,      color: 'text-red-500' },
}

function ActionIcon({ action }: { action: string }) {
  const match = Object.entries(ACTION_ICONS).find(([k]) => action.includes(k.split('.')[1]))
  const { icon: Icon, color } = match?.[1] ?? { icon: Info, color: 'text-gray-400' }
  return <Icon className={`w-4 h-4 ${color} flex-shrink-0`} />
}

function ActionBadge({ action, status }: { action: string; status: string }) {
  const isOk = status === 'ok'
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold px-2 py-0.5 rounded-md ${
      isOk ? 'bg-gray-100 text-gray-700' : 'bg-red-50 text-red-600'
    }`}>
      {action}
    </span>
  )
}

const RESOURCE_TYPES = ['', 'job', 'execution', 'schedule', 'credential', 'variable', 'workflow']

export function AuditLog() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [resourceType, setResourceType] = useState('')
  const [expanded, setExpanded] = useState<number | null>(null)

  const load = useCallback(async (p = 1) => {
    setLoading(true)
    try {
      const res = await auditApi.list({
        page: p,
        page_size: 50,
        action: search || undefined,
        resource_type: resourceType || undefined,
      })
      setEntries(res.items)
      setTotal(res.total)
      setPage(p)
    } finally {
      setLoading(false)
    }
  }, [search, resourceType])

  useEffect(() => { load(1) }, [load])

  const totalPages = Math.ceil(total / 50)

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="Filter by action…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && load(1)}
          />
        </div>
        <select
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white"
          value={resourceType}
          onChange={e => setResourceType(e.target.value)}
        >
          <option value="">All resource types</option>
          {RESOURCE_TYPES.filter(Boolean).map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={() => load(1)}>
          Refresh
        </Button>
        <span className="text-sm text-gray-400 ml-auto">{total} events</span>
      </div>

      <Card padding={false}>
        {loading ? (
          <div className="flex justify-center py-16"><Spinner /></div>
        ) : entries.length === 0 ? (
          <div className="py-16 text-center">
            <Shield className="w-10 h-10 text-gray-200 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">No audit events yet.</p>
            <p className="text-gray-400 text-xs mt-1">Actions like job runs, webhook triggers, and API calls will appear here.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                {['', 'Time', 'Action', 'Resource', 'Actor', 'IP', 'Status'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map(e => (
                <>
                  <tr
                    key={e.id}
                    className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors"
                    onClick={() => setExpanded(expanded === e.id ? null : e.id)}
                  >
                    <td className="px-4 py-3"><ActionIcon action={e.action} /></td>
                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap font-mono text-xs">
                      {format(new Date(e.timestamp), 'MMM d HH:mm:ss')}
                    </td>
                    <td className="px-4 py-3"><ActionBadge action={e.action} status={e.status} /></td>
                    <td className="px-4 py-3">
                      {e.resource_type && (
                        <span className="text-gray-700">
                          <span className="text-gray-400 text-xs">{e.resource_type}/</span>
                          <span className="font-medium">{e.resource_name ?? e.resource_id ?? '—'}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-600 font-mono text-xs">{e.actor}</td>
                    <td className="px-4 py-3 text-gray-400 font-mono text-xs">{e.ip_address ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-semibold ${e.status === 'ok' ? 'text-emerald-600' : 'text-red-500'}`}>
                        {e.status}
                      </span>
                    </td>
                  </tr>
                  {expanded === e.id && e.details && (
                    <tr key={`${e.id}-details`} className="bg-gray-50 border-b border-gray-100">
                      <td colSpan={7} className="px-4 py-3">
                        <pre className="text-xs text-gray-600 font-mono bg-gray-100 rounded-lg p-3 overflow-auto max-h-40">
                          {JSON.stringify(e.details, null, 2)}
                        </pre>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
            <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page === 1} onClick={() => load(page - 1)}>Previous</Button>
              <Button variant="secondary" size="sm" disabled={page === totalPages} onClick={() => load(page + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
