export const C = {
  // Backgrounds
  pageBg:    'bg-gray-50 dark:bg-gray-950',
  surface:   'bg-white dark:bg-gray-900',
  raised:    'bg-gray-50 dark:bg-gray-800',
  // Borders
  border:    'border border-gray-200 dark:border-gray-700',
  divide:    'divide-y divide-gray-200 dark:divide-gray-700',
  // Text
  text:      'text-gray-900 dark:text-gray-100',
  muted:     'text-gray-500 dark:text-gray-400',
  subtle:    'text-gray-400 dark:text-gray-500',
  // Accent (indigo)
  accent:       'text-indigo-600 dark:text-indigo-400',
  accentBg:     'bg-indigo-50 dark:bg-indigo-950',
  accentSolid:  'bg-indigo-600 dark:bg-indigo-500',
  accentBorder: 'border-indigo-600 dark:border-indigo-400',
  // Status
  successText: 'text-green-600 dark:text-green-400',
  successBg:   'bg-green-50 dark:bg-green-950',
  failedText:  'text-red-600 dark:text-red-400',
  failedBg:    'bg-red-50 dark:bg-red-950',
  runningText: 'text-amber-600 dark:text-amber-400',
  runningBg:   'bg-amber-50 dark:bg-amber-950',
  queuedText:  'text-blue-600 dark:text-blue-400',
  queuedBg:    'bg-blue-50 dark:bg-blue-950',
  skippedText: 'text-gray-500 dark:text-gray-400',
  skippedBg:   'bg-gray-100 dark:bg-gray-800',
  // Components
  card:        'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl',
  input:       'w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-700 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 dark:focus:border-indigo-400',
  btnPrimary:  'inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white transition-colors disabled:opacity-50',
  btnSecondary:'inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors',
  btnGhost:    'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors',
  // Legacy aliases — keep existing pages working
  bg:          'bg-gray-50 dark:bg-gray-950',
  textPrimary: 'text-gray-900 dark:text-gray-100',
  textMuted:   'text-gray-500 dark:text-gray-400',
  textSubtle:  'text-gray-400 dark:text-gray-500',
  borderColor: 'border-gray-200 dark:border-gray-700',
  divider:     'divide-y divide-gray-200 dark:divide-gray-700',
  surfaceAlt:  'bg-gray-50 dark:bg-gray-800',
  surfaceHover:'hover:bg-gray-50 dark:hover:bg-gray-800',
  idleText:    'text-gray-500 dark:text-gray-400',
  idleBg:      'bg-gray-100 dark:bg-gray-800',
  dangerText:  'text-red-600 dark:text-red-400',
  dangerBg:    'bg-red-50 dark:bg-red-950',
  dangerBorder:'border-red-600 dark:border-red-400',
  warnText:    'text-amber-600 dark:text-amber-400',
  warnBg:      'bg-amber-50 dark:bg-amber-950',
  radius:      'rounded-lg',
  radiusCard:  'rounded-xl',
  radiusFloat: 'rounded-2xl',
  cardHeader:  'px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700',
  accentBg2:   'bg-indigo-50 dark:bg-indigo-950',
  successBg2:  'bg-green-50 dark:bg-green-950',
} as const

// T is the canonical export; C is the new alias
export const T = C
export default C
