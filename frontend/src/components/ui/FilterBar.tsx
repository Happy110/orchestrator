import { Search } from 'lucide-react'

interface FilterOption { label: string; value: string }
interface FilterDef {
  key: string
  label: string
  value: string
  options: FilterOption[]
  onChange: (v: string) => void
}
interface FilterBarProps {
  search: string
  onSearch: (v: string) => void
  filters?: FilterDef[]
  right?: React.ReactNode
}

export function FilterBar({ search, onSearch, filters = [], right }: FilterBarProps) {
  return (
    <div className="flex items-center gap-3 flex-wrap">
      <div className="relative flex-1 min-w-[200px] max-w-[320px]">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9AA8C7] pointer-events-none" />
        <input
          value={search}
          onChange={e => onSearch(e.target.value)}
          placeholder="Search…"
          className="w-full pl-9 pr-3 py-2 text-sm rounded-[8px] border border-[#D5DCEA] dark:border-[#5A6888] bg-white dark:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] placeholder:text-[#9AA8C7] focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30 dark:focus:ring-[#5EEAD4]/30 focus:border-[#0F6E66] dark:focus:border-[#5EEAD4]"
        />
      </div>
      {filters.map(f => (
        <select
          key={f.key}
          value={f.value}
          onChange={e => f.onChange(e.target.value)}
          className="text-sm rounded-[8px] border border-[#D5DCEA] dark:border-[#5A6888] bg-white dark:bg-[#151D30] text-[#0F1729] dark:text-[#EAF0FF] px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0F6E66]/30 dark:focus:ring-[#5EEAD4]/30"
        >
          <option value="">{f.label} ▾</option>
          {f.options.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      ))}
      {right && <div className="ml-auto flex items-center gap-2">{right}</div>}
    </div>
  )
}
