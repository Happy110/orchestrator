import { useEffect, useState, useCallback } from 'react'
import { monitoringApi, type InfraMetrics } from '../api/monitoring'
import { Spinner } from '../components/ui/Spinner'
import { Button } from '../components/ui/Button'
import { RefreshCw, Cpu, HardDrive, Wifi, Activity, Server } from 'lucide-react'

type Level = 'good' | 'warn' | 'crit'

function level(pct: number): Level {
  if (pct < 60) return 'good'
  if (pct < 85) return 'warn'
  return 'crit'
}

const COLOR = {
  good: { bar: '#10b981', text: 'text-emerald-600', ring: 'ring-emerald-100', label: 'Good',    bg: 'bg-emerald-500' },
  warn: { bar: '#f59e0b', text: 'text-amber-500',   ring: 'ring-amber-100',   label: 'Moderate', bg: 'bg-amber-500'   },
  crit: { bar: '#ef4444', text: 'text-rose-600',    ring: 'ring-rose-100',    label: 'Critical', bg: 'bg-rose-500'    },
}

function ArcGauge({ pct, lv }: { pct: number; lv: Level }) {
  const r = 48, circ = Math.PI * r
  const offset = circ * (1 - Math.min(1, pct / 100))
  const c = COLOR[lv]
  return (
    <svg width="120" height="70" viewBox="0 0 120 70">
      <path d="M 8 66 A 52 52 0 0 1 112 66" fill="none" stroke="#e5e7eb" strokeWidth="10" strokeLinecap="round" />
      <path
        d="M 8 66 A 52 52 0 0 1 112 66"
        fill="none" stroke={c.bar} strokeWidth="10" strokeLinecap="round"
        strokeDasharray={circ} strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(.4,0,.2,1)' }}
      />
      <text x="60" y="60" textAnchor="middle" fontSize="17" fontWeight="700" fill="currentColor">{Math.round(pct)}%</text>
    </svg>
  )
}

function Bar({ value, total, color }: { value: number; total: number; color: string }) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0
  return (
    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  )
}

