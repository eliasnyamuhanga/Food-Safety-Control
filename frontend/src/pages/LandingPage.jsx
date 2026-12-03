import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BellRing,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Gauge,
  Globe2,
  ShieldCheck,
  Smartphone,
  Thermometer,
  Users,
  Wifi,
} from 'lucide-react'
import PublicNav from '../components/PublicNav'
import Logo from '../components/Logo'
import { useI18n } from '../lib/i18n'
import { useApi } from '../lib/useApi'

function Stat({ value, label, tone = 'text-white' }) {
  return (
    <div className="text-center sm:text-left">
      <p className={`font-display text-2xl font-bold tracking-tight sm:text-3xl ${tone}`}>{value}</p>
      <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-navy-300">{label}</p>
    </div>
  )
}

export default function LandingPage() {
  const { t, language } = useI18n()
  const { data: stats } = useApi('/api/public/stats')
  const { data: education } = useApi('/api/public/education')

  const features = [
    { icon: Cpu, title: t('landing.featureIotTitle'), body: t('landing.featureIotBody'), tone: 'bg-mint-50 text-mint-700' },
    { icon: BellRing, title: t('landing.featureAlertsTitle'), body: t('landing.featureAlertsBody'), tone: 'bg-amber-50 text-amber-700' },
    { icon: ClipboardCheck, title: t('landing.featureFoodTitle'), body: t('landing.featureFoodBody'), tone: 'bg-sky-50 text-sky-700' },
    { icon: BrainCircuit, title: t('landing.featureAiTitle'), body: t('landing.featureAiBody'), tone: 'bg-violet-50 text-violet-700' },
    { icon: Users, title: t('landing.featureRbacTitle'), body: t('landing.featureRbacBody'), tone: 'bg-rose-50 text-rose-700' },
    { icon: Smartphone, title: t('landing.featureOfflineTitle'), body: t('landing.featureOfflineBody'), tone: 'bg-navy-50 text-navy-700' },
  ]

  const steps = [t('landing.step1'), t('landing.step2'), t('landing.step3'), t('landing.step4')]
  const topics = (education?.topics || []).slice(0, 3)

  return (
    <div className="min-h-screen bg-white">
      <PublicNav />

      <section className="relative overflow-hidden bg-navy-950">
        <div className="absolute inset-0 bg-grid opacity-40" />
        <div className="absolute inset-0 bg-radial-mint" />
        <div className="container-page relative grid gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-24">
          <div className="animate-slide-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-mint-400/25 bg-mint-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-mint-300">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-mint-400" />
              {t('landing.badge')}
            </span>
            <h1 className="mt-6 max-w-2xl text-balance font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[56px]">
              {t('landing.headline')}
            </h1>
            <p className="mt-4 font-display text-lg font-semibold text-mint-400 sm:text-xl">
              {t('landing.headlineAccent')}
            </p>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-navy-200 sm:text-base">
              {t('landing.subhead')}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/register" className="btn-primary px-6 py-3 text-sm">
                {t('landing.primaryCta')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/education"
                className="btn border border-white/15 bg-white/[0.06] px-6 py-3 text-sm text-white hover:bg-white/[0.12]"
              >
                <BookOpen className="h-4 w-4" />
                {t('landing.secondaryCta')}
              </Link>
            </div>
            <p className="mt-6 flex max-w-xl items-start gap-2 text-[11px] leading-relaxed text-navy-300">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-500" />
              {t('landing.trustNote')}
            </p>
          </div>

          <div className="relative animate-slide-up animate-delay-200">
            <div className="absolute -inset-4 rounded-[32px] bg-mint-500/10 blur-2xl" />
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-elevated backdrop-blur-xl sm:p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint-500 text-white">
                    <Gauge className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold text-white">{t('landing.previewTitle')}</p>
                    <p className="text-[9px] text-navy-300">{t('landing.live')}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/20">
                  <Wifi className="h-3 w-3" />
                  Live
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-navy-900/60 p-3.5">
                  <p className="text-[10px] text-navy-300">{t('landing.previewCold')}</p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">3.8°C</p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[9px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {t('landing.previewStable')}
                  </p>
                  <div className="mt-3 flex h-8 items-end gap-1">
                    {[38, 46, 42, 51, 44, 48, 40, 47, 43, 49, 41, 45].map((height, index) => (
                      <span
                        key={index}
                        className="flex-1 rounded-sm bg-gradient-to-t from-mint-600/30 to-mint-400"
                        style={{ height: `${height}%` }}
                      />
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.07] p-3.5">
                  <p className="text-[10px] text-amber-200/80">{t('landing.previewFood')}</p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">128</p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[9px] font-semibold text-amber-300">
                    <BellRing className="h-3 w-3" />
                    {t('landing.previewAlert')}
                  </p>
                  <div className="mt-3 space-y-1.5">
                    {['Milk · 2 days', 'Cooked rice · 1 day', 'Yoghurt · 3 days'].map((row) => (
                      <div key={row} className="flex items-center justify-between rounded-md bg-white/[0.05] px-2 py-1">
                        <span className="text-[9px] text-white/80">{row.split(' · ')[0]}</span>
                        <span className="text-[8px] text-amber-300">{row.split(' · ')[1]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-white/10 bg-navy-900/60 p-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] text-navy-300">{t('landing.previewRisk')}</p>
                  <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                    LOW · 18/100
                  </span>
                </div>
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-[18%] rounded-full bg-gradient-to-r from-emerald-400 to-mint-400" />
                </div>
                <p className="mt-2 text-[9px] leading-relaxed text-navy-400">
                  Explainable indicators from equipment telemetry. Not a food-safety verdict.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative border-t border-white/[0.07]">
          <div className="container-page grid grid-cols-2 gap-6 py-7 sm:grid-cols-4">
            <Stat value={stats?.organizations ?? '—'} label={t('landing.statsOrgs')} />
            <Stat value={stats?.monitored_devices ?? '—'} label={t('landing.statsDevices')} />
            <Stat value={stats?.readings_last_24h ?? '—'} label={t('landing.statsReadings')} />
            <Stat value={stats?.alerts_resolved ?? '—'} label={t('landing.statsAlerts')} />
          </div>
        </div>
      </section>

      <section id="features" className="container-page py-16 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mint-600">{t('landing.featuresEyebrow')}</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-navy-950 sm:text-4xl">
            {t('landing.featuresTitle')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-navy-500">{t('landing.featuresSubtitle')}</p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, body, tone }) => (
            <article key={title} className="card card-hover p-6">
              <span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}>
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-display text-base font-semibold text-navy-950">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-navy-500">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="border-y border-navy-100 bg-navy-50/50 py-16 lg:py-20">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mint-600">{t('landing.howEyebrow')}</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-navy-950 sm:text-4xl">
              {t('landing.howTitle')}
            </h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, index) => (
              <div key={step} className="card relative p-6">
                <span className="font-display text-3xl font-bold text-mint-200">0{index + 1}</span>
                <p className="mt-3 text-sm font-medium leading-relaxed text-navy-800">{step}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-mint-200 bg-white px-4 py-2 text-[11px] font-medium text-navy-600">
              <Cpu className="h-4 w-4 text-mint-600" />
              ESP32 · DS18B20 · HTTPS · role-based access
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-16 lg:py-20">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mint-600">{t('landing.educationEyebrow')}</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-navy-950 sm:text-4xl">
              {t('landing.educationTitle')}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-navy-500">{t('landing.educationBody')}</p>
            <Link to="/education" className="btn-secondary mt-6">
              <BookOpen className="h-4 w-4" />
              {t('landing.educationCta')}
            </Link>
            <div className="mt-6 flex flex-wrap gap-4 text-[11px] text-navy-500">
              <span className="inline-flex items-center gap-1.5">
                <Globe2 className="h-4 w-4 text-mint-600" />
                English &amp; Kiswahili
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-mint-600" />
                Public-good guidance
              </span>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {(topics.length
              ? topics
              : [
                  { id: '1', title_en: 'Temperature danger zone', title_sw: 'Eneo la hatari la joto', summary_en: 'Keep cold food cold and hot food hot. Verify with a calibrated probe.', summary_sw: 'Weka chakula baridi kuwa baridi na moto uwe moto. Thibitisha kwa kipimajoto.' },
                  { id: '2', title_en: 'Hand hygiene', title_sw: 'Usafi wa mikono', summary_en: 'Wash hands with soap and safe water for at least 20 seconds.', summary_sw: 'Osha mikono kwa sabuni na maji salama kwa sekunde 20.' },
                  { id: '3', title_en: 'Prevent cross-contamination', title_sw: 'Zuia uchafuzi mtambuka', summary_en: 'Separate raw meat from ready-to-eat food and clean surfaces.', summary_sw: 'Tenganisha nyama mbichi na chakula tayari kula.' },
                ]
            ).map((topic, index) => (
              <article key={topic.id} className="card card-hover flex flex-col p-5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-mint-50 text-mint-700">
                  {index === 0 ? <Thermometer className="h-4 w-4" /> : index === 1 ? <ShieldCheck className="h-4 w-4" /> : <ClipboardCheck className="h-4 w-4" />}
                </span>
                <h3 className="mt-3 font-display text-sm font-semibold leading-snug text-navy-950">
                  {language === 'sw' ? topic.title_sw : topic.title_en}
                </h3>
                <p className="mt-2 text-[11px] leading-relaxed text-navy-500">
                  {language === 'sw' ? topic.summary_sw : topic.summary_en}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="pilot" className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="container-page overflow-hidden rounded-3xl bg-navy-950 px-6 py-12 text-center shadow-elevated sm:px-12">
          <div className="mx-auto max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">{t('landing.ctaTitle')}</h2>
            <p className="mt-3 text-sm leading-relaxed text-navy-300">{t('landing.ctaBody')}</p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to="/register" className="btn-primary px-6 py-3">
                {t('landing.getStarted')}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/login" className="btn border border-white/15 bg-white/[0.06] px-6 py-3 text-white hover:bg-white/[0.12]">
                {t('landing.signIn')}
              </Link>
            </div>
            <p className="mt-6 text-[10px] leading-relaxed text-navy-400">{t('landing.footerDisclaimer')}</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-navy-100 bg-white">
        <div className="container-page grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Logo />
            <p className="mt-3 max-w-xs text-[11px] leading-relaxed text-navy-500">{t('landing.footerTagline')}</p>
            <p className="mt-3 text-[10px] text-navy-400">{t('landing.builtWith')}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-navy-900">{t('landing.footerProduct')}</p>
            <ul className="mt-3 space-y-2 text-[11px] text-navy-500">
              <li><a href="/#features" className="hover:text-navy-900">Monitoring</a></li>
              <li><a href="/#features" className="hover:text-navy-900">Alerts &amp; actions</a></li>
              <li><a href="/#features" className="hover:text-navy-900">Risk analytics</a></li>
              <li><Link to="/register" className="hover:text-navy-900">Get started</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-navy-900">{t('landing.footerResources')}</p>
            <ul className="mt-3 space-y-2 text-[11px] text-navy-500">
              <li><Link to="/education" className="hover:text-navy-900">{t('education.title')}</Link></li>
              <li><a href="/docs" className="hover:text-navy-900">{t('footer.docs')}</a></li>
              <li><a href="/api/health" className="hover:text-navy-900">System health</a></li>
            </ul>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-navy-900">{t('landing.footerLegal')}</p>
            <p className="mt-3 text-[10px] leading-relaxed text-navy-500">{t('landing.footerDisclaimer')}</p>
          </div>
        </div>
        <div className="border-t border-navy-100 py-4">
          <div className="container-page flex flex-col gap-2 text-[10px] text-navy-400 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} Food Safety Control. {t('footer.rights')}</p>
            <p>{t('footer.version')}</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
