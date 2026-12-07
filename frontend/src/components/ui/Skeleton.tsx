export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse bg-[#eff2f5] rounded-md ${className}`} />
}

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  const widths = ['w-32', 'w-24', 'w-20', 'w-16']
  return (
    <div className="divide-y divide-[#d1d9e0]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-3 flex gap-6 items-center">
          {Array.from({ length: cols }).map((_, j) => (
            <Skeleton key={j} className={`h-3.5 ${widths[j % widths.length]}`} />
          ))}
        </div>
      ))}
    </div>
  )
}
