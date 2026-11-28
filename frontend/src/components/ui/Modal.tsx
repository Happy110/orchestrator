import React, { useEffect } from 'react'
import { X } from 'lucide-react'
import { useAppStore } from '../../store'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  footer?: React.ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

const sizeMap = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }

export function Modal({ open, onClose, title, children, footer, size = 'md' }: ModalProps) {
  const compact = useAppStore(s => s.compactSidebar)
  const sidebarW = compact ? 64 : 220

  useEffect(() => {
    if (open) {
      const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
      window.addEventListener('keydown', handler)
      return () => window.removeEventListener('keydown', handler)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed z-50 flex items-center justify-center p-4"
      style={{ top: 0, bottom: 0, left: sidebarW, right: 0, background: 'rgba(31,35,40,0.5)' }}
    >
      <div className="absolute inset-0" onClick={onClose} />
      <div
        className={`relative bg-white rounded-md w-full ${sizeMap[size]} max-h-[90vh] flex flex-col border border-[#d1d9e0]`}
        style={{ boxShadow: '0 8px 24px rgba(31,35,40,0.12), 0 0 0 1px rgba(31,35,40,0.08)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#d1d9e0] bg-[#f6f8fa] rounded-t-md flex-shrink-0">
          <h2 className="text-sm font-semibold text-[#1f2328]">{title}</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[#eff2f5] text-[#59636e] hover:text-[#1f2328] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1 p-4">{children}</div>

        {/* Pinned footer */}
        {footer && (
          <div className="flex-shrink-0 px-4 py-3 bg-[#f6f8fa] border-t border-[#d1d9e0] rounded-b-md flex justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
