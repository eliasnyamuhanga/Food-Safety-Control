import { cn, statusTone } from '../lib/utils'

export default function Badge({ children, status, className, dot = false }) {
  return (
    <span className={cn('badge border', statusTone(status), className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  )
}
