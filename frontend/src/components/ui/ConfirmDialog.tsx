import { AlertTriangle } from 'lucide-react'

interface Props {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  dangerous?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', dangerous = false, onConfirm, onCancel }: Props) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30 dark:bg-black/50" onClick={onCancel} />
      <div className="relative bg-white dark:bg-[#0E1422] border border-[#D5DCEA] dark:border-[#25304A] rounded-[14px] shadow-2xl p-6 w-full max-w-sm mx-4">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center mb-4 ${dangerous ? 'bg-[#B81C34]/10' : 'bg-[#0F6E66]/10'}`}>
          <AlertTriangle className={`w-5 h-5 ${dangerous ? 'text-[#B81C34] dark:text-[#FF6B7A]' : 'text-[#0F6E66] dark:text-[#5EEAD4]'}`} />
        </div>
        <h3 className="text-[16px] font-semibold text-[#0F1729] dark:text-[#EAF0FF] mb-2">{title}</h3>
        <p className="text-sm text-[#47536B] dark:text-[#9AA8C7] mb-6">{message}</p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-[8px] text-sm font-medium text-[#47536B] dark:text-[#9AA8C7] hover:bg-[#EDF1F8] dark:hover:bg-[#151D30] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={`px-4 py-2 rounded-[8px] text-sm font-semibold transition-colors ${
              dangerous
                ? 'bg-[#B81C34] text-white hover:bg-[#B81C34]/90'
                : 'bg-[#0F6E66] dark:bg-[#5EEAD4] text-white dark:text-[#070A12] hover:opacity-90'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
