import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Cpu,
  KeyRound,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Thermometer,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import Badge from '../components/Badge'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import { Field, Select } from '../components/FormField'
import { PageLoader, Spinner } from '../components/Loading'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../lib/i18n'
import { useToast } from '../contexts/ToastContext'
import { useApi } from '../lib/useApi'
import { api } from '../lib/api'
import { formatTemp, relativeTime, titleCase } from '../lib/utils'

const EMPTY_FORM = {
  device_code: '',
  name: '',
  location_id: '',
  model: 'ESP32',
  alert_min_c: '',
  alert_max_c: '5',
  reading_interval_seconds: '60',
  offline_after_minutes: '15',
  organization_id: '',
}

function statusKey(status) {
  return status === 'online'
    ? 'devices.online'
    : status === 'offline'
      ? 'devices.offline'
      : status === 'never_connected'
        ? 'devices.never'
        : 'devices.inactive'
}

export default function DevicesPage() {
  const { user } = useAuth()
  const { t } = useI18n()
  const { addToast } = useToast()
  const isManager = ['super_admin', 'business_owner'].includes(user?.role?.slug)
  const isSuper = user?.role?.slug === 'super_admin'

  const { data: devices, loading, reload } = useApi('/api/devices', { deps: [user?.organization_id] })
  const { data: locations } = useApi('/api/locations', { deps: [user?.organization_id] })
  const { data: organizations } = useApi('/api/organizations', { enabled: isSuper, deps: [isSuper] })

  const [createOpen, setCreateOpen] = useState(false)
  const [editDevice, setEditDevice] = useState(null)
  const [secret, setSecret] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [editForm, setEditForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    const rows = devices || []
    if (!term) return rows
    return rows.filter(
      (row) =>
        row.name.toLowerCase().includes(term) ||
        row.device_code.toLowerCase().includes(term) ||
        (row.location_name || '').toLowerCase().includes(term),
    )
  }, [devices, search])

  const locationOptions = locations || []

  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      organization_id: isSuper ? (organizations?.[0]?.id ?? '') : '',
      location_id: locationOptions[0]?.id ?? '',
    })
    setError('')
    setCreateOpen(true)
  }

  const openEdit = (device) => {
    setEditForm({
      id: device.id,
      name: device.name,
      location_id: device.location_id ?? '',
      alert_min_c: device.alert_min_c ?? '',
      alert_max_c: device.alert_max_c,
      reading_interval_seconds: device.reading_interval_seconds,
      offline_after_minutes: device.offline_after_minutes,
      is_active: device.is_active,
    })
    setError('')
    setEditDevice(device)
  }

  const createDevice = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const payload = {
        device_code: form.device_code.trim().toUpperCase(),
        name: form.name.trim(),
        location_id: form.location_id ? Number(form.location_id) : null,
        model: form.model.trim() || 'ESP32',
        alert_min_c: form.alert_min_c === '' ? null : Number(form.alert_min_c),
        alert_max_c: Number(form.alert_max_c),
        reading_interval_seconds: Number(form.reading_interval_seconds),
        offline_after_minutes: Number(form.offline_after_minutes),
      }
      if (isSuper && form.organization_id) payload.organization_id = Number(form.organization_id)
      const response = await api.post('/api/devices', payload)
      setCreateOpen(false)
      setSecret({ device: response.device, key: response.device_key })
      addToast(t('devices.created'))
      reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const saveEdit = async (event) => {
    event.preventDefault()
    if (!editDevice) return
    setError('')
    setBusy(true)
    try {
      await api.patch(`/api/devices/${editDevice.id}`, {
        name: editForm.name.trim(),
        location_id: editForm.location_id ? Number(editForm.location_id) : null,
        alert_min_c: editForm.alert_min_c === '' ? null : Number(editForm.alert_min_c),
        alert_max_c: Number(editForm.alert_max_c),
        reading_interval_seconds: Number(editForm.reading_interval_seconds),
        offline_after_minutes: Number(editForm.offline_after_minutes),
        is_active: editForm.is_active,
      })
      setEditDevice(null)
      addToast(t('devices.updated'))
      reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const rotateKey = async (device) => {
    if (!window.confirm(t('devices.rotateConfirm'))) return
    setBusy(true)
    try {
      const response = await api.post(`/api/devices/${device.id}/rotate-key`)
      setSecret({ device, key: response.device_key })
      addToast(t('devices.keyRotated'))
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const deactivate = async (device) => {
    if (!window.confirm(t('devices.deleteConfirm'))) return
    try {
      await api.delete(`/api/devices/${device.id}`)
      addToast(t('devices.deactivated'))
      reload()
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(secret.key)
      addToast(t('toast.copied'))
    } catch {
      addToast(t('toast.error'), 'error')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.operations')}
        title={t('devices.title')}
        subtitle={t('devices.subtitle')}
        actions={
          <>
            <button type="button" onClick={reload} className="btn-secondary">
              <RefreshCw className="h-4 w-4" />
              {t('common.refresh')}
            </button>
            {isManager && (
              <button type="button" onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('devices.add')}
              </button>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('common.search')}
          className="input max-w-sm"
        />
        <p className="text-[11px] text-navy-400">{t('devices.count', { count: filtered.length })}</p>
      </div>

      {loading ? (
        <PageLoader />
      ) : !filtered.length ? (
        <div className="card">
          <EmptyState
            icon={Cpu}
            title={t('devices.noDevices')}
            body={t('devices.noDevicesBody')}
            action={
              isManager ? (
                <button type="button" onClick={openCreate} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  {t('devices.add')}
                </button>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((device) => (
            <article key={device.id} className="card card-hover flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${device.status === 'online' ? 'bg-mint-50 text-mint-700' : 'bg-navy-50 text-navy-500'}`}>
                    <Cpu className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-semibold text-navy-950">{device.name}</h2>
                    <p className="truncate text-[11px] text-navy-400">{device.device_code} · {device.model}</p>
                  </div>
                </div>
                <Badge status={device.status} dot>
                  {t(statusKey(device.status))}
                </Badge>
              </div>

              <div className="mt-4 flex items-end justify-between gap-3 rounded-xl border border-navy-50 bg-navy-50/40 p-3.5">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-navy-400">{t('devices.latest')}</p>
                  <p className={`mt-0.5 font-display text-2xl font-bold ${device.out_of_range ? 'text-red-600' : 'text-navy-950'}`}>
                    {formatTemp(device.latest_temperature_c)}
                  </p>
                  <p className={`mt-0.5 text-[10px] font-semibold ${device.out_of_range ? 'text-red-600' : 'text-mint-600'}`}>
                    {device.out_of_range ? t('devices.outOfRange') : t('devices.inRange')}
                  </p>
                </div>
                <div className="text-right text-[10px] text-navy-500">
                  <p className="flex items-center justify-end gap-1"><Thermometer className="h-3 w-3" /> {formatTemp(device.alert_min_c)} – {formatTemp(device.alert_max_c)}</p>
                  <p className="mt-1 flex items-center justify-end gap-1"><MapPin className="h-3 w-3" /> {device.location_name || '—'}</p>
                  <p className="mt-1">{relativeTime(device.last_seen_at, t)}</p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-[10px] text-navy-400">
                <span className="inline-flex items-center gap-1">
                  {device.status === 'online' ? <Wifi className="h-3.5 w-3.5 text-mint-600" /> : <WifiOff className="h-3.5 w-3.5 text-navy-400" />}
                  {device.sensor_count} sensor{device.sensor_count === 1 ? '' : 's'}
                </span>
                <span>{t('devices.firmware')}: {device.firmware_version || '—'}</span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-navy-50 pt-3">
                <Link to={`/monitoring?device=${device.id}`} className="btn-secondary btn-sm">
                  {t('devices.viewHistory')}
                </Link>
                {isManager && (
                  <>
                    <button type="button" onClick={() => openEdit(device)} className="btn-ghost btn-sm">
                      <Pencil className="h-3.5 w-3.5" />
                      {t('common.edit')}
                    </button>
                    <button type="button" onClick={() => rotateKey(device)} className="btn-ghost btn-sm" disabled={busy}>
                      <RotateCw className="h-3.5 w-3.5" />
                      {t('devices.rotate')}
                    </button>
                    {device.is_active && (
                      <button type="button" onClick={() => deactivate(device)} className="btn-ghost btn-sm text-red-600 hover:bg-red-50">
                        <Trash2 className="h-3.5 w-3.5" />
                        {t('devices.deactivate')}
                      </button>
                    )}
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[10px] leading-relaxed text-amber-900">
        {t('devices.hardwareNote')}
      </p>

      <Modal
        open={createOpen}
        onClose={() => !busy && setCreateOpen(false)}
        title={t('devices.add')}
        subtitle={t('devices.hardwareNote')}
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="create-device-form" className="btn-primary" disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {t('common.create')}
            </button>
          </>
        }
      >
        <form id="create-device-form" onSubmit={createDevice} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {isSuper && (
            <Field label={t('users.org')} required>
              <Select value={form.organization_id} onChange={(event) => setForm({ ...form, organization_id: event.target.value })}>
                <option value="">—</option>
                {(organizations || []).map((org) => (
                  <option key={org.id} value={org.id}>{org.name}</option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('devices.name')} required>
              <input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="input" placeholder="Cold Room Probe A" />
            </Field>
            <Field label={t('devices.code')} hint={t('devices.codeHint')} required>
              <input
                required
                pattern="[A-Za-z0-9_-]+"
                value={form.device_code}
                onChange={(event) => setForm({ ...form, device_code: event.target.value.toUpperCase() })}
                className="input font-mono"
                placeholder="FRIDGE-003"
              />
            </Field>
            <Field label={t('devices.location')}>
              <Select value={form.location_id} onChange={(event) => setForm({ ...form, location_id: event.target.value })}>
                <option value="">{t('common.notSpecified')}</option>
                {locationOptions.map((location) => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('devices.model')}>
              <input value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })} className="input" />
            </Field>
            <Field label={t('devices.minTemp')}>
              <input type="number" step="0.1" value={form.alert_min_c} onChange={(event) => setForm({ ...form, alert_min_c: event.target.value })} className="input" placeholder="e.g. 0" />
            </Field>
            <Field label={t('devices.maxTemp')} required>
              <input type="number" step="0.1" required value={form.alert_max_c} onChange={(event) => setForm({ ...form, alert_max_c: event.target.value })} className="input" />
            </Field>
            <Field label={t('devices.interval')}>
              <input type="number" min="10" max="3600" value={form.reading_interval_seconds} onChange={(event) => setForm({ ...form, reading_interval_seconds: event.target.value })} className="input" />
            </Field>
            <Field label={t('devices.offlineAfter')}>
              <input type="number" min="2" max="1440" value={form.offline_after_minutes} onChange={(event) => setForm({ ...form, offline_after_minutes: event.target.value })} className="input" />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editDevice)}
        onClose={() => !busy && setEditDevice(null)}
        title={t('devices.edit')}
        footer={
          <>
            <button type="button" onClick={() => setEditDevice(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="edit-device-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('common.save')}
            </button>
          </>
        }
      >
        {editForm && (
          <form id="edit-device-form" onSubmit={saveEdit} className="space-y-4">
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('devices.name')} required>
                <input required value={editForm.name} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} className="input" />
              </Field>
              <Field label={t('devices.location')}>
                <Select value={editForm.location_id} onChange={(event) => setEditForm({ ...editForm, location_id: event.target.value })}>
                  <option value="">{t('common.notSpecified')}</option>
                  {locationOptions.map((location) => (
                    <option key={location.id} value={location.id}>{location.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('devices.minTemp')}>
                <input type="number" step="0.1" value={editForm.alert_min_c} onChange={(event) => setEditForm({ ...editForm, alert_min_c: event.target.value })} className="input" />
              </Field>
              <Field label={t('devices.maxTemp')}>
                <input type="number" step="0.1" value={editForm.alert_max_c} onChange={(event) => setEditForm({ ...editForm, alert_max_c: event.target.value })} className="input" />
              </Field>
              <Field label={t('devices.interval')}>
                <input type="number" value={editForm.reading_interval_seconds} onChange={(event) => setEditForm({ ...editForm, reading_interval_seconds: event.target.value })} className="input" />
              </Field>
              <Field label={t('devices.offlineAfter')}>
                <input type="number" value={editForm.offline_after_minutes} onChange={(event) => setEditForm({ ...editForm, offline_after_minutes: event.target.value })} className="input" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-navy-700">
              <input type="checkbox" checked={editForm.is_active} onChange={(event) => setEditForm({ ...editForm, is_active: event.target.checked })} className="h-4 w-4 rounded border-navy-300 text-mint-500" />
              {t('common.active')}
            </label>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(secret)}
        onClose={() => setSecret(null)}
        title={t('devices.secretTitle')}
        subtitle={t('devices.secretBody')}
        footer={
          <>
            <button type="button" onClick={copyKey} className="btn-secondary">
              <KeyRound className="h-4 w-4" />
              {t('common.copy')}
            </button>
            <button type="button" onClick={() => setSecret(null)} className="btn-primary">
              {t('common.close')}
            </button>
          </>
        }
      >
        {secret && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
              {secret.device?.name} · {secret.device?.device_code}
            </div>
            <div>
              <p className="label">X-Device-Key</p>
              <code className="block break-all rounded-xl border border-navy-200 bg-navy-950 px-4 py-3 font-mono text-xs text-mint-300">
                {secret.key}
              </code>
            </div>
            <p className="text-[11px] leading-relaxed text-navy-500">
              Send readings to <code className="rounded bg-navy-100 px-1.5 py-0.5 font-mono text-[10px]">/api/ingest/reading</code> with
              the headers <code className="rounded bg-navy-100 px-1.5 py-0.5 font-mono text-[10px]">X-Device-Code</code> and{' '}
              <code className="rounded bg-navy-100 px-1.5 py-0.5 font-mono text-[10px]">X-Device-Key</code>. Use HTTPS in production.
            </p>
          </div>
        )}
      </Modal>
    </div>
  )
}
