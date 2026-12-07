interface Run { status: string }

export function RunStrip({ runs, max = 20 }: { runs: Run[]; max?: number }) {
  const slice = runs.slice(-max)
  const getColor = (s: string) => {
    const ls = s.toLowerCase()
    if (ls === 'success' || ls === 'succeeded') return 'bg-[#4ADE80]'
    if (ls === 'failed') return 'bg-[#FF6B7A]'
    if (ls === 'running') return 'bg-[#FBBF24] animate-pulse'
    if (ls === 'queued' || ls === 'pending') return 'bg-[#A5B4FC]'
    return 'bg-[#8793B0]'
  }
  if (slice.length === 0) {
    return <span className="text-[10px] text-[#8793B0]">no runs</span>
  }
  return (
    <div className="flex items-end gap-0.5 h-5" aria-label="Recent runs">
      {slice.map((r, i) => (
        <div
          key={i}
          title={r.status}
          className={`w-1.5 rounded-sm ${getColor(r.status)}`}
          style={{ height: `${50 + (i % 3) * 20}%` }}
        />
      ))}
    </div>
  )
}
