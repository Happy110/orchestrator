import React from 'react'
import { clsx } from 'clsx'

interface BadgeProps {
  children: React.ReactNode
  color?: 'gray' | 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'indigo'
}

const colorMap = {
  gray:   'bg-[#818b981a] text-[#59636e] border border-[#818b9830]',
  blue:   'bg-[#ddf4ff] text-[#0550ae] border border-[#54aeff66]',
  green:  'bg-[#dafbe1] text-[#116329] border border-[#4ac26b66]',
  red:    'bg-[#ffebe9] text-[#a40e26] border border-[#ff818266]',
  yellow: 'bg-[#fff8c5] text-[#4b3000] border border-[#d4a72c66]',
  purple: 'bg-[#fbefff] text-[#622cbc] border border-[#c297ff66]',
  indigo: 'bg-[#ddf4ff] text-[#0550ae] border border-[#54aeff66]',
}

export function Badge({ children, color = 'gray' }: BadgeProps) {
  return (
    <span className={clsx(
      'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium leading-4 whitespace-nowrap',
      colorMap[color]
    )}>
      {children}
    </span>
  )
}
