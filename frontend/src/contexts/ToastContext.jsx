import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

const styles = {
  success: {
    icon: CheckCircle2,
    wrap: 'border-emerald-200 bg-white text-navy-900',
    iconClass: 'text-emerald-500',
  },
  error: {
    icon: AlertCircle,
    wrap: 'border-red-200 bg-white text-navy-900',
    iconClass: 'text-red-500',
  },
  info: {
    icon: Info,
    wrap: 'border-sky-200 bg-white text-navy-900',
    iconClass: 'text-sky-500',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const remove = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const addToast = useCallback(
    (message, type = 'success') => {
      const id = `${Date.now()}-${Math.random()}`
      setToasts((current) => [...current.slice(-3), { id, message, type }])
      window.setTimeout(() => remove(id), 4500)
    },
    [remove],
  )

  const value = useMemo(() => ({ addToast }), [addToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[100] flex flex-col items-end gap-2 sm:left-auto sm:w-[380px]"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const style = styles[toast.type] || styles.info
          const Icon = style.icon
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex w-full animate-slide-up items-start gap-3 rounded-xl border p-3.5 shadow-elevated ${style.wrap}`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} />
              <p className="flex-1 text-sm leading-relaxed">{toast.message}</p>
              <button
                type="button"
                onClick={() => remove(toast.id)}
                className="rounded-md p-1 text-navy-400 hover:bg-navy-50 hover:text-navy-700"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within ToastProvider')
  return context
}
