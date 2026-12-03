import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  BrainCircuit,
  Download,
  Gauge,
  Info,
  ShieldAlert,
  Sparkles,
  Thermometer,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import PageHeader from '../components/PageHeader'
import Badge from '../components/Badge'
import EmptyState from '../components/EmptyState'
import TrendChart from '../components/TrendChart'
import { PageLoader } from '../components/Loading'
import { Select } from '../components/FormField'
import { useI18n } from '../lib/i18n'
import { useToast } from '../contexts/ToastContext'
import { useApi } from '../lib/useApi'
import { api } from '../lib/api'
import { cn, formatDateTime, formatTemp, relativeTime, riskColor, titleCase } from '../lib/utils'

const WINDOWS = [
  { value: '7', key: 'analytics.7days' },
  { value: '14', key: 'analytics.14days' },
  { value: '30', key: 'analytics.30days' },
]

const LEVEL_COLORS = {
  low: '#10B981',
  medium: '#F59E0B',
  high: '#F97316',
  critical: '#EF4444',
}

function RiskGauge({ score, level }) {
  const tone = riskColor(level)
  const circumference = 2 * Math.PI * 52
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference
  return (
    <div className="relative grid h-40 w-40 place-items-center">
      <svg viewBox="0 0 120 120" className="h-40 w-40 -rotate-90">
        <circle cx="60" cy="60" r="52" fill="none" stroke="#EEF3F8" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r="52"
          fill="none"
          stroke={tone.hex}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute text-center">
        <p className="font-display text-3xl font-bold text-navy-950">{score}</p>
        <p className={cn('text-[10px] font-bold uppercase tracking-wider', tone.text)}>{titleCase(level)}</p>
      </div>
    </div>
  )
}

