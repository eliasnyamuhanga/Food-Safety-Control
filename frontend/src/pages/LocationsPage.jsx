import { useMemo, useState } from 'react'
import { Boxes, Cpu, MapPin, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import Badge from '../components/Badge'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import { Field, Select, Textarea } from '../components/FormField'
import { PageLoader, Spinner } from '../components/Loading'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../lib/i18n'
import { useToast } from '../contexts/ToastContext'
import { useApi } from '../lib/useApi'
import { api } from '../lib/api'
import { cn, titleCase } from '../lib/utils'

const LOCATION_TYPES = ['cold_room', 'refrigerator', 'freezer', 'dry_store', 'display', 'transport', 'other']

const EMPTY = {
  name: '',
  location_type: 'cold_room',
  region: '',
  address: '',
  description: '',
  organization_id: '',
}

function typeLabel(t, type) {
  const key = `locations.type.${type}`
  const label = t(key)
  return label === key ? titleCase(type) : label
}

export default function LocationsPage() {
  const { user } = useAuth()
  const { t } = useI18n()
  const { addToast } = useToast()
  const isManager = ['super_admin', 'business_owner'].includes(user?.role?.slug)
  const isSuper = user?.role?.slug === 'super_admin'

  const { data: locations, loading, reload } = useApi('/api/locations?include_inactive=true', {
    deps: [user?.organization_id],
  })
  const { data: organizations } = useApi('/api/organizations', { enabled: isSuper, deps: [isSuper] })

  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editLocation, setEditLocation] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [editForm, setEditForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const organizationNames = useMemo(
    () => Object.fromEntries((organizations || []).map((org) => [org.id, org.name])),
    [organizations],
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    const rows = locations || []
    if (!term) return rows
    return rows.filter(
      (row) =>
        row.name.toLowerCase().includes(term) ||
        (row.region || '').toLowerCase().includes(term) ||
        (row.address || '').toLowerCase().includes(term),
    )
  }, [locations, search])

  const openCreate = () => {
    setError('')
    setForm({
      ...EMPTY,
      organization_id: isSuper ? (organizations?.[0]?.id ?? '') : '',
    })
    setCreateOpen(true)
  }

  const openEdit = (location) => {
    setError('')
    setEditForm({
      id: location.id,
      name: location.name,
      location_type: location.location_type,
      region: location.region || '',
      address: location.address || '',
      description: location.description || '',
      is_active: location.is_active,
    })
    setEditLocation(location)
  }

  const createLocation = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const payload = {
        name: form.name.trim(),
        location_type: form.location_type,
        region: form.region.trim() || null,
        address: form.address.trim() || null,
        description: form.description.trim() || null,
      }
      if (isSuper && form.organization_id) payload.organization_id = Number(form.organization_id)
      await api.post('/api/locations', payload)
      addToast(t('locations.created'))
      setCreateOpen(false)
      reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const saveEdit = async (event) => {
    event.preventDefault()
    if (!editLocation) return
    setError('')
    setBusy(true)
    try {
      await api.patch(`/api/locations/${editLocation.id}`, {
        name: editForm.name.trim(),
        location_type: editForm.location_type,
        region: editForm.region.trim() || null,
        address: editForm.address.trim() || null,
        description: editForm.description.trim() || null,
        is_active: editForm.is_active,
      })
      addToast(t('locations.updated'))
      setEditLocation(null)
      reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const deactivate = async (location) => {
    if (!window.confirm(t('locations.deleteConfirm'))) return
    try {
      await api.delete(`/api/locations/${location.id}`)
      addToast(t('locations.deactivated'))
      reload()
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.operations')}
        title={t('locations.title')}
        subtitle={t('locations.subtitle')}
        actions={
          <>
            <button type="button" onClick={reload} className="btn-secondary">
              <RefreshCw className="h-4 w-4" />
              {t('common.refresh')}
            </button>
            {isManager && (
              <button type="button" onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('locations.add')}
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
        <p className="text-[11px] text-navy-400">
          {t('locations.count', { count: (locations || []).filter((row) => row.is_active).length })}
        </p>
      </div>

      {loading ? (
        <PageLoader />
      ) : !filtered.length ? (
        <div className="card">
          <EmptyState
            icon={MapPin}
            title={t('locations.noLocations')}
            body={t('locations.noLocationsBody')}
            action={
              isManager ? (
                <button type="button" onClick={openCreate} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  {t('locations.add')}
                </button>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((location) => (
            <article
              key={location.id}
              className={cn('card card-hover flex flex-col p-5', !location.is_active && 'opacity-70')}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                      location.is_active ? 'bg-mint-50 text-mint-700' : 'bg-navy-50 text-navy-500',
                    )}
                  >
                    <MapPin className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-semibold text-navy-950">{location.name}</h2>
                    <p className="truncate text-[11px] text-navy-400">{typeLabel(t, location.location_type)}</p>
                  </div>
                </div>
                <Badge status={location.is_active ? 'active' : 'inactive'}>
                  {location.is_active ? t('common.active') : t('common.inactive')}
                </Badge>
              </div>

              <p className="mt-4 line-clamp-2 min-h-[32px] text-[11px] leading-relaxed text-navy-500">
                {location.description || location.address || location.region || t('locations.noDetails')}
              </p>

              {isSuper && organizationNames[location.organization_id] && (
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-wide text-navy-400">
                  {organizationNames[location.organization_id]}
                </p>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-navy-50 bg-navy-50/40 p-3">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-navy-400" />
                  <div>
                    <p className="font-display text-base font-bold text-navy-950">{location.device_count}</p>
                    <p className="text-[10px] text-navy-400">{t('common.devices')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-navy-400" />
                  <div>
                    <p className="font-display text-base font-bold text-navy-950">{location.food_count}</p>
                    <p className="text-[10px] text-navy-400">{t('locations.foodItems')}</p>
                  </div>
                </div>
              </div>

              {isManager && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-navy-50 pt-3">
                  <button type="button" onClick={() => openEdit(location)} className="btn-ghost btn-sm">
                    <Pencil className="h-3.5 w-3.5" />
                    {t('common.edit')}
                  </button>
                  {location.is_active && (
                    <button
                      type="button"
                      onClick={() => deactivate(location)}
                      className="btn-ghost btn-sm text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t('locations.deactivate')}
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <p className="mt-5 rounded-xl border border-navy-100 bg-white px-4 py-3 text-[10px] leading-relaxed text-navy-400">
        {t('locations.hint')}
      </p>

      <Modal
        open={createOpen}
        onClose={() => !busy && setCreateOpen(false)}
        title={t('locations.add')}
        subtitle={t('locations.subtitle')}
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="create-location-form" className="btn-primary" disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {t('common.create')}
            </button>
          </>
        }
      >
        <form id="create-location-form" onSubmit={createLocation} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {isSuper && (
            <Field label={t('users.org')} required>
              <Select
                value={form.organization_id}
                onChange={(event) => setForm({ ...form, organization_id: event.target.value })}
              >
                <option value="">—</option>
                {(organizations || []).map((org) => (
                  <option key={org.id} value={org.id}>{org.name}</option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('locations.name')} required>
              <input
                required
                minLength={2}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                className="input"
                placeholder="Cold Room A"
              />
            </Field>
            <Field label={t('locations.type')} required>
              <Select
                value={form.location_type}
                onChange={(event) => setForm({ ...form, location_type: event.target.value })}
              >
                {LOCATION_TYPES.map((type) => (
                  <option key={type} value={type}>{typeLabel(t, type)}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('locations.region')}>
              <input
                value={form.region}
                onChange={(event) => setForm({ ...form, region: event.target.value })}
                className="input"
              />
            </Field>
            <Field label={t('locations.address')}>
              <input
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
                className="input"
              />
            </Field>
            <Field label={t('locations.description')} className="sm:col-span-2">
              <Textarea
                rows={2}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editLocation)}
        onClose={() => !busy && setEditLocation(null)}
        title={t('locations.edit')}
        subtitle={editLocation ? editLocation.name : ''}
        footer={
          <>
            <button type="button" onClick={() => setEditLocation(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="edit-location-form" className="btn-primary" disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
              {t('common.save')}
            </button>
          </>
        }
      >
        {editForm && (
          <form id="edit-location-form" onSubmit={saveEdit} className="space-y-4">
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('locations.name')} required>
                <input
                  required
                  minLength={2}
                  value={editForm.name}
                  onChange={(event) => setEditForm({ ...editForm, name: event.target.value })}
                  className="input"
                />
              </Field>
              <Field label={t('locations.type')} required>
                <Select
                  value={editForm.location_type}
                  onChange={(event) => setEditForm({ ...editForm, location_type: event.target.value })}
                >
                  {LOCATION_TYPES.map((type) => (
                    <option key={type} value={type}>{typeLabel(t, type)}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('locations.region')}>
                <input
                  value={editForm.region}
                  onChange={(event) => setEditForm({ ...editForm, region: event.target.value })}
                  className="input"
                />
              </Field>
              <Field label={t('locations.address')}>
                <input
                  value={editForm.address}
                  onChange={(event) => setEditForm({ ...editForm, address: event.target.value })}
                  className="input"
                />
              </Field>
              <Field label={t('locations.description')} className="sm:col-span-2">
                <Textarea
                  rows={2}
                  value={editForm.description}
                  onChange={(event) => setEditForm({ ...editForm, description: event.target.value })}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-navy-700">
              <input
                type="checkbox"
                checked={editForm.is_active}
                onChange={(event) => setEditForm({ ...editForm, is_active: event.target.checked })}
                className="h-4 w-4 rounded border-navy-300 text-mint-500"
              />
              {t('common.active')}
            </label>
          </form>
        )}
      </Modal>
    </div>
  )
}
