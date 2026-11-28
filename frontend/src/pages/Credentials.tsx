import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { credentialsApi, type Credential } from '../api/credentials'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Spinner } from '../components/ui/Spinner'
import { Plus, Trash2, Edit, Eye, EyeOff, Copy, Check, Info, ChevronDown, ChevronUp } from 'lucide-react'

const typeColorMap: Record<string, 'indigo' | 'blue' | 'green' | 'yellow' | 'red' | 'purple'> = {
  password: 'red',
  api_key: 'blue',
  token: 'green',
  ssh_key: 'purple',
  certificate: 'yellow',
  other: 'indigo',
  username_password: 'blue',
  jdbc: 'green',
  database: 'indigo',
  aws: 'yellow',
}

interface RevealState {
  id: number
  value: string
  expiry: number
}

export function Credentials() {
  const navigate = useNavigate()
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [revealed, setRevealed] = useState<RevealState | null>(null)
  const [copied, setCopied] = useState(false)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)

  const fetchCreds = useCallback(async () => {
    setLoading(true)
    try {
      const data = await credentialsApi.list({ search: search || undefined })
      setCredentials(data)
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => { fetchCreds() }, [fetchCreds])

  // Auto-hide revealed value after 10s
  useEffect(() => {
    if (!revealed) return
    const remaining = revealed.expiry - Date.now()
    if (remaining <= 0) { setRevealed(null); return }
    const t = setTimeout(() => setRevealed(null), remaining)
    return () => clearTimeout(t)
  }, [revealed])

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this credential?')) return
    await credentialsApi.delete(id)
    fetchCreds()
  }

  const handleReveal = async (id: number) => {
    if (revealed?.id === id) { setRevealed(null); return }
    try {
      const data = await credentialsApi.reveal(id)
      setRevealed({ id, value: data.value, expiry: Date.now() + 10000 })
    } catch {
      alert('Failed to reveal credential')
    }
  }

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      alert('Copy failed')
    }
  }

  const toggleSelect = (id: number) => {
    setSelected(s => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  }

  const handleBulkDelete = async () => {
    if (selected.size === 0) return
    if (!confirm(`Delete ${selected.size} credential(s)?`)) return
    setBulkDeleting(true)
    try {
      await credentialsApi.bulkDelete(Array.from(selected))
      setSelected(new Set())
      fetchCreds()
    } finally {
      setBulkDeleting(false)
    }
  }

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <input
          className="flex-1 max-w-xs rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Search credentials..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {selected.size > 0 && (
          <Button
            variant="danger"
            size="sm"
            onClick={handleBulkDelete}
            loading={bulkDeleting}
          >
            Delete {selected.size} selected
          </Button>
        )}
        <Button icon={<Plus className="w-4 h-4" />} onClick={() => navigate('/credentials/new')} className="ml-auto">
          New Credential
        </Button>
      </div>

      <Card padding={false}>
        {credentials.length === 0 ? (
          <p className="text-center py-12 text-gray-500">No credentials yet. Add secrets to the vault.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-4 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={selected.size === credentials.length}
                    onChange={e => setSelected(e.target.checked ? new Set(credentials.map(c => c.id)) : new Set())}
                    className="rounded"
                  />
                </th>
                {['Name', 'Service', 'Type', 'Username', 'Value', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {credentials.map(c => (
                <tr key={c.id} className="border-b border-gray-100">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selected.has(c.id)}
                      onChange={() => toggleSelect(c.id)}
                      className="rounded"
                    />
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900">{c.name}</td>
                  <td className="px-4 py-3 text-gray-600">{c.service}</td>
                  <td className="px-4 py-3">
                    <Badge color={typeColorMap[c.cred_type] ?? 'indigo'}>{c.cred_type}</Badge>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{c.username || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    <div className="flex items-center gap-1">
                      {revealed?.id === c.id ? (
                        <>
                          <span className="text-gray-900 max-w-[180px] truncate">{revealed.value}</span>
                          <button onClick={() => handleCopy(revealed.value)} className="text-gray-400 hover:text-gray-600 flex-shrink-0" title="Copy">
                            {copied ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                          </button>
                          <button onClick={() => setRevealed(null)} className="text-gray-400 hover:text-gray-600 flex-shrink-0">
                            <EyeOff className="w-3 h-3" />
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-gray-400">••••••••</span>
                          <button onClick={() => handleReveal(c.id)} className="text-gray-400 hover:text-gray-600 flex-shrink-0" title="Reveal (10s)">
                            <Eye className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => navigate(`/credentials/${c.id}/edit`)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" title="Edit">
                        <Edit className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" title="Delete">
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

      {/* Usage guide */}
      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden shadow-sm">
        <button
          onClick={() => setGuideOpen(o => !o)}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Info className="w-4 h-4 text-indigo-500" />
            How to use credentials in jobs &amp; schedules
          </div>
          {guideOpen ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
        </button>

        {guideOpen && (
          <div className="border-t border-gray-100 px-5 py-5 space-y-5 text-sm text-gray-700">
            <p>
              Reference any saved credential inside a job command using the{' '}
              <code className="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-mono text-xs">${'{'}CRED:name{'}'}</code>{' '}
              syntax, where <strong>name</strong> is the credential's <em>Name</em> field (not Service).
              The orchestrator resolves and injects the decrypted value at runtime — the secret never appears in logs.
            </p>

            {/* Username / Password */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Username / Password</p>
              <pre className="bg-gray-900 text-green-400 text-xs rounded-lg p-3 overflow-x-auto leading-5">{`# Credential name: "my-service-login"  (username: admin, value: s3cr3t)
curl -u \${CRED:my-service-login} https://api.example.com/data
# expands to: curl -u admin:s3cr3t https://api.example.com/data`}</pre>
            </div>

            {/* JDBC */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">JDBC Connection</p>
              <pre className="bg-gray-900 text-green-400 text-xs rounded-lg p-3 overflow-x-auto leading-5">{`# Credential name: "prod-db"  (value: jdbc:postgresql://host:5432/mydb?user=app&password=pass)
java -cp app.jar com.example.Main "\${CRED:prod-db}"`}</pre>
            </div>

            {/* AWS */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">AWS Credentials</p>
              <pre className="bg-gray-900 text-green-400 text-xs rounded-lg p-3 overflow-x-auto leading-5">{`# Store AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY as separate credentials
AWS_ACCESS_KEY_ID=\${CRED:aws-key-id} AWS_SECRET_ACCESS_KEY=\${CRED:aws-secret} aws s3 ls`}</pre>
            </div>

            {/* API Key */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">API Key / Token</p>
              <pre className="bg-gray-900 text-green-400 text-xs rounded-lg p-3 overflow-x-auto leading-5">{`# Credential name: "github-token"
curl -H "Authorization: Bearer \${CRED:github-token}" https://api.github.com/user`}</pre>
            </div>

            <p className="text-xs text-gray-400 border-t border-gray-100 pt-3">
              Credentials are encrypted at rest using AES-128 (Fernet). They are decrypted only at job execution time and are never stored in logs or execution history.
            </p>
          </div>
        )}
      </div>

    </div>
  )
}
