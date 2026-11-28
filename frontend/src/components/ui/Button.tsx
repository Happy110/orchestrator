import React from 'react'
import { clsx } from 'clsx'
import { Spinner } from './Spinner'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  icon?: React.ReactNode
}

export function Button({ variant = 'primary', size = 'md', loading, icon, children, className, disabled, ...props }: ButtonProps) {
  return (
    <button
      className={clsx(
        'inline-flex items-center gap-1.5 font-semibold rounded-md border transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0',
        {
          // Primary — GitHub green
          'bg-[#1f883d] text-white border-[rgba(31,35,40,0.15)] hover:bg-[#1c8139] focus:ring-[#0969da] shadow-[0_1px_0_rgba(31,35,40,0.1),inset_0_1px_0_rgba(255,255,255,0.03)]':
            variant === 'primary',
          // Secondary / default
          'bg-[#f6f8fa] text-[#25292e] border-[#d1d9e0] hover:bg-[#eff2f5] focus:ring-[#0969da] shadow-[0_1px_0_rgba(31,35,40,0.04)]':
            variant === 'secondary',
          // Danger
          'bg-[#f6f8fa] text-[#d1242f] border-[#d1d9e0] hover:bg-[#cf222e] hover:text-white hover:border-[#cf222e] focus:ring-[#d1242f] shadow-[0_1px_0_rgba(31,35,40,0.04)]':
            variant === 'danger',
          // Ghost / invisible
          'bg-transparent text-[#25292e] border-transparent hover:bg-[rgba(129,139,152,0.1)] focus:ring-[#0969da]':
            variant === 'ghost',
          // Sizes
          'px-2 py-0.5 text-xs h-6': size === 'sm',
          'px-3 py-[5px] text-sm h-8': size === 'md',
          'px-4 py-[9px] text-base h-10': size === 'lg',
          'opacity-60 cursor-not-allowed pointer-events-none': disabled || loading,
        },
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner className="w-3.5 h-3.5" /> : icon}
      {children}
    </button>
  )
}
