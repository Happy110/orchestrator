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
    success: 'border-[#4ADE80] text-[#166F38] dark:text-[#4ADE80]',
    error:   'border-[#FF6B7A] text-[#B81C34] dark:text-[#FF6B7A]',
    info:    'border-[#5EEAD4] text-[#0F6E66] dark:text-[#5EEAD4]',
  }
  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map(t => {
        const Icon = icons[t.type]
        return (
          <div key={t.id} className={`pointer-events-auto flex items-center gap-3 px-4 py-3 bg-white dark:bg-[#0E1422] border rounded-[14px] shadow-xl max-w-sm text-sm ${colors[t.type]}`}>
            <Icon className="w-4 h-4 flex-shrink-0" />
            <span className="flex-1 text-[#0F1729] dark:text-[#EAF0FF]">{t.message}</span>
            {t.undo && <button onClick={t.undo} className="font-semibold hover:underline text-xs">Undo</button>}
            <button onClick={() => dismiss(t.id)}><X className="w-3.5 h-3.5" /></button>
          </div>
        )
      })}
    </div>
  )
}

export function ToastStack() { return null }
