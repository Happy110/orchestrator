import React from 'react'
import { clsx } from 'clsx'

interface CardProps {
  children: React.ReactNode
  className?: string
  padding?: boolean
  title?: string
}

export function Card({ children, className, padding = true, title }: CardProps) {
  return (
    <div className={clsx('bg-white rounded-md border border-[#d1d9e0]', className)}>
      {title && (
        <div className="px-4 py-3 border-b border-[#d1d9e0] bg-[#f6f8fa] rounded-t-md">
          <h3 className="text-sm font-semibold text-[#1f2328]">{title}</h3>
        </div>
      )}
      <div className={clsx(padding && 'p-4')}>
        {children}
      </div>
    </div>
  )
}
