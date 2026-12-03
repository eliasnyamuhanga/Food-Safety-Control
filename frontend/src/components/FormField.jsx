import { cn } from '../lib/utils'

export function Field({ label, hint, required, error, className, children }) {
  return (
    <label className={cn('block', className)}>
      {label && (
        <span className="label">
          {label}
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1.5 block text-[11px] leading-relaxed text-navy-400">{hint}</span>}
      {error && <span className="mt-1.5 block text-[11px] font-medium text-red-600">{error}</span>}
    </label>
  )
}

export function Select({ className, children, ...props }) {
  return (
    <select className={cn('input appearance-none pr-9', className)} {...props}>
      {children}
    </select>
  )
}

export function Textarea({ className, rows = 3, ...props }) {
  return <textarea rows={rows} className={cn('input resize-y', className)} {...props} />
}

export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3', disabled && 'cursor-not-allowed opacity-60')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition',
          checked ? 'bg-mint-500' : 'bg-navy-200',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition',
            checked ? 'left-[18px]' : 'left-0.5',
          )}
        />
      </button>
      <span>
        <span className="block text-sm font-medium text-navy-800">{label}</span>
        {description && <span className="mt-0.5 block text-xs leading-relaxed text-navy-500">{description}</span>}
      </span>
    </label>
  )
}
