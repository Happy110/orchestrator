import type { LucideIcon } from 'lucide-react'

export function EmptyState({ icon: Icon, title, description, action }: {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
      <div className="w-12 h-12 rounded-[14px] bg-[#EDF1F8] dark:bg-[#151D30] flex items-center justify-center">
        <Icon className="w-6 h-6 text-[#9AA8C7]" />
      </div>
      <div>
        <p className="text-[16px] font-semibold text-[#0F1729] dark:text-[#EAF0FF]">{title}</p>
        {description && <p className="text-sm text-[#47536B] dark:text-[#9AA8C7] mt-1">{description}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  )
}
