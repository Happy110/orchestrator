import React from 'react'
import { clsx } from 'clsx'

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helpText?: string
}

export function Input({ label, error, helpText, className, id, ...props }: InputProps) {
  const inputId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-semibold text-[#1f2328]">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={clsx(
          'block w-full rounded-md border px-3 py-[5px] text-sm text-[#1f2328] placeholder-[#59636e]',
          'bg-[#f6f8fa] transition-colors',
          'focus:outline-none focus:ring-2 focus:ring-[#0969da] focus:border-[#0969da] focus:bg-white',
          'shadow-[0_1px_0_rgba(31,35,40,0.04),inset_0_1px_2px_rgba(31,35,40,0.07)]',
          error
            ? 'border-[#cf222e] focus:ring-[#cf222e]'
            : 'border-[#d1d9e0] hover:border-[#818b98]',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-[#d1242f] mt-0.5">{error}</p>}
      {helpText && !error && <p className="text-xs text-[#59636e] mt-0.5">{helpText}</p>}
    </div>
  )
}
