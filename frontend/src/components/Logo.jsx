import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { cn } from '../lib/utils'

export default function Logo({ to = '/', variant = 'dark', compact = false, className = '' }) {
  const isDark = variant === 'light'
  return (
    <Link to={to} className={cn('inline-flex items-center gap-3', className)}>
      <span
        className={cn(
          'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
          isDark ? 'bg-mint-500 text-white' : 'bg-navy-950 text-mint-400',
        )}
      >
        <ShieldCheck className="h-5 w-5" strokeWidth={2.4} />
      </span>
      {!compact && (
        <span>
          <span
            className={cn(
              'block font-display text-[15px] font-bold leading-tight tracking-tight',
              isDark ? 'text-white' : 'text-navy-950',
            )}
          >
            FOOD SAFETY
            <span className={isDark ? 'text-mint-400' : 'text-mint-600'}> CONTROL</span>
          </span>
          <span
            className={cn(
              'mt-0.5 block text-[9px] font-semibold uppercase tracking-[0.18em]',
              isDark ? 'text-navy-300' : 'text-navy-400',
            )}
          >
            Smart monitoring · Safer food
          </span>
        </span>
      )}
    </Link>
  )
}