function MetricCard({
  icon: Icon, iconColor, title,
  pct, lv,
  rows,
}: {
  icon: React.ElementType; iconColor: string; title: string
  pct: number; lv: Level
  rows: { label: string; value: string; sub?: string; isAvail?: boolean }[]
}) {
  const c = COLOR[lv]
  return (
    <div className={`bg-white rounded-2xl border border-gray-200 shadow-sm ring-2 ${c.ring} overflow-hidden transition-all`}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <div className="flex items-center gap-2.5">
          <div className={`w-9 h-9 rounded-xl ${iconColor} flex items-center justify-center`}>
            <Icon className="w-4.5 h-4.5 text-white w-[18px] h-[18px]" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900">{title}</p>
            <span className={`text-xs font-medium ${c.text}`}>{c.label}</span>
          </div>
        </div>
        <ArcGauge pct={pct} lv={lv} />
      </div>

      {/* Stats */}
      <div className="px-5 pb-4 space-y-2.5 border-t border-gray-100 pt-3">
        {rows.map(r => (
          <div key={r.label}>
            <div className="flex justify-between items-baseline mb-1">
              <span className="text-xs text-gray-500">{r.label}</span>
              <span className={`text-sm font-bold ${r.isAvail ? 'text-emerald-600' : 'text-gray-800'}`}>{r.value}</span>
            </div>
            {r.sub && <p className="text-xs text-gray-400">{r.sub}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}

function HealthBanner({ score, label }: { score: number; label: string }) {
  const color = score >= 80 ? 'from-emerald-500 to-teal-600'
    : score >= 60 ? 'from-amber-400 to-orange-500'
    : 'from-rose-500 to-red-600'
  return (
    <div className={`bg-gradient-to-r ${color} rounded-2xl px-6 py-4 flex items-center gap-4 shadow-sm`}>
      <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center">
        <Server className="w-6 h-6 text-white" />
      </div>
      <div className="flex-1">
        <p className="text-white font-bold text-lg">System Health · {label}</p>
        <p className="text-white/70 text-sm">Health score {score} / 100 · auto-refresh every 5 s</p>
      </div>
      <div className="text-right">
        <p className="text-white/60 text-xs">Score</p>
        <p className="text-white font-black text-3xl leading-none">{score}</p>
      </div>
    </div>
  )
}

export function Monitoring() {
  const [metrics, setMetrics] = useState<InfraMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await monitoringApi.getMetrics()
      setMetrics(data)
      setLastRefresh(new Date())
      setError('')
    } catch {
      setError('Failed to load metrics — is the backend running?')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, 5000)
    return () => clearInterval(id)
  }, [load])

  if (loading) return <div className="flex justify-center pt-20"><Spinner /></div>
  if (error || !metrics) return <p className="text-center pt-20 text-red-500">{error || 'No data'}</p>
  if ('error' in metrics && metrics.error) return (
    <div className="p-6 bg-amber-50 border border-amber-200 rounded-2xl text-amber-800">
      <p className="font-semibold">psutil unavailable</p>
      <p className="text-sm mt-1">Run: <code className="bg-amber-100 px-1 rounded font-mono">pip install psutil</code></p>
    </div>
  )

  const memAvail = metrics.memory.available_gb ?? (metrics.memory.total_gb - metrics.memory.used_gb)
  const diskPct  = 'percent' in metrics.disk ? metrics.disk.percent : 0
  const diskUsed = 'used_gb' in metrics.disk ? metrics.disk.used_gb : 0
  const diskTotal= 'total_gb' in metrics.disk ? metrics.disk.total_gb : 0
  const diskFree = 'free_gb' in metrics.disk ? metrics.disk.free_gb : (diskTotal - diskUsed)
  const netSent  = 'bytes_sent_mb' in metrics.network ? metrics.network.bytes_sent_mb : 0
  const netRecv  = 'bytes_recv_mb' in metrics.network ? metrics.network.bytes_recv_mb : 0

  const scores = [metrics.cpu.percent, metrics.memory.percent, diskPct]
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length
  const healthScore = Math.max(0, Math.round(100 - avg * 0.75))
  const healthLabel = healthScore >= 80 ? 'Healthy' : healthScore >= 60 ? 'Moderate' : 'Critical'

  const cpuLv  = level(metrics.cpu.percent)
  const memLv  = level(metrics.memory.percent)
  const diskLv = level(diskPct)

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-gray-400">
          {lastRefresh ? `Updated ${lastRefresh.toLocaleTimeString()}` : 'Loading…'}
        </span>
        <Button variant="secondary" size="sm" icon={<RefreshCw className="w-4 h-4" />} onClick={load}>
          Refresh
        </Button>
      </div>

      <HealthBanner score={healthScore} label={healthLabel} />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* CPU */}
        <MetricCard
          icon={Cpu} iconColor="bg-indigo-500" title="CPU" pct={metrics.cpu.percent} lv={cpuLv}
          rows={[
            { label: 'Used', value: `${metrics.cpu.percent.toFixed(1)}%` },
            { label: 'Available', value: `${(100 - metrics.cpu.percent).toFixed(1)}%`, isAvail: true },
            { label: 'Cores', value: `${metrics.cpu.count_logical} logical / ${metrics.cpu.count_physical ?? '?'} physical` },
          ]}
        />

        {/* Memory */}
        <MetricCard
          icon={Activity} iconColor="bg-violet-500" title="Memory (RAM)" pct={metrics.memory.percent} lv={memLv}
          rows={[
            { label: 'Used', value: `${metrics.memory.used_gb.toFixed(1)} GB`, sub: `of ${metrics.memory.total_gb.toFixed(1)} GB total` },
            { label: 'Available', value: `${memAvail.toFixed(1)} GB`, isAvail: true },
          ]}
        />

        {/* Disk */}
        <MetricCard
          icon={HardDrive} iconColor="bg-blue-500" title="Disk (C:)" pct={diskPct} lv={diskLv}
          rows={[
            { label: 'Used', value: `${diskUsed.toFixed(1)} GB`, sub: `of ${diskTotal.toFixed(1)} GB total` },
            { label: 'Available', value: `${diskFree.toFixed(1)} GB`, isAvail: true },
          ]}
        />

        {/* Network */}
        <MetricCard
          icon={Wifi} iconColor="bg-teal-500" title="Network I/O" pct={0}
          lv="good"
          rows={[
            { label: '↑ Sent',     value: `${netSent.toFixed(1)} MB` },
            { label: '↓ Received', value: `${netRecv.toFixed(1)} MB`, isAvail: true },
            { label: 'Total',      value: `${(netSent + netRecv).toFixed(1)} MB` },
          ]}
        />
      </div>

      {/* Swap row (if exists) */}
      {metrics.swap.total_gb > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm px-5 py-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-gray-800">Swap Memory</p>
            <span className={`text-sm font-bold ${COLOR[level(metrics.swap.percent)].text}`}>
              {metrics.swap.percent.toFixed(1)}%
            </span>
          </div>
          <Bar value={metrics.swap.used_gb} total={metrics.swap.total_gb} color={COLOR[level(metrics.swap.percent)].bar} />
          <div className="flex justify-between text-xs mt-2">
            <span className="text-gray-500">{metrics.swap.used_gb.toFixed(1)} GB used</span>
            <span className="text-emerald-600 font-medium">{(metrics.swap.total_gb - metrics.swap.used_gb).toFixed(1)} GB free of {metrics.swap.total_gb.toFixed(1)} GB</span>
          </div>
        </div>
      )}
    </div>
  )
}
