import { createContext, useContext, useState, useCallback } from 'react'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'

type ToastType = 'success' | 'error' | 'info'
interface Toast { id: string; message: string; type: ToastType; undo?: () => void }

const Ctx = createContext<{ add: (msg: string, type?: ToastType, undo?: () => void) => void }>({ add: () => {} })

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const add = useCallback((message: string, type: ToastType = 'info', undo?: () => void) => {
    const id = Date.now().toString()
    setToasts(t => [...t, { id, message, type, undo }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), undo ? 6000 : 4000)
  }, [])
  const dismiss = useCallback((id: string) => setToasts(t => t.filter(x => x.id !== id)), [])
  return (
    <Ctx.Provider value={{ add }}>
      {children}
      <ToastStackInner toasts={toasts} dismiss={dismiss} />
    </Ctx.Provider>
  )
}

export function useToast() { return useContext(Ctx) }

function ToastStackInner({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: string) => void }) {
  if (!toasts.length) return null
  const icons = { success: CheckCircle2, error: AlertTriangle, info: Info }
  const colors: Record<ToastType, string> = {
    success: 'border-green-200 dark:border-green-800',
    error:   'border-red-200 dark:border-red-800',
    info:    'border-indigo-200 dark:border-indigo-800',
  }
  const iconColors: Record<ToastType, string> = {
    success: 'text-green-600 dark:text-green-400',
    error:   'text-red-600 dark:text-red-400',
    info:    'text-indigo-600 dark:text-indigo-400',
  }
  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map(t => {
        const Icon = icons[t.type]
        return (
          <div key={t.id} className={`pointer-events-auto flex items-center gap-3 px-4 py-3 bg-white dark:bg-gray-900 border rounded-xl shadow-lg max-w-sm text-sm ${colors[t.type]}`}>
            <Icon className={`w-4 h-4 flex-shrink-0 ${iconColors[t.type]}`} />
            <span className="flex-1 text-gray-900 dark:text-gray-100">{t.message}</span>
            {t.undo && (
              <button onClick={t.undo} className="font-semibold hover:underline text-xs text-indigo-600 dark:text-indigo-400">
                Undo
              </button>
            )}
            <button onClick={() => dismiss(t.id)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}

// Shim — ToastProvider in main.tsx renders the actual stack
export function ToastStack() { return null }
