import { useState, useEffect } from 'react'

function relative(d: Date): string {
  const s = Math.floor((Date.now() - d.getTime()) / 1000)
  if (s < 5)   return 'just now'
  if (s < 60)  return `${s}s ago`
  if (s < 3600)  return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export function TimeLabel({ iso }: { iso: string | null | undefined }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick(t => t + 1), 30_000)
    return () => clearInterval(id)
  }, [])

  if (!iso) return <span className="text-[#9AA8C7]">—</span>
  const d = new Date(iso)
  if (isNaN(d.getTime())) return <span className="text-[#9AA8C7]">—</span>
  const exact = d.toLocaleString(undefined, { timeZoneName: 'short' })
  return (
    <time dateTime={iso} title={exact} className="text-[#47536B] dark:text-[#9AA8C7] tabular-nums text-sm">
      {relative(d)}
    </time>
  )
}
