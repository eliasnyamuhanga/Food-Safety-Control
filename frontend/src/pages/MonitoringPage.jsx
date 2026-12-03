import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Activity, AlertTriangle, ArrowDown, ArrowUp, Download, Droplets, RefreshCw, Thermometer } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import Badge from '../components/Badge'
import EmptyState from '../components/EmptyState'
import TrendChart from '../components/TrendChart'
import { Field, Select } from '../components/FormField'
import { PageLoader } from '../components/Loading'
import { useI18n } from '../lib/i18n'
import { useToast } from '../contexts/ToastContext'
import { useApi, usePolling } from '../lib/useApi'
import { api } from '../lib/api'
import { formatDateTime, formatTemp, formatTime, relativeTime, titleCase } from '../lib/utils'

const WINDOWS = [
  { value: '24', labelKey: 'monitor.24h', days: 1 },
  { value: '168', labelKey: 'monitor.7d', days: 7 },
  { value: '720', labelKey: 'monitor.30d', days: 30 },
]

export default function MonitoringPage() {
  const { t, language } = useI18n()
  const { addToast } = useToast()
  const [params, setParams] = useSearchParams()
  const deviceId = params.get('device') || ''
  const hours = params.get('hours') || '24'

  const { data: devices, loading: devicesLoading } = useApi('/api/devices', { deps: [] })
  const selectedId = deviceId || (devices?.[0]?.id ? String(devices[0].id) : '')
  const device = (devices || []).find((row) => String(row.id) === String(selectedId))

  const readingsPath = selectedId
    ? `/api/devices/${selectedId}/readings?hours=${hours}&limit=${hours === '24' ? 500 : 2000}`
    : ''
  const {
    data: readings,
    loading: readingsLoading,
    reload,
  } = useApi(readingsPath, { enabled: Boolean(readingsPath), deps: [selectedId, hours] })
  usePolling(reload, 30000, Boolean(readingsPath))

  useEffect(() => {
    if (!deviceId && devices?.length) {
      setParams({ device: String(devices[0].id), hours }, { replace: true })
    }
  }, [deviceId, devices, hours, setParams])

  const list = readings || []
  const stats = useMemo(() => {
    const values = list.map((row) => Number(row.temperature_c)).filter((value) => !Number.isNaN(value))
    if (!values.length) return { avg: null, min: null, max: null, anomalies: 0, latest: null }
    return {
      avg: values.reduce((sum, value) => sum + value, 0) / values.length,
      min: Math.min(...values),
      max: Math.max(...values),
      anomalies: list.filter((row) => row.is_anomaly).length,
      latest: list[list.length - 1],
    }
  }, [list])

  const chartData = useMemo(
    () =>
      list.map((row) => ({
        label: hours === '24' ? formatTime(row.recorded_at, language) : formatDateTime(row.recorded_at, language),
        temperature: row.temperature_c,
        is_anomaly: row.is_anomaly,
      })),
    [list, hours, language],
  )

  const exportReadings = async () => {
    try {
      await api.download(`/api/readings/export.csv?days=${hours === '24' ? 1 : hours === '168' ? 7 : 30}`)
      addToast(t('toast.downloaded'))
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.operations')}
        title={t('monitor.title')}
        subtitle={t('monitor.subtitle')}
        actions={
          <>
            <button type="button" onClick={reload} className="btn-secondary" disabled={!readingsPath}>
              <RefreshCw className={`h-4 w-4 ${readingsLoading ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </button>
            <button type="button" onClick={exportReadings} className="btn-primary">
              <Download className="h-4 w-4" />
              {t('monitor.export')}
            </button>
          </>
        }
      />

      {devicesLoading && <PageLoader label={t('common.loading')} />}

      {!devicesLoading && !(devices || []).length && (
        <div className="card">
          <EmptyState
            icon={Thermometer}
            title={t('devices.noDevices')}
            body={t('devices.noDevicesBody')}
            action={
              <a href="/devices" className="btn-primary">
                {t('devices.add')}
              </a>
            }
          />
        </div>
      )}

      {Boolean((devices || []).length) && (
        <>
          <div className="card mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
              <Field label={t('monitor.selectDevice')}>
                <Select
                  value={selectedId}
                  onChange={(event) => setParams({ device: event.target.value, hours })}
                >
                  {(devices || []).map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name} · {row.location_name || row.device_code}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('monitor.window')}>
                <Select value={hours} onChange={(event) => setParams({ device: selectedId, hours: event.target.value })}>
                  {WINDOWS.map((window) => (
                    <option key={window.value} value={window.value}>
                      {t(window.labelKey)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {device && (
              <div className="flex items-center gap-2 text-[11px]">
                <Badge status={device.status} dot>
                  {t(device.status === 'online' ? 'devices.online' : device.status === 'offline' ? 'devices.offline' : device.status === 'never_connected' ? 'devices.never' : 'devices.inactive')}
                </Badge>
                <span className="text-navy-400">
                  {t('devices.lastSeen')}: {relativeTime(device.last_seen_at, t)}
                </span>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">{t('monitor.current')}</p>
                <Thermometer className="h-4 w-4 text-mint-600" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-navy-950">{formatTemp(stats.latest?.temperature_c ?? device?.latest_temperature_c)}</p>
              <p className="mt-1 text-[11px] text-navy-400">{stats.latest ? formatDateTime(stats.latest.recorded_at, language) : t('devices.noData')}</p>
            </div>
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">{t('monitor.avg')}</p>
                <Activity className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-navy-950">{formatTemp(stats.avg)}</p>
              <p className="mt-1 text-[11px] text-navy-400">{list.length} {t('common.readings')}</p>
            </div>
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">{t('monitor.min')} / {t('monitor.max')}</p>
                <ArrowDown className="h-4 w-4 text-blue-500" />
              </div>
              <p className="mt-2 font-display text-2xl font-bold text-navy-950">
                {formatTemp(stats.min)} <span className="text-navy-300">/</span> {formatTemp(stats.max)}
              </p>
              <p className="mt-1 text-[11px] text-navy-400">{t('common.range')} · °C</p>
            </div>
            <div className="card p-5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">{t('monitor.anomalies')}</p>
                <AlertTriangle className={`h-4 w-4 ${stats.anomalies ? 'text-amber-500' : 'text-navy-300'}`} />
              </div>
              <p className="mt-2 font-display text-3xl font-bold text-navy-950">{stats.anomalies}</p>
              <p className="mt-1 text-[11px] text-navy-400">{stats.anomalies ? t('analytics.recentAnomalies') : t('monitor.allNormal')}</p>
            </div>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.65fr_1fr]">
            <section className="card p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('monitor.chartTitle')}</h2>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-mint-600">
                  <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-mint-500" />
                  {t('monitor.live')}
                </span>
              </div>
              <TrendChart
                data={chartData}
                dataKey="temperature"
                min={-30}
                max={20}
                alertMin={device?.alert_min_c}
                alertMax={device?.alert_max_c}
                height={330}
              />
              <p className="mt-2 text-[10px] leading-relaxed text-navy-400">{t('monitor.unitsNote')}</p>
            </section>

            <div className="space-y-5">
              <section className="card p-5">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('monitor.thresholds')}</h2>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700">{t('monitor.min')}</p>
                    <p className="mt-1 font-display text-xl font-bold text-navy-950">{formatTemp(device?.alert_min_c)}</p>
                  </div>
                  <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700">{t('monitor.max')}</p>
                    <p className="mt-1 font-display text-xl font-bold text-navy-950">{formatTemp(device?.alert_max_c)}</p>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5 text-[11px] text-navy-500">
                  <p className="flex justify-between"><span>{t('devices.interval')}</span><span className="font-semibold text-navy-800">{device?.reading_interval_seconds}s</span></p>
                  <p className="flex justify-between"><span>{t('devices.offlineAfter')}</span><span className="font-semibold text-navy-800">{device?.offline_after_minutes} min</span></p>
                  <p className="flex justify-between"><span>{t('devices.model')}</span><span className="font-semibold text-navy-800">{device?.model || '—'}</span></p>
                </div>
              </section>

              <section className="card p-5">
                <h2 className="font-display text-base font-semibold text-navy-950">{t('monitor.sensorStatus')}</h2>
                <div className="mt-3 space-y-2">
                  {(device?.sensors || []).map((sensor) => (
                    <div key={sensor.id} className="flex items-center justify-between gap-2 rounded-xl border border-navy-50 px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="grid h-7 w-7 place-items-center rounded-lg bg-mint-50 text-mint-700">
                          <Droplets className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-navy-900">{sensor.label}</p>
                          <p className="text-[10px] text-navy-400">{sensor.sensor_code}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-navy-900">{formatTemp(sensor.last_value)}</p>
                        <Badge status={sensor.status === 'active' ? 'online' : 'offline'}>{titleCase(sensor.status)}</Badge>
                      </div>
                    </div>
                  ))}
                  {!(device?.sensors || []).length && <p className="py-4 text-center text-xs text-navy-400">{t('common.noData')}</p>}
                </div>
              </section>
            </div>
          </div>

          <section className="card mt-5 overflow-hidden">
            <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4">
              <h2 className="font-display text-base font-semibold text-navy-950">{t('monitor.tableTitle')}</h2>
              <span className="text-[11px] text-navy-400">{list.length} {t('common.readings')}</span>
            </div>
            {!list.length && !readingsLoading ? (
              <EmptyState icon={Thermometer} title={t('monitor.noReadings')} body={t('monitor.noReadingsBody')} />
            ) : (
              <div className="table-wrap max-h-[420px] overflow-y-auto">
                <table className="data-table">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th>{t('monitor.time')}</th>
                      <th>{t('monitor.temp')}</th>
                      <th>{t('monitor.source')}</th>
                      <th>{t('monitor.anomaly')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...list].reverse().map((reading) => (
                      <tr key={reading.id}>
                        <td className="whitespace-nowrap">{formatDateTime(reading.recorded_at, language)}</td>
                        <td>
                          <span className={`font-display font-bold ${reading.temperature_c > (device?.alert_max_c ?? 5) ? 'text-red-600' : 'text-navy-900'}`}>
                            {formatTemp(reading.temperature_c)}
                          </span>
                        </td>
                        <td className="capitalize">{reading.source}</td>
                        <td>
                          {reading.is_anomaly ? <Badge status="warning">{t('monitor.anomaly')}</Badge> : <Badge status="low">OK</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