export default function AnalyticsPage() {
  const { t, language } = useI18n()
  const { addToast } = useToast()
  const [days, setDays] = useState('7')
  const { data, loading, reload } = useApi(`/api/analytics/overview?days=${days}`, { deps: [days] })

  const distribution = useMemo(
    () =>
      ['low', 'medium', 'high', 'critical'].map((level) => ({
        level,
        label: titleCase(level),
        count: data?.risk_summary?.[level] ?? 0,
        color: LEVEL_COLORS[level],
      })),
    [data],
  )

  const trend = (data?.trend || []).map((row) => ({ ...row, label: row.date?.slice(5) }))

  const exportRisk = async () => {
    try {
      await api.download(`/api/analytics/export/risk.csv?hours=${Number(days) * 24}`)
      addToast(t('toast.downloaded'))
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  const risks = data?.device_risks || []
  const hasData = Boolean(data)

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.intelligence')}
        title={t('analytics.title')}
        subtitle={t('analytics.subtitle')}
        actions={
          <>
            <Select value={days} onChange={(event) => setDays(event.target.value)} className="w-auto">
              {WINDOWS.map((window) => (
                <option key={window.value} value={window.value}>{t(window.key)}</option>
              ))}
            </Select>
            <button type="button" onClick={exportRisk} className="btn-secondary">
              <Download className="h-4 w-4" />
              {t('analytics.export')}
            </button>
            <button type="button" onClick={reload} className="btn-primary">
              <Sparkles className="h-4 w-4" />
              {t('common.refresh')}
            </button>
          </>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] leading-relaxed text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong className="font-semibold">{t('analytics.disclaimerTitle')}</strong>{' '}
          {data?.disclaimer || t('analytics.disclaimer')}
        </p>
      </div>

      {loading && !data ? (
        <PageLoader />
      ) : !hasData ? (
        <div className="card">
          <EmptyState icon={BrainCircuit} title={t('analytics.noRisks')} body={t('analytics.noRisksBody')} />
        </div>
      ) : (
        <>
          <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
            <section className="card flex flex-col items-center p-6">
              <div className="flex w-full items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('analytics.overallRisk')}</h2>
                <Badge status={data.overall_risk_level}>{titleCase(data.overall_risk_level)}</Badge>
              </div>
              <div className="my-4">
                <RiskGauge score={Math.round(data.overall_risk_score)} level={data.overall_risk_level} />
              </div>
              <p className="text-center text-[11px] leading-relaxed text-navy-400">
                {t('analytics.disclaimer')}
              </p>
              <div className="mt-4 grid w-full grid-cols-3 gap-2 border-t border-navy-100 pt-4 text-center">
                <div>
                  <p className="font-display text-lg font-bold text-navy-950">{data.device_count}</p>
                  <p className="text-[9px] uppercase tracking-wide text-navy-400">{t('analytics.devicesAnalyzed')}</p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-navy-950">{data.reading_count?.toLocaleString()}</p>
                  <p className="text-[9px] uppercase tracking-wide text-navy-400">{t('analytics.metricsReadings')}</p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-navy-950">{formatTemp(data.average_temperature_c)}</p>
                  <p className="text-[9px] uppercase tracking-wide text-navy-400">{t('dash.avgTemp')}</p>
                </div>
              </div>
            </section>

            <section className="card p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('analytics.riskDistribution')}</h2>
                <span className="text-[10px] text-navy-400">{t('analytics.window')}: {days} {t('common.daysAgo', { count: '' }).replace(' ago', '')}</span>
              </div>
              <div className="mt-4" style={{ height: 220 }}>
                <ResponsiveContainer>
                  <BarChart data={distribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 6" stroke="#E2EBF3" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#648EAF', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#648EAF', fontSize: 11 }} />
                    <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E2EBF3' }} />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {distribution.map((entry) => (
                        <Cell key={entry.level} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {distribution.map((entry) => (
                  <div key={entry.level} className="rounded-lg bg-navy-50/60 px-2.5 py-2">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-navy-400">{entry.label}</p>
                    <p className="font-display text-base font-bold" style={{ color: entry.color }}>{entry.count}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('analytics.trend')}</h2>
                <TrendingUp className="h-4 w-4 text-mint-600" />
              </div>
              <TrendChart data={trend} labelKey="label" min={-25} max={20} height={280} showMinMax />
            </section>

            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('analytics.recommendedActions')}</h2>
                <Sparkles className="h-4 w-4 text-mint-600" />
              </div>
              <ul className="mt-3 space-y-2">
                {(data.recommendations || []).map((item, index) => (
                  <li key={index} className="flex gap-2 rounded-lg border border-navy-50 bg-navy-50/40 px-3 py-2.5">
                    <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-mint-500 text-[9px] font-bold text-white">
                      {index + 1}
                    </span>
                    <p className="text-[11px] leading-relaxed text-navy-700">{item}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('analytics.deviceRisk')}</h2>
                <span className="text-[11px] text-navy-400">{t('analytics.devicesAnalyzed')}: {risks.length}</span>
              </div>
              {!risks.length ? (
                <EmptyState icon={Gauge} title={t('analytics.noRisks')} body={t('analytics.noRisksBody')} />
              ) : (
                <div className="divide-y divide-navy-50">
                  {risks.map((risk) => {
                    const tone = riskColor(risk.risk_level)
                    const topFactor = risk.factors?.[0]
                    return (
                      <div key={risk.device_id} className="px-5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-navy-900">{risk.device_name}</p>
                            <p className="text-[10px] text-navy-400">
                              {risk.device_code} · {risk.location_name || '—'} · {formatTemp(risk.latest_temperature_c)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge status={risk.risk_level}>{titleCase(risk.risk_level)}</Badge>
                            <span className={cn('font-display text-lg font-bold', tone.text)}>{risk.risk_score}</span>
                          </div>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-100">
                          <div className={cn('h-full rounded-full', tone.dot)} style={{ width: `${Math.min(100, risk.risk_score)}%` }} />
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[10px] text-navy-500 sm:grid-cols-4">
                          <p>{t('analytics.metricsExceedance')}: <span className="font-semibold text-navy-800">{risk.metrics?.exceedance_percent}%</span></p>
                          <p>{t('analytics.metricsAnomalies')}: <span className="font-semibold text-navy-800">{risk.metrics?.anomaly_count}</span></p>
                          <p>{t('analytics.degreeHours')}: <span className="font-semibold text-navy-800">{risk.metrics?.high_degree_hours}</span></p>
                          <p>{t('analytics.metricsStale')}: <span className="font-semibold text-navy-800">{risk.metrics?.stale_minutes}m</span></p>
                        </div>
                        {topFactor && (
                          <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-navy-50/60 px-3 py-2 text-[10px] leading-relaxed text-navy-600">
                            <Info className="mt-0.5 h-3 w-3 shrink-0 text-navy-400" />
                            <span><strong className="font-semibold text-navy-800">{topFactor.label}:</strong> {topFactor.detail}</span>
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            <div className="space-y-5">
              <section className="card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-navy-950">{t('analytics.failurePatterns')}</h2>
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                </div>
                {!(data.failure_patterns || []).length ? (
                  <p className="mt-3 py-4 text-center text-xs text-navy-400">{t('analytics.noFactors')}</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {data.failure_patterns.map((pattern, index) => (
                      <div key={index} className="flex items-center justify-between gap-2 rounded-lg border border-navy-50 px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-navy-900">{pattern.device_name}</p>
                          <p className="text-[10px] text-navy-400">{titleCase(pattern.alert_type)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-display text-sm font-bold text-navy-900">{pattern.count}</span>
                          <Badge status={pattern.indicator === 'recurring' ? 'warning' : 'info'}>
                            {titleCase(pattern.indicator)}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-navy-950">{t('analytics.recentAnomalies')}</h2>
                  <Thermometer className="h-4 w-4 text-sky-600" />
                </div>
                {!(data.recent_anomalies || []).length ? (
                  <p className="mt-3 py-4 text-center text-xs text-navy-400">{t('monitor.allNormal')}</p>
                ) : (
                  <div className="mt-3 divide-y divide-navy-50">
                    {data.recent_anomalies.map((row) => (
                      <div key={row.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-navy-900">{formatTemp(row.temperature_c)}</p>
                          <p className="text-[10px] text-navy-400">{formatDateTime(row.recorded_at, language)}</p>
                        </div>
                        <span className="text-[10px] text-navy-400">{relativeTime(row.recorded_at, t)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card p-5">
                <div className="flex items-center gap-2">
                  <BrainCircuit className="h-4 w-4 text-violet-600" />
                  <h2 className="font-display text-base font-semibold text-navy-950">{t('analytics.modelInfo')}</h2>
                </div>
                <p className="mt-2 text-xs font-semibold text-navy-800">
                  {data.model?.name} v{data.model?.version}
                </p>
                <ul className="mt-2 space-y-1">
                  {(data.model?.methods || []).map((method) => (
                    <li key={method} className="flex items-start gap-1.5 text-[10px] leading-relaxed text-navy-500">
                      <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-mint-500" />
                      {method}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-900">
                  {t('analytics.disclaimer')}
                </p>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
