import { useState } from 'react'
import { Monitoring } from './Monitoring'
import { AuditLog } from './AuditLog'
import { useAppStore, type Theme } from '../store'
import client from '../api/client'
import {
  Sun, Moon, Monitor, Activity, Bell, Info, Sliders,
  Check, ChevronRight, Globe, RefreshCw, Database, Trash2, AlertTriangle,
  Shield,
} from 'lucide-react'

type Tab = 'appearance' | 'health' | 'general' | 'notifications' | 'audit' | 'about'

const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'appearance',    label: 'Appearance',   icon: Sun      },
  { id: 'health',       label: 'System Health', icon: Activity },
  { id: 'general',      label: 'General',       icon: Sliders  },
  { id: 'notifications',label: 'Notifications', icon: Bell     },
  { id: 'audit',        label: 'Audit Log',     icon: Shield   },
  { id: 'about',        label: 'About',         icon: Info     },
]

const TIMEZONES = [
  { label: 'Local browser time', value: 'local' },
  { label: 'UTC (Coordinated Universal Time)', value: 'UTC' },
  // Americas
  { label: 'America/New_York (EST/EDT)',         value: 'America/New_York' },
  { label: 'America/Chicago (CST/CDT)',          value: 'America/Chicago' },
  { label: 'America/Denver (MST/MDT)',           value: 'America/Denver' },
  { label: 'America/Los_Angeles (PST/PDT)',      value: 'America/Los_Angeles' },
  { label: 'America/Anchorage (AKST)',           value: 'America/Anchorage' },
  { label: 'America/Honolulu (HST)',             value: 'America/Honolulu' },
  { label: 'America/Toronto',                   value: 'America/Toronto' },
  { label: 'America/Vancouver',                 value: 'America/Vancouver' },
  { label: 'America/Sao_Paulo (BRT)',            value: 'America/Sao_Paulo' },
  { label: 'America/Buenos_Aires (ART)',         value: 'America/Argentina/Buenos_Aires' },
  { label: 'America/Mexico_City (CST)',          value: 'America/Mexico_City' },
  // Europe
  { label: 'Europe/London (GMT/BST)',            value: 'Europe/London' },
  { label: 'Europe/Paris (CET/CEST)',            value: 'Europe/Paris' },
  { label: 'Europe/Berlin (CET/CEST)',           value: 'Europe/Berlin' },
  { label: 'Europe/Amsterdam',                  value: 'Europe/Amsterdam' },
  { label: 'Europe/Madrid',                     value: 'Europe/Madrid' },
  { label: 'Europe/Rome',                       value: 'Europe/Rome' },
  { label: 'Europe/Zurich',                     value: 'Europe/Zurich' },
  { label: 'Europe/Stockholm',                  value: 'Europe/Stockholm' },
  { label: 'Europe/Helsinki',                   value: 'Europe/Helsinki' },
  { label: 'Europe/Moscow (MSK)',                value: 'Europe/Moscow' },
  { label: 'Europe/Istanbul (TRT)',              value: 'Europe/Istanbul' },
  // Asia
  { label: 'Asia/Dubai (GST)',                   value: 'Asia/Dubai' },
  { label: 'Asia/Kolkata (IST)',                 value: 'Asia/Kolkata' },
  { label: 'Asia/Dhaka (BST)',                   value: 'Asia/Dhaka' },
  { label: 'Asia/Bangkok (ICT)',                 value: 'Asia/Bangkok' },
  { label: 'Asia/Singapore (SGT)',               value: 'Asia/Singapore' },
  { label: 'Asia/Shanghai (CST)',                value: 'Asia/Shanghai' },
  { label: 'Asia/Hong_Kong',                    value: 'Asia/Hong_Kong' },
  { label: 'Asia/Tokyo (JST)',                   value: 'Asia/Tokyo' },
  { label: 'Asia/Seoul (KST)',                   value: 'Asia/Seoul' },
  { label: 'Asia/Karachi (PKT)',                 value: 'Asia/Karachi' },
  { label: 'Asia/Tashkent (UZT)',                value: 'Asia/Tashkent' },
  // Africa / Middle East
  { label: 'Africa/Cairo (EET)',                 value: 'Africa/Cairo' },
  { label: 'Africa/Nairobi (EAT)',               value: 'Africa/Nairobi' },
  { label: 'Africa/Johannesburg (SAST)',         value: 'Africa/Johannesburg' },
  { label: 'Africa/Lagos (WAT)',                 value: 'Africa/Lagos' },
  // Pacific / Oceania
  { label: 'Australia/Sydney (AEST/AEDT)',       value: 'Australia/Sydney' },
  { label: 'Australia/Melbourne',               value: 'Australia/Melbourne' },
  { label: 'Australia/Perth (AWST)',             value: 'Australia/Perth' },
  { label: 'Pacific/Auckland (NZST)',            value: 'Pacific/Auckland' },
  { label: 'Pacific/Fiji',                      value: 'Pacific/Fiji' },
]

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0969da] ${checked ? 'bg-[#0969da]' : 'bg-[#d1d9e0]'}`}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

function SettingRow({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-3.5 border-b border-[#d1d9e0] last:border-0">
      <div className="pr-4">
        <p className="text-sm font-medium text-[#1f2328]">{label}</p>
        {description && <p className="text-xs text-[#59636e] mt-0.5 max-w-sm leading-relaxed">{description}</p>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#d1d9e0] bg-[#f6f8fa]">
        <h3 className="text-xs font-semibold text-[#59636e] uppercase tracking-wider">{title}</h3>
      </div>
      <div className="px-4">{children}</div>
    </div>
  )
}

function SaveButton({ onClick, saved }: { onClick: () => void; saved: boolean }) {
  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={onClick}
        className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-semibold transition-all border ${
          saved
            ? 'bg-[#dafbe1] text-[#1f883d] border-[#1f883d]/30'
            : 'bg-[#0969da] hover:bg-[#0550ae] text-white border-transparent'
        }`}
      >
        {saved ? <><Check className="w-4 h-4" /> Saved!</> : <><RefreshCw className="w-4 h-4" /> Save changes</>}
      </button>
    </div>
  )
}

