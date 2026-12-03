import { useMemo, useState } from 'react'
import {
  Building2,
  Cpu,
  Mail,
  MapPin,
  Pencil,
  Plus,
  Power,
  Search,
  Users,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import Badge from '../components/Badge'
import EmptyState from '../components/EmptyState'
import Modal from '../components/Modal'
import { Field, Select, Textarea } from '../components/FormField'
import { PageLoader, Spinner } from '../components/Loading'
import { useI18n } from '../lib/i18n'
import { useToast } from '../contexts/ToastContext'
import { useApi } from '../lib/useApi'
import { api } from '../lib/api'
import { formatDate, titleCase } from '../lib/utils'

const ORG_TYPES = [
  'restaurant',
  'hotel',
  'university_cafeteria',
  'school_cafeteria',
  'food_vendor',
  'market',
  'supermarket',
  'food_processor',
  'household',
  'transport_storage',
  'public_health_authority',
  'other',
]

const EMPTY = {
  name: '',
  organization_type: 'restaurant',
  email: '',
  phone: '',
  region: '',
  district: '',
  address: '',
  country: 'Tanzania',
  timezone: 'Africa/Dar_es_Salaam',
}

export default function OrganizationsPage() {
  const { t } = useI18n()
  const { addToast } = useToast()
  const organizations = useApi('/api/organizations', { deps: [] })

  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editOrg, setEditOrg] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [editForm, setEditForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (organizations.data || []).filter(
      (row) =>
        !term ||
        row.name.toLowerCase().includes(term) ||
        (row.region || '').toLowerCase().includes(term) ||
        (row.district || '').toLowerCase().includes(term),
    )
  }, [organizations.data, search])

  const openCreate = () => {
    setError('')
    setForm(EMPTY)
    setCreateOpen(true)
  }

  const openEdit = (org) => {
    setError('')
    setEditForm({
      id: org.id,
      name: org.name,
      organization_type: org.organization_type,
      email: org.email || '',
      phone: org.phone || '',
      region: org.region || '',
      district: org.district || '',
      address: org.address || '',
      country: org.country,
      timezone: org.timezone,
      is_active: org.is_active,
    })
    setEditOrg(org)
  }

  const payloadFrom = (data) => ({
    name: data.name.trim(),
    organization_type: data.organization_type,
    email: data.email.trim() || null,
    phone: data.phone.trim() || null,
    region: data.region.trim() || null,
    district: data.district.trim() || null,
    address: data.address.trim() || null,
    country: data.country.trim() || 'Tanzania',
    timezone: data.timezone || 'Africa/Dar_es_Salaam',
  })

  const submitCreate = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post('/api/organizations', payloadFrom(form))
      addToast(t('orgs.created'))
      setCreateOpen(false)
      organizations.reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const submitEdit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.patch(`/api/organizations/${editForm.id}`, {
        ...payloadFrom(editForm),
        is_active: editForm.is_active,
      })
      addToast(t('orgs.updated'))
      setEditOrg(null)
      organizations.reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const toggleActive = async (org) => {
    if (org.is_active && !window.confirm(t('orgs.deactivate'))) return
    try {
      if (org.is_active) {
        await api.post(`/api/organizations/${org.id}/deactivate`)
      } else {
        await api.patch(`/api/organizations/${org.id}`, { is_active: true })
      }
      addToast(t('orgs.updated'))
      organizations.reload()
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  const fields = (data, setData) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t('orgs.name')} required className="sm:col-span-2">
        <input
          required
          minLength={2}
          value={data.name}
          onChange={(event) => setData({ ...data, name: event.target.value })}
          className="input"
          placeholder="Majimaji Restaurant & Hotel"
        />
      </Field>
      <Field label={t('orgs.type')} required>
        <Select value={data.organization_type} onChange={(event) => setData({ ...data, organization_type: event.target.value })}>
          {ORG_TYPES.map((type) => (
            <option key={type} value={type}>{titleCase(type)}</option>
          ))}
        </Select>
      </Field>
      <Field label={t('orgs.email')}>
        <input
          type="email"
          value={data.email}
          onChange={(event) => setData({ ...data, email: event.target.value })}
          className="input"
        />
      </Field>
      <Field label={t('orgs.phone')}>
        <input
          value={data.phone}
          onChange={(event) => setData({ ...data, phone: event.target.value })}
          className="input"
        />
      </Field>
      <Field label={t('orgs.region')}>
        <input
          value={data.region}
          onChange={(event) => setData({ ...data, region: event.target.value })}
          className="input"
        />
      </Field>
      <Field label={t('orgs.district')}>
        <input
          value={data.district}
          onChange={(event) => setData({ ...data, district: event.target.value })}
          className="input"
        />
      </Field>
      <Field label={t('settings.timezone')}>
        <input
          value={data.timezone}
          onChange={(event) => setData({ ...data, timezone: event.target.value })}
          className="input"
        />
      </Field>
      <Field label={t('orgs.address')} className="sm:col-span-2">
        <Textarea
          rows={2}
          value={data.address}
          onChange={(event) => setData({ ...data, address: event.target.value })}
        />
      </Field>
    </div>
  )

  const totalUsers = (organizations.data || []).reduce((sum, row) => sum + (row.user_count || 0), 0)
  const totalDevices = (organizations.data || []).reduce((sum, row) => sum + (row.device_count || 0), 0)

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.administration')}
        title={t('orgs.title')}
        subtitle={t('orgs.subtitle')}
        actions={
          <button type="button" onClick={openCreate} className="btn-primary">
            <Plus className="h-4 w-4" />
            {t('orgs.add')}
          </button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        {[
          { label: t('orgs.title'), value: (organizations.data || []).length, icon: Building2, tone: 'bg-navy-50 text-navy-700' },
          { label: t('users.title'), value: totalUsers, icon: Users, tone: 'bg-emerald-50 text-emerald-700' },
          { label: t('devices.title'), value: totalDevices, icon: Cpu, tone: 'bg-sky-50 text-sky-700' },
        ].map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className="card flex items-center gap-3 p-4">
              <span className={`grid h-10 w-10 place-items-center rounded-xl ${card.tone}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display text-xl font-bold text-navy-950">{card.value}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-navy-400">{card.label}</p>
              </div>
            </div>
          )
        })}
      </div>

      <div className="mb-4">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('common.search')}
            className="input pl-10"
          />
        </div>
      </div>

      {organizations.loading && !organizations.data ? (
        <PageLoader />
      ) : !filtered.length ? (
        <div className="card">
          <EmptyState
            icon={Building2}
            title={t('orgs.noOrgs')}
            body={t('orgs.noOrgsBody')}
            action={
              <button type="button" onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('orgs.add')}
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((org) => (
            <article key={org.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${org.is_active ? 'bg-mint-50 text-mint-700' : 'bg-navy-50 text-navy-400'}`}>
                    <Building2 className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-semibold text-navy-950">{org.name}</h2>
                    <p className="truncate text-[11px] text-navy-400">{titleCase(org.organization_type)}</p>
                  </div>
                </div>
                <Badge status={org.is_active ? 'active' : 'inactive'}>
                  {org.is_active ? t('common.active') : t('common.inactive')}
                </Badge>
              </div>

              <div className="mt-3 space-y-1 text-[11px] text-navy-500">
                {org.email && <p className="flex items-center gap-1.5"><Mail className="h-3 w-3" /> {org.email}</p>}
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3 w-3" />
                  {[org.district, org.region, org.country].filter(Boolean).join(', ') || '—'}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-navy-50/60 px-3 py-2">
                  <p className="text-[9px] uppercase tracking-wide text-navy-400">{t('orgs.users')}</p>
                  <p className="font-display text-base font-bold text-navy-900">{org.user_count}</p>
                </div>
                <div className="rounded-lg bg-navy-50/60 px-3 py-2">
                  <p className="text-[9px] uppercase tracking-wide text-navy-400">{t('orgs.devices')}</p>
                  <p className="font-display text-base font-bold text-navy-900">{org.device_count}</p>
                </div>
              </div>

              <p className="mt-2 text-[10px] text-navy-400">
                {t('orgs.created')}: {formatDate(org.created_at)}
              </p>

              <div className="mt-auto flex gap-2 border-t border-navy-50 pt-3">
                <button type="button" onClick={() => openEdit(org)} className="btn-secondary btn-sm">
                  <Pencil className="h-3.5 w-3.5" />
                  {t('common.edit')}
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(org)}
                  className={`btn-ghost btn-sm ${org.is_active ? 'text-red-600 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50'}`}
                >
                  <Power className="h-3.5 w-3.5" />
                  {org.is_active ? t('orgs.deactivate') : t('common.active')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => !busy && setCreateOpen(false)}
        title={t('orgs.addTitle')}
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="create-org-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('common.create')}
            </button>
          </>
        }
      >
        <form id="create-org-form" onSubmit={submitCreate} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {fields(form, setForm)}
        </form>
      </Modal>

      <Modal
        open={Boolean(editOrg)}
        onClose={() => !busy && setEditOrg(null)}
        title={t('common.edit')}
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setEditOrg(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="edit-org-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('common.save')}
            </button>
          </>
        }
      >
        {editForm && (
          <form id="edit-org-form" onSubmit={submitEdit} className="space-y-4">
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            {fields(editForm, setEditForm)}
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
