import { Inbox } from 'lucide-react'
import { cn } from '../lib/utils'

export default function EmptyState({ icon: Icon = Inbox, title, body, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-navy-50 text-navy-400 ring-1 ring-navy-100">
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="font-display text-base font-semibold text-navy-900">{title}</h3>
      {body && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-navy-500">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
