import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  Gauge,
  Plus,
  Thermometer,
  Wrench,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import Badge from '../components/Badge'
import EmptyState from '../components/EmptyState'
import TrendChart from '../components/TrendChart'
import { CardSkeleton } from '../components/Loading'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../lib/i18n'
import { useApi, usePolling } from '../lib/useApi'
import { formatDate, formatTemp, formatTime, relativeTime, riskColor, titleCase } from '../lib/utils'

export default function DashboardPage() {
  const { user } = useAuth()
  const { t, language } = useI18n()
  const { data, loading, reload } = useApi('/api/dashboard/summary', { deps: [user?.organization_id] })
  usePolling(reload, 30000)

  const kpis = data?.kpis || {}
  const hour = new Date().getHours()
  const timeOfDay = hour < 12 ? t('dash.morning') : hour < 18 ? t('dash.afternoon') : t('dash.evening')
  const firstName = (user?.full_name || '').split(' ')[0] || 'there'

  const trend = (data?.temperature_trend || []).map((point) => ({
    ...point,
    label: point.reading_count ? point.label : point.label,
  }))

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.overview')}
        title={t('dash.greeting', { time: timeOfDay, name: firstName })}
        subtitle={t('dash.subtitle')}
        actions={
          <>
            <span className="inline-flex items-center gap-2 rounded-lg border border-mint-200 bg-mint-50 px-3 py-2 text-[11px] font-semibold text-mint-700">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-mint-500" />
              {t('dash.liveNow')}
            </span>
            <Link to="/alerts" className="btn-secondary">
              <BellRing className="h-4 w-4" />
              {t('dash.reviewAlerts')}
            </Link>
          </>
        }
      />

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <CardSkeleton key={index} className="h-32" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t('dash.totalDevices')}
              value={kpis.total_devices ?? 0}
              icon={Cpu}
              tone="navy"
              hint={`${kpis.online_devices ?? 0} ${t('dash.online').toLowerCase()} · ${kpis.offline_devices ?? 0} ${t('devices.offline').toLowerCase()}`}
              onClick={() => undefined}
            />
            <StatCard
              label={t('dash.online')}
              value={kpis.online_devices ?? 0}
              icon={CheckCircle2}
              tone="mint"
              hint={`${kpis.devices_out_of_range ?? 0} ${t('dash.outOfRange')}`}
            />
            <StatCard
              label={t('dash.activeAlerts')}
              value={kpis.active_alerts ?? 0}
              icon={BellRing}
              tone={kpis.critical_alerts ? 'red' : 'amber'}
              hint={`${kpis.critical_alerts ?? 0} ${t('alerts.critical').toLowerCase()}`}
            />
            <StatCard
              label={t('dash.readings24')}
              value={(kpis.readings_24h ?? 0).toLocaleString()}
              icon={Thermometer}
              tone="sky"
              hint={kpis.average_temperature_c !== null ? `${formatTemp(kpis.average_temperature_c)} avg` : t('dash.noReadings')}
            />
            <StatCard
              label={t('dash.foodTracked')}
              value={kpis.tracked_food_items ?? 0}
              icon={Boxes}
              tone="mint"
              hint={`${kpis.expiring_soon ?? 0} ${t('dash.expiring').toLowerCase()}`}
            />
            <StatCard
              label={t('dash.expiring')}
              value={kpis.expiring_soon ?? 0}
              icon={AlertTriangle}
              tone={(kpis.expiring_soon ?? 0) > 0 ? 'amber' : 'navy'}
              hint={t('food.expiring')}
            />
            <StatCard
              label={t('dash.openActions')}
              value={kpis.open_corrective_actions ?? 0}
              icon={Wrench}
              tone={(kpis.open_corrective_actions ?? 0) > 0 ? 'amber' : 'mint'}
              hint={t('alerts.actionsTab')}
            />
            <StatCard
              label={t('dash.inspections')}
              value={kpis.scheduled_inspections ?? 0}
              icon={ClipboardCheck}
              tone="sky"
              hint={
                kpis.inspection_completion_percent !== null
                  ? `${kpis.inspection_completion_percent}% ${t('dash.completion').toLowerCase()}`
                  : t('insp.scheduled')
              }
            />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
            <section className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-navy-950">{t('dash.temperatureTrend')}</h2>
                  <p className="mt-0.5 text-[11px] text-navy-400">
                    {t('monitor.unitsNote')}
                  </p>
                </div>
                <Link to="/monitoring" className="btn-ghost btn-sm">
                  {t('dash.viewMonitoring')}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4">
                <TrendChart
                  data={trend}
                  labelKey="label"
                  min={-25}
                  max={20}
                  height={290}
                />
              </div>
            </section>

            <section className="card flex flex-col p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('dash.recentAlerts')}</h2>
                <Link to="/alerts" className="text-[11px] font-semibold text-mint-600 hover:text-mint-700">
                  {t('common.viewAll')}
                </Link>
              </div>
              <div className="mt-3 flex-1 divide-y divide-navy-50">
                {!data?.recent_alerts?.length && (
                  <EmptyState
                    icon={CheckCircle2}
                    title={t('dash.noAlerts')}
                    body={t('dash.noAlertsBody')}
                    className="py-10"
                  />
                )}
                {(data?.recent_alerts || []).map((alert) => (
                  <Link to="/alerts" key={alert.id} className="flex gap-3 py-3 transition hover:opacity-80">
                    <span
                      className={`mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                        alert.severity === 'critical'
                          ? 'bg-red-50 text-red-600'
                          : alert.severity === 'warning'
                            ? 'bg-amber-50 text-amber-600'
                            : 'bg-sky-50 text-sky-600'
                      }`}
                    >
                      <AlertTriangle className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-navy-900">{alert.title}</p>
                        <Badge status={alert.severity}>{titleCase(alert.severity)}</Badge>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-navy-500">{alert.message}</p>
                      <p className="mt-1 text-[10px] text-navy-400">
                        {alert.device_name || '—'} · {relativeTime(alert.created_at, t)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('dash.deviceStatus')}</h2>
                <Link to="/devices" className="text-[11px] font-semibold text-mint-600 hover:text-mint-700">
                  {t('common.viewAll')}
                </Link>
              </div>
              <div className="mt-3 space-y-2.5">
                {!(data?.devices || []).length && (
                  <p className="py-6 text-center text-xs text-navy-400">{t('devices.noDevices')}</p>
                )}
                {(data?.devices || []).map((device) => (
                  <div key={device.id} className="flex items-center justify-between gap-3 rounded-xl border border-navy-50 bg-navy-50/30 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-900">{device.name}</p>
                      <p className="text-[10px] text-navy-400">{device.location_name || device.device_code}</p>
                    </div>
                    <div className="text-right">
                      <p className={`font-display text-sm font-bold ${device.out_of_range ? 'text-red-600' : 'text-navy-900'}`}>
                        {formatTemp(device.latest_temperature_c)}
                      </p>
                      <Badge status={device.status} className="mt-0.5">
                        {t(
                          device.status === 'online'
                            ? 'devices.online'
                            : device.status === 'offline'
                              ? 'devices.offline'
                              : device.status === 'never_connected'
                                ? 'devices.never'
                                : 'devices.inactive',
                        )}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('dash.expiringFood')}</h2>
                <Link to="/food" className="text-[11px] font-semibold text-mint-600 hover:text-mint-700">
                  {t('common.viewAll')}
                </Link>
              </div>
              <div className="mt-3 space-y-2.5">
                {!(data?.expiring_food || []).length && (
                  <p className="py-6 text-center text-xs text-navy-400">{t('food.noItems')}</p>
                )}
                {(data?.expiring_food || []).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-navy-50 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-900">{item.name}</p>
                      <p className="text-[10px] text-navy-400">
                        {item.location_name || item.category_name || '—'} · {item.quantity} {item.unit}
                      </p>
                    </div>
                    <Badge status={item.days_to_expiry <= 0 ? 'expired' : 'warning'}>
                      {item.days_to_expiry <= 0
                        ? t('food.overdueBy', { count: Math.abs(item.days_to_expiry) })
                        : t('food.daysLeft', { count: item.days_to_expiry })}
                    </Badge>
                  </div>
                ))}
              </div>
            </section>

            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('dash.recentReadings')}</h2>
                <Link to="/monitoring" className="text-[11px] font-semibold text-mint-600 hover:text-mint-700">
                  {t('common.viewAll')}
                </Link>
              </div>
              <div className="mt-3 divide-y divide-navy-50">
                {!(data?.recent_readings || []).length && (
                  <p className="py-6 text-center text-xs text-navy-400">{t('dash.noReadings')}</p>
                )}
                {(data?.recent_readings || []).map((reading) => (
                  <div key={reading.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-900">{reading.device_name || reading.device_code}</p>
                      <p className="text-[10px] text-navy-400">{formatTime(reading.recorded_at, language)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {reading.is_anomaly && <Badge status="warning">Anomaly</Badge>}
                      <span className="font-display text-sm font-bold text-navy-900">{formatTemp(reading.temperature_c)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.4fr]">
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('dash.upcoming')}</h2>
                <Link to="/inspections" className="text-[11px] font-semibold text-mint-600 hover:text-mint-700">
                  {t('common.viewAll')}
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {!(data?.upcoming_inspections || []).length && (
                  <p className="py-6 text-center text-xs text-navy-400">{t('insp.noInspections')}</p>
                )}
                {(data?.upcoming_inspections || []).map((inspection) => (
                  <div key={inspection.id} className="flex items-center gap-3 rounded-xl border border-navy-50 px-3 py-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-50 text-sky-600">
                      <CalendarClock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-navy-900">{formatDate(inspection.scheduled_for, language)}</p>
                      <p className="text-[10px] text-navy-400">{titleCase(inspection.status)}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-navy-300" />
                  </div>
                ))}
              </div>
            </section>

            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('dash.activity')}</h2>
                <Link to="/audit" className="text-[11px] font-semibold text-mint-600 hover:text-mint-700">
                  {t('common.viewAll')}
                </Link>
              </div>
              <div className="mt-3 divide-y divide-navy-50">
                {!(data?.recent_activity || []).length && (
                  <p className="py-6 text-center text-xs text-navy-400">{t('audit.noLogs')}</p>
                )}
                {(data?.recent_activity || []).map((log) => (
                  <div key={log.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-navy-900">{titleCase(log.action)}</p>
                      <p className="text-[10px] text-navy-400">
                        {log.user_name} · {log.entity_type}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-navy-400">{relativeTime(log.created_at, t)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="mt-5 card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-navy-950">{t('dash.quickActions')}</h2>
                <p className="mt-0.5 text-[11px] text-navy-400">{t('dash.systemClear')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/devices" className="btn-secondary btn-sm">
                  <Plus className="h-3.5 w-3.5" />
                  {t('dash.addDevice')}
                </Link>
                <Link to="/food" className="btn-secondary btn-sm">
                  <Boxes className="h-3.5 w-3.5" />
                  {t('dash.addFood')}
                </Link>
                <Link to="/inspections" className="btn-secondary btn-sm">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  {t('dash.startInspection')}
                </Link>
                <Link to="/analytics" className="btn-primary btn-sm">
                  <Gauge className="h-3.5 w-3.5" />
                  {t('nav.analytics')}
                </Link>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
