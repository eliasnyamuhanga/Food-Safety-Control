import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { cn } from '../lib/utils'

const tones = {
  navy: 'bg-navy-50 text-navy-700 ring-navy-100',
  mint: 'bg-mint-50 text-mint-700 ring-mint-100',
  amber: 'bg-amber-50 text-amber-700 ring-amber-100',
  red: 'bg-red-50 text-red-700 ring-red-100',
  sky: 'bg-sky-50 text-sky-700 ring-sky-100',
}

export default function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = 'navy',
  trend,
  onClick,
  className,
}) {
  const Wrapper = onClick ? 'button' : 'div'
  const TrendIcon = trend?.direction === 'up' ? ArrowUpRight : trend?.direction === 'down' ? ArrowDownRight : ArrowRight
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'card flex min-w-0 flex-col p-4 text-left sm:p-5',
        onClick && 'card-hover cursor-pointer',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy-500">{label}</p>
        {Icon && (
          <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1', tones[tone])}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className="mt-3 font-display text-2xl font-bold tracking-tight text-navy-950 sm:text-[27px]">
        {value}
      </p>
      <div className="mt-auto flex min-h-[20px] items-center gap-1.5 pt-2">
        {trend && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 text-[11px] font-semibold',
              trend.direction === 'up' ? 'text-red-600' : trend.direction === 'down' ? 'text-emerald-600' : 'text-navy-500',
            )}
          >
            <TrendIcon className="h-3 w-3" />
            {trend.label}
          </span>
        )}
        {hint && <span className="truncate text-[11px] text-navy-400">{hint}</span>}
      </div>
    </Wrapper>
  )
}
