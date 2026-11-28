import React from 'react'
import { clsx } from 'clsx'

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  helpText?: string
  options: { value: string; label: string }[]
}

export function Select({ label, error, helpText, options, className, id, ...props }: SelectProps) {
  const selectId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={selectId} className="block text-sm font-semibold text-[#1f2328]">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={clsx(
          'block w-full rounded-md border px-3 py-[5px] text-sm text-[#1f2328]',
          'bg-[#f6f8fa] transition-colors appearance-none',
          'focus:outline-none focus:ring-2 focus:ring-[#0969da] focus:border-[#0969da] focus:bg-white',
          'shadow-[0_1px_0_rgba(31,35,40,0.04),inset_0_1px_2px_rgba(31,35,40,0.07)]',
          'bg-[url("data:image/svg+xml,%3csvg xmlns=%27http://www.w3.org/2000/svg%27 fill=%27none%27 viewBox=%270 0 20 20%27%3e%3cpath stroke=%27%2359636e%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27 stroke-width=%271.5%27 d=%27M6 8l4 4 4-4%27/%3e%3c/svg%3e")] bg-[position:right_8px_center] bg-[size:16px] pr-8',
          error
            ? 'border-[#cf222e] focus:ring-[#cf222e]'
            : 'border-[#d1d9e0] hover:border-[#818b98]',
          className
        )}
        {...props}
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {error && <p className="text-xs text-[#d1242f] mt-0.5">{error}</p>}
      {helpText && !error && <p className="text-xs text-[#59636e] mt-0.5">{helpText}</p>}
    </div>
  )
}
