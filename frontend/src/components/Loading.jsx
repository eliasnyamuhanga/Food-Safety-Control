import { Loader2, ShieldCheck } from 'lucide-react'

export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={`animate-spin ${className}`} />
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-mint-600 shadow-card">
        <Loader2 className="h-6 w-6 animate-spin" />
      </span>
      <p className="text-sm font-medium text-navy-500">{label}</p>
    </div>
  )
}

export function AppLoader() {
  return (
    <div className="grid min-h-screen place-items-center bg-navy-950">
      <div className="flex flex-col items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-mint-500 text-white shadow-glow">
          <ShieldCheck className="h-7 w-7" />
        </span>
        <div className="flex items-center gap-2 text-sm text-navy-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading Food Safety Control…
        </div>
      </div>
    </div>
  )
}

export function CardSkeleton({ className = 'h-28' }) {
  return <div className={`skeleton ${className}`} />
}
