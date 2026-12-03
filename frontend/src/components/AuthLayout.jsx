import { Link } from 'react-router-dom'
import { ArrowLeft, BellRing, BrainCircuit, ShieldCheck, Thermometer } from 'lucide-react'
import Logo from './Logo'
import LanguageSwitcher from './LanguageSwitcher'
import { useI18n } from '../lib/i18n'

const points = [
  { icon: Thermometer, title: 'Live storage temperature', body: 'Authenticated ESP32 readings with full history and CSV export.' },
  { icon: BellRing, title: 'Alerts with closure', body: 'Acknowledge, investigate and record corrective actions.' },
  { icon: BrainCircuit, title: 'Explainable indicators', body: 'See why a device needs attention — not just that it does.' },
]

export default function AuthLayout({ title, subtitle, children, footer }) {
  const { t } = useI18n()
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[1.02fr_0.98fr]">
      <aside className="relative hidden overflow-hidden bg-navy-950 lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-grid opacity-40" />
        <div className="absolute inset-0 bg-radial-mint" />
        <div className="relative p-10">
          <Logo variant="light" />
        </div>
        <div className="relative px-10 pb-12">
          <p className="inline-flex items-center gap-2 rounded-full border border-mint-400/20 bg-mint-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-mint-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t('brand.tagline')}
          </p>
          <h2 className="mt-6 max-w-md text-balance font-display text-4xl font-bold leading-tight tracking-tight text-white">
            {t('landing.headline')}
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-navy-300">{t('landing.subhead')}</p>
          <div className="mt-8 space-y-4">
            {points.map(({ icon: Icon, title: pointTitle, body }) => (
              <div key={pointTitle} className="flex gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.07] text-mint-400 ring-1 ring-white/10">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-white">{pointTitle}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-navy-400">{body}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-8 max-w-md border-t border-white/10 pt-5 text-[10px] leading-relaxed text-navy-400">
            {t('landing.footerDisclaimer')}
          </p>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between p-5 lg:justify-end lg:p-8">
          <Link to="/" className="inline-flex items-center gap-2 text-xs font-semibold text-navy-500 hover:text-navy-900 lg:hidden">
            <ArrowLeft className="h-4 w-4" />
            Home
          </Link>
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link to="/" className="hidden items-center gap-2 text-xs font-semibold text-navy-500 hover:text-navy-900 sm:inline-flex">
              <ArrowLeft className="h-4 w-4" />
              {t('common.back')}
            </Link>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-2 sm:px-8">
          <div className="w-full max-w-md animate-slide-up">
            <div className="mb-7 flex justify-center lg:hidden">
              <Logo />
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-navy-950">{title}</h1>
            {subtitle && <p className="mt-2 text-sm leading-relaxed text-navy-500">{subtitle}</p>}
            <div className="mt-7">{children}</div>
            {footer && <div className="mt-6 text-center text-sm text-navy-500">{footer}</div>}
            <p className="mt-8 text-center text-[10px] leading-relaxed text-navy-400">
              {t('auth.terms')}
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