function useSave() {
  const [saved, setSaved] = useState(false)
  const save = (cb?: () => void) => { cb?.(); setSaved(true); setTimeout(() => setSaved(false), 2200) }
  return { saved, save }
}

function tzPreview(tz: string) {
  if (tz === 'local') return new Date().toLocaleTimeString()
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(new Date())
  } catch { return '' }
}


export function Settings() {
  const [tab, setTab] = useState<Tab>('appearance')

  const theme          = useAppStore(s => s.theme)
  const setTheme       = useAppStore(s => s.setTheme)
  const compactSidebar = useAppStore(s => s.compactSidebar)
  const setCompact     = useAppStore(s => s.setCompactSidebar)

  const [refreshInterval, setRefreshInterval] = useState(localStorage.getItem('refreshInterval') ?? '15')
  const [timezone, setTimezone]               = useState(localStorage.getItem('timezone') ?? 'local')
  const [dateFormat, setDateFormat]           = useState(localStorage.getItem('dateFormat') ?? 'MMM d, HH:mm')
  const [logRetention, setLogRetention]       = useState(localStorage.getItem('logRetention') ?? '30')
  const [animations, setAnimations]           = useState(localStorage.getItem('animations') !== 'false')

  const [notifySuccess,  setNotifySuccess]  = useState(localStorage.getItem('notifySuccess')  !== 'false')
  const [notifyFailed,   setNotifyFailed]   = useState(localStorage.getItem('notifyFailed')   !== 'false')
  const [notifySchedule, setNotifySchedule] = useState(localStorage.getItem('notifySchedule') !== 'false')
  const [notifyWorkflow, setNotifyWorkflow] = useState(localStorage.getItem('notifyWorkflow') !== 'false')

  const [purging, setPurging]   = useState(false)
  const [purgeResult, setPurgeResult] = useState<string | null>(null)

  const { saved: genSaved,   save: saveGen   } = useSave()
  const { saved: notifSaved, save: saveNotif } = useSave()

  const saveGeneral = () => saveGen(() => {
    localStorage.setItem('refreshInterval', refreshInterval)
    localStorage.setItem('timezone', timezone)
    localStorage.setItem('dateFormat', dateFormat)
    localStorage.setItem('logRetention', logRetention)
    localStorage.setItem('animations', String(animations))
  })

  const saveNotifications = () => saveNotif(() => {
    localStorage.setItem('notifySuccess',  String(notifySuccess))
    localStorage.setItem('notifyFailed',   String(notifyFailed))
    localStorage.setItem('notifySchedule', String(notifySchedule))
    localStorage.setItem('notifyWorkflow', String(notifyWorkflow))
  })

  const purgeNow = async () => {
    if (!confirm(`Delete all terminal executions older than ${logRetention} days?`)) return
    setPurging(true)
    setPurgeResult(null)
    try {
      const res = await client.delete<{ deleted: number }>(`/executions/purge?older_than_days=${logRetention}`)
      setPurgeResult(`Deleted ${res.data.deleted} execution record${res.data.deleted !== 1 ? 's' : ''}.`)
    } catch {
      setPurgeResult('Purge failed — check backend logs.')
    } finally {
      setPurging(false)
    }
  }

  return (
    <div className="flex gap-6 min-h-[calc(100vh-10rem)]">
      {/* Left nav */}
      <aside className="w-52 flex-shrink-0">
        <nav className="bg-white border border-[#d1d9e0] rounded-md overflow-hidden">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors border-b border-[#d1d9e0] last:border-0 ${
                tab === id
                  ? 'bg-[#ddf4ff] text-[#0969da]'
                  : 'text-[#59636e] hover:bg-[#f6f8fa] hover:text-[#1f2328]'
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span className="flex-1 text-left">{label}</span>
              {tab === id && <ChevronRight className="w-3.5 h-3.5 text-[#0969da]" />}
            </button>
          ))}
        </nav>
      </aside>

      {/* Content */}
      <div className="flex-1 space-y-5 min-w-0">

        {/* Appearance */}
        {tab === 'appearance' && (
          <>
            <Section title="Color Mode">
              <div className="py-5">
                <div className="grid grid-cols-3 gap-3">
                  {([
                    { value: 'light'  as Theme, label: 'Light',  icon: Sun,     desc: 'Always light' },
                    { value: 'dark'   as Theme, label: 'Dark',   icon: Moon,    desc: 'Always dark'  },
                    { value: 'system' as Theme, label: 'System', icon: Monitor, desc: 'Follow OS'    },
                  ]).map(({ value, label, icon: Icon, desc }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setTheme(value)}
                      className={`flex flex-col items-center gap-2 p-4 rounded-md border transition-all ${
                        theme === value
                          ? 'border-[#0969da] bg-[#ddf4ff] text-[#0969da]'
                          : 'border-[#d1d9e0] hover:border-[#0969da] text-[#59636e]'
                      }`}
                    >
                      <Icon className="w-7 h-7" />
                      <span className="text-sm font-semibold">{label}</span>
                      <span className="text-xs text-[#818b98]">{desc}</span>
                      {theme === value && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0969da]">
                          <Check className="w-3.5 h-3.5" /> Active
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </Section>

            <Section title="Layout & Animation">
              <SettingRow label="Compact sidebar" description="Collapse the sidebar to icon-only mode — hover shows tooltips">
                <Toggle checked={compactSidebar} onChange={setCompact} />
              </SettingRow>
              <SettingRow label="Animated transitions" description="Page fade-in and UI element animations">
                <Toggle
                  checked={animations}
                  onChange={v => { setAnimations(v); localStorage.setItem('animations', String(v)); document.documentElement.style.setProperty('--page-anim', v ? '0.22s' : '0s') }}
                />
              </SettingRow>
            </Section>
          </>
        )}

        {/* System Health */}
        {tab === 'health' && <Monitoring />}

        {/* General */}
        {tab === 'general' && (
          <>
            <Section title="Dashboard">
              <SettingRow label="Auto-refresh interval" description="How often the dashboard polls for new data">
                <select className="rounded-md border border-[#d1d9e0] px-3 py-1.5 text-sm bg-[#f6f8fa] text-[#1f2328]"
                  value={refreshInterval} onChange={e => setRefreshInterval(e.target.value)}>
                  <option value="5">Every 5 seconds</option>
                  <option value="15">Every 15 seconds</option>
                  <option value="30">Every 30 seconds</option>
                  <option value="60">Every 1 minute</option>
                  <option value="0">Manual only</option>
                </select>
              </SettingRow>
            </Section>

            <Section title="Timezone & Dates">
              <SettingRow
                label="Display timezone"
                description={timezone !== 'local' ? `Current time in selected zone: ${tzPreview(timezone)}` : 'Using your browser\'s local time'}
              >
                <select
                  className="rounded-md border border-[#d1d9e0] px-3 py-1.5 text-sm bg-[#f6f8fa] text-[#1f2328] w-72"
                  value={timezone}
                  onChange={e => setTimezone(e.target.value)}
                >
                  {TIMEZONES.map(tz => (
                    <option key={tz.value} value={tz.value}>{tz.label}</option>
                  ))}
                </select>
              </SettingRow>
              <SettingRow label="Date format" description="Format used across date/time displays">
                <select className="rounded-md border border-[#d1d9e0] px-3 py-1.5 text-sm bg-[#f6f8fa] text-[#1f2328]"
                  value={dateFormat} onChange={e => setDateFormat(e.target.value)}>
                  <option value="MMM d, HH:mm">Nov 28, 14:30</option>
                  <option value="yyyy-MM-dd HH:mm">2026-11-28 14:30</option>
                  <option value="dd/MM/yyyy HH:mm">28/11/2026 14:30</option>
                  <option value="MM/dd/yyyy hh:mm a">11/28/2026 02:30 PM</option>
                </select>
              </SettingRow>
            </Section>

            <Section title="Log Retention">
              <SettingRow label="Auto-delete after" description="Remove completed/failed/cancelled execution logs older than this">
                <select className="rounded-md border border-[#d1d9e0] px-3 py-1.5 text-sm bg-[#f6f8fa] text-[#1f2328]"
                  value={logRetention} onChange={e => setLogRetention(e.target.value)}>
                  <option value="7">7 days</option>
                  <option value="14">14 days</option>
                  <option value="30">30 days</option>
                  <option value="60">60 days</option>
                  <option value="90">90 days</option>
                  <option value="0">Never delete</option>
                </select>
              </SettingRow>
              <SettingRow label="Purge logs now" description={`Delete all terminal executions older than ${logRetention} days immediately`}>
                <button
                  type="button"
                  onClick={purgeNow}
                  disabled={purging || logRetention === '0'}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-[#ffcecb] bg-[#ffebe9] hover:bg-[#ffcecb] text-[#cf222e] text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {purging ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  {purging ? 'Purging…' : 'Delete now'}
                </button>
              </SettingRow>
              {purgeResult && (
                <div className={`flex items-center gap-2 py-3 text-sm ${purgeResult.startsWith('Deleted') ? 'text-[#1f883d]' : 'text-[#cf222e]'}`}>
                  {purgeResult.startsWith('Deleted') ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  {purgeResult}
                </div>
              )}
            </Section>

            <SaveButton onClick={saveGeneral} saved={genSaved} />
          </>
        )}

        {/* Notifications */}
        {tab === 'notifications' && (
          <>
            <Section title="In-App Notifications">
              <SettingRow label="Job succeeded" description="Show a notification when a job completes successfully">
                <Toggle checked={notifySuccess} onChange={setNotifySuccess} />
              </SettingRow>
              <SettingRow label="Job failed" description="Show a notification when a job fails or errors">
                <Toggle checked={notifyFailed} onChange={setNotifyFailed} />
              </SettingRow>
              <SettingRow label="Schedule triggered" description="Notify when a cron/interval schedule fires a job">
                <Toggle checked={notifySchedule} onChange={setNotifySchedule} />
              </SettingRow>
              <SettingRow label="Workflow completed" description="Notify when an entire workflow DAG finishes">
                <Toggle checked={notifyWorkflow} onChange={setNotifyWorkflow} />
              </SettingRow>
            </Section>
            <Section title="Behavior">
              <SettingRow label="Auto-dismiss" description="Automatically clear notifications from the bell panel">
                <select className="rounded-md border border-[#d1d9e0] px-3 py-1.5 text-sm bg-[#f6f8fa] text-[#1f2328]">
                  <option>5 seconds</option><option>10 seconds</option>
                  <option>30 seconds</option><option>Never</option>
                </select>
              </SettingRow>
              <SettingRow label="Max shown" description="Cap on how many notifications appear in the dropdown">
                <select className="rounded-md border border-[#d1d9e0] px-3 py-1.5 text-sm bg-[#f6f8fa] text-[#1f2328]">
                  <option>10</option><option>25</option><option>50</option>
                </select>
              </SettingRow>
            </Section>
            <SaveButton onClick={saveNotifications} saved={notifSaved} />
          </>
        )}

        {/* Audit Log */}
        {tab === 'audit' && <AuditLog />}

        {/* About */}
        {tab === 'about' && (
          <>
            <Section title="Application">
              <SettingRow label="Product"    description=""><span className="text-sm font-bold text-[#1f2328]">Orchestrator</span></SettingRow>
              <SettingRow label="Version"    description=""><span className="text-sm font-mono text-[#1f2328]">v0.1.0</span></SettingRow>
              <SettingRow label="Runtime"    description=""><span className="text-sm text-[#1f2328]">Native · No Docker</span></SettingRow>
              <SettingRow label="Backend"    description=""><span className="text-sm text-[#1f2328]">Python 3.11+ · FastAPI · SQLite / PostgreSQL</span></SettingRow>
              <SettingRow label="Frontend"   description=""><span className="text-sm text-[#1f2328]">React 18 · TypeScript · Tailwind CSS</span></SettingRow>
              <SettingRow label="Scheduler"  description=""><span className="text-sm text-[#1f2328]">APScheduler 3.x</span></SettingRow>
              <SettingRow label="Encryption" description="Credentials & secrets">
                <span className="inline-flex items-center gap-1 text-xs font-semibold bg-[#dafbe1] text-[#1f883d] px-2 py-1 rounded-full">
                  <Check className="w-3 h-3" /> Fernet AES-128
                </span>
              </SettingRow>
            </Section>
            <Section title="Links">
              <SettingRow label="API Docs (Swagger UI)" description="">
                <a href="http://localhost:8000/docs" target="_blank" rel="noreferrer"
                  className="text-sm text-[#0969da] hover:underline flex items-center gap-1">Open <Globe className="w-3.5 h-3.5" /></a>
              </SettingRow>
              <SettingRow label="OpenAPI schema" description="">
                <a href="http://localhost:8000/openapi.json" target="_blank" rel="noreferrer"
                  className="text-sm text-[#0969da] hover:underline flex items-center gap-1">openapi.json <Globe className="w-3.5 h-3.5" /></a>
              </SettingRow>
            </Section>
            <div className="bg-[#0969da] rounded-md p-5 flex items-center gap-4">
              <div className="w-10 h-10 rounded-md bg-white/20 flex items-center justify-center flex-shrink-0">
                <Database className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-white font-bold">Orchestrator Platform</p>
                <p className="text-white/70 text-xs mt-0.5">Job scheduling & orchestration · FastAPI + React + APScheduler</p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
