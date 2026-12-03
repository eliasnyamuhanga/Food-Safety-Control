import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Droplets,
  Flame,
  Hand,
  Package,
  ShieldCheck,
  Thermometer,
  Utensils,
} from 'lucide-react'
import PublicNav from '../components/PublicNav'
import Logo from '../components/Logo'
import { useApi } from '../lib/useApi'
import { useI18n } from '../lib/i18n'

const ICONS = {
  thermometer: Thermometer,
  hand: Hand,
  shield: ShieldCheck,
  flame: Flame,
  package: Package,
  droplets: Droplets,
}

export default function EducationPage() {
  const { t, language } = useI18n()
  const { data, loading } = useApi('/api/public/education')
  const topics = data?.topics || []

  return (
    <div className="min-h-screen bg-[#F4F7FA]">
      <PublicNav />

      <section className="relative overflow-hidden bg-navy-950">
        <div className="absolute inset-0 bg-grid opacity-30" />
        <div className="absolute inset-0 bg-radial-mint" />
        <div className="container-page relative py-14 lg:py-20">
          <Link to="/" className="inline-flex items-center gap-2 text-xs font-semibold text-navy-300 hover:text-white">
            <ArrowRight className="h-4 w-4 rotate-180" />
            {t('education.back')}
          </Link>
          <h1 className="mt-5 max-w-3xl font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">
            {t('education.title')}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-navy-300">{t('education.subtitle')}</p>
          <div className="mt-6 flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-[11px] leading-relaxed text-amber-100">
            <ShieldCheck className="h-4 w-4 shrink-0 text-amber-300" />
            {t('education.disclaimer')}
          </div>
        </div>
      </section>

      <main className="container-page py-12 lg:py-16">
        <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
          <div className="grid gap-4 sm:grid-cols-2">
            {loading &&
              Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="card h-48 animate-pulse bg-white" />
              ))}
            {topics.map((topic) => {
              const Icon = ICONS[topic.icon] || Utensils
              const title = language === 'sw' ? topic.title_sw : topic.title_en
              const summary = language === 'sw' ? topic.summary_sw : topic.summary_en
              return (
                <article key={topic.id} className="card card-hover p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-mint-50 text-mint-700">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h2 className="mt-4 font-display text-lg font-semibold text-navy-950">{title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-navy-500">{summary}</p>
                </article>
              )
            })}
          </div>

          <aside className="space-y-4">
            <div className="overflow-hidden rounded-2xl bg-navy-950 p-6 text-white shadow-elevated">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint-500 text-white">
                <Thermometer className="h-5 w-5" />
              </span>
              <h2 className="mt-4 font-display text-xl font-semibold">{t('education.dangerTitle')}</h2>
              <p className="mt-2 text-sm leading-relaxed text-navy-300">{t('education.dangerBody')}</p>
              <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.05] p-4">
                <div className="flex h-3 overflow-hidden rounded-full">
                  <span className="w-[8%] bg-sky-400" />
                  <span className="flex-1 bg-gradient-to-r from-amber-400 to-red-500" />
                  <span className="w-[12%] bg-emerald-400" />
                </div>
                <div className="mt-2 flex justify-between text-[10px] font-semibold text-navy-300">
                  <span>≤ 5 °C</span>
                  <span className="text-amber-300">5 – 60 °C danger zone</span>
                  <span>≥ 60 °C</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
              <div className="flex items-center gap-2 text-amber-800">
                <ShieldCheck className="h-5 w-5" />
                <p className="text-xs font-bold uppercase tracking-[0.14em]">When in doubt</p>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-amber-900">{t('education.emergency')}</p>
            </div>

            <div className="card p-6">
              <h2 className="font-display text-base font-semibold text-navy-950">Continue with the platform</h2>
              <p className="mt-2 text-sm leading-relaxed text-navy-500">
                Turn food-safety knowledge into a documented monitoring and inspection routine.
              </p>
              <Link to="/register" className="btn-primary mt-4 w-full">
                {t('education.readMore')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <p className="rounded-xl border border-navy-100 bg-white px-4 py-3 text-[10px] leading-relaxed text-navy-400">
              {t('footer.safetyNote')}
            </p>
          </aside>
        </div>
      </main>

      <footer className="border-t border-navy-100 bg-white">
        <div className="container-page flex flex-col gap-3 py-6 sm:flex-row sm:items-center sm:justify-between">
          <Logo />
          <p className="text-[10px] text-navy-400">{t('footer.version')}</p>
        </div>
      </footer>
    </div>
  )
}
