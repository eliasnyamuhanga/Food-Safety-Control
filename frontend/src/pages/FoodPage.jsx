import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Download,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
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
import { cn, formatDate, localizedCategory, toInputDate, titleCase } from '../lib/utils'

const UNITS = ['kg', 'g', 'litre', 'ml', 'piece', 'packet', 'crate', 'box', 'tin', 'bottle']
const STATUSES = ['stored', 'consumed', 'discarded', 'expired']

const EMPTY_ITEM = {
  name: '',
  category_id: '',
  location_id: '',
  batch_code: '',
  quantity: '1',
  unit: 'kg',
  stored_at: toInputDate(new Date()),
  expires_at: '',
  supplier: '',
  status: 'stored',
  notes: '',
}

function expiryTone(item) {
  if (item.status === 'consumed' || item.status === 'discarded') return 'inactive'
  if (item.days_to_expiry < 0) return 'expired'
  if (item.days_to_expiry <= 2) return 'critical'
  if (item.days_to_expiry <= 5) return 'warning'
  return 'stored'
}

export default function FoodPage() {
  const { user } = useAuth()
  const { t, language } = useI18n()
  const { addToast } = useToast()
  const isManager = ['super_admin', 'business_owner', 'food_safety_inspector'].includes(user?.role?.slug)

  const items = useApi('/api/food-items', { deps: [] })
  const categories = useApi('/api/food-categories', { deps: [] })
  const locations = useApi('/api/locations', { deps: [] })

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [modal, setModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [categoryModal, setCategoryModal] = useState(null)
  const [categoryForm, setCategoryForm] = useState({ name: '', name_sw: '', default_shelf_life_days: '' })

  const form = modal?.item
  const setForm = (value) => setModal((current) => ({ ...current, item: value }))

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (items.data || []).filter(
      (row) =>
        (!status || row.status === status) &&
        (!term ||
          row.name.toLowerCase().includes(term) ||
          (row.batch_code || '').toLowerCase().includes(term) ||
          (row.supplier || '').toLowerCase().includes(term)),
    )
  }, [items.data, search, status])

  const summary = useMemo(() => {
    const rows = items.data || []
    return {
      total: rows.length,
      stored: rows.filter((row) => row.status === 'stored').length,
      expiring: rows.filter((row) => row.status === 'stored' && row.days_to_expiry <= 3).length,
      expired: rows.filter((row) => row.status === 'expired' || (row.status === 'stored' && row.days_to_expiry < 0)).length,
    }
  }, [items.data])

  const openCreate = () => {
    setError('')
    setModal({
      mode: 'create',
      item: {
        ...EMPTY_ITEM,
        category_id: categories.data?.[0]?.id ?? '',
        location_id: locations.data?.[0]?.id ?? '',
      },
    })
  }

  const openEdit = (item) => {
    setError('')
    setModal({
      mode: 'edit',
      item: {
        id: item.id,
        name: item.name,
        category_id: item.category_id ?? '',
        location_id: item.location_id ?? '',
        batch_code: item.batch_code || '',
        quantity: String(item.quantity),
        unit: item.unit,
        stored_at: toInputDate(item.stored_at),
        expires_at: toInputDate(item.expires_at),
        supplier: item.supplier || '',
        status: item.status,
        notes: item.notes || '',
      },
    })
  }

  const submitItem = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = {
        name: form.name.trim(),
        category_id: form.category_id ? Number(form.category_id) : null,
        location_id: form.location_id ? Number(form.location_id) : null,
        batch_code: form.batch_code.trim() || null,
        quantity: Number(form.quantity),
        unit: form.unit,
        stored_at: form.stored_at ? new Date(form.stored_at).toISOString() : null,
        expires_at: new Date(form.expires_at).toISOString(),
        supplier: form.supplier.trim() || null,
        status: form.status,
        notes: form.notes.trim() || null,
      }
      if (modal.mode === 'create') {
        await api.post('/api/food-items', payload)
        addToast(t('food.created'))
      } else {
        await api.patch(`/api/food-items/${form.id}`, payload)
        addToast(t('food.updated'))
      }
      setModal(null)
      items.reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const markStatus = async (item, nextStatus) => {
    try {
      await api.patch(`/api/food-items/${item.id}`, { status: nextStatus })
      addToast(t('food.updated'))
      items.reload()
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  const discard = async (item) => {
    if (!window.confirm(`${t('food.markDiscarded')}: ${item.name}?`)) return
    try {
      await api.delete(`/api/food-items/${item.id}`)
      addToast(t('food.updated'))
      items.reload()
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  const exportItems = async () => {
    try {
      await api.download('/api/food-items/export.csv')
      addToast(t('toast.downloaded'))
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  const openCategory = () => {
    setError('')
    setCategoryForm({ name: '', name_sw: '', default_shelf_life_days: '' })
    setCategoryModal(true)
  }

  const submitCategory = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post('/api/food-categories', {
        name: categoryForm.name.trim(),
        name_sw: categoryForm.name_sw.trim() || null,
        default_shelf_life_days: categoryForm.default_shelf_life_days
          ? Number(categoryForm.default_shelf_life_days)
          : null,
      })
      addToast(t('food.created'))
      setCategoryModal(false)
      categories.reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.operations')}
        title={t('food.title')}
        subtitle={t('food.subtitle')}
        actions={
          <>
            <button type="button" onClick={exportItems} className="btn-secondary">
              <Download className="h-4 w-4" />
              {t('common.download')}
            </button>
            {isManager && (
              <>
                <button type="button" onClick={openCategory} className="btn-ghost">
                  <Plus className="h-4 w-4" />
                  {t('food.addCategory')}
                </button>
                <button type="button" onClick={openCreate} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  {t('food.addItem')}
                </button>
              </>
            )}
          </>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: t('food.itemsTracked'), value: summary.total, icon: Boxes, tone: 'bg-navy-50 text-navy-700' },
          { label: t('food.stored'), value: summary.stored, icon: Package, tone: 'bg-sky-50 text-sky-700' },
          { label: t('food.expiring'), value: summary.expiring, icon: AlertTriangle, tone: 'bg-amber-50 text-amber-700' },
          { label: t('food.expired'), value: summary.expired, icon: CheckCircle2, tone: 'bg-red-50 text-red-700' },
        ].map((card) => {
          const Icon = card.icon
          return (
            <div key={card.label} className="card flex items-center gap-3 p-4">
              <span className={cn('grid h-10 w-10 place-items-center rounded-xl', card.tone)}>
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

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('food.searchPlaceholder')}
              className="input pl-10"
            />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} className="w-full sm:w-auto">
            <option value="">{t('food.allStatuses')}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>{t(`food.${value === 'in_progress' ? 'stored' : value}`)}</option>
            ))}
          </Select>
        </div>

        {items.loading && !items.data ? (
          <PageLoader />
        ) : !filtered.length ? (
          <EmptyState
            icon={Boxes}
            title={t('food.noItems')}
            body={t('food.noItemsBody')}
            action={
              isManager ? (
                <button type="button" onClick={openCreate} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  {t('food.addItem')}
                </button>
              ) : null
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('food.item')}</th>
                  <th>{t('food.category')}</th>
                  <th>{t('food.location')}</th>
                  <th>{t('food.quantity')}</th>
                  <th>{t('food.expires')}</th>
                  <th>{t('food.status')}</th>
                  {isManager && <th className="text-right">{t('common.actions')}</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <p className="font-semibold text-navy-900">{item.name}</p>
                      <p className="text-[10px] text-navy-400">
                        {item.batch_code || '—'}
                        {item.supplier ? ` · ${item.supplier}` : ''}
                      </p>
                    </td>
                    <td>{localizedCategory(item, language)}</td>
                    <td>{item.location_name || '—'}</td>
                    <td className="whitespace-nowrap">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="whitespace-nowrap">
                      <p>{formatDate(item.expires_at, language)}</p>
                      <p
                        className={cn(
                          'text-[10px] font-semibold',
                          item.days_to_expiry < 0
                            ? 'text-red-600'
                            : item.days_to_expiry <= 3
                              ? 'text-amber-600'
                              : 'text-navy-400',
                        )}
                      >
                        {item.days_to_expiry < 0
                          ? t('food.overdueBy', { count: Math.abs(item.days_to_expiry) })
                          : item.days_to_expiry === 0
                            ? t('food.expiresToday')
                            : t('food.daysLeft', { count: item.days_to_expiry })}
                      </p>
                    </td>
                    <td>
                      <Badge status={expiryTone(item)}>{t(`food.${item.status}`)}</Badge>
                    </td>
                    {isManager && (
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="rounded-lg p-1.5 text-navy-500 hover:bg-navy-50 hover:text-navy-900"
                            title={t('common.edit')}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {item.status === 'stored' && (
                            <button
                              type="button"
                              onClick={() => markStatus(item, 'consumed')}
                              className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                              title={t('food.markConsumed')}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                          )}
                          {!['discarded', 'consumed'].includes(item.status) && (
                            <button
                              type="button"
                              onClick={() => discard(item)}
                              className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                              title={t('food.markDiscarded')}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[10px] leading-relaxed text-amber-900">
        {t('food.disclaimer')}
      </p>

      <Modal
        open={Boolean(modal)}
        onClose={() => !busy && setModal(null)}
        title={modal?.mode === 'edit' ? t('food.editTitle') : t('food.addTitle')}
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setModal(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="food-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('common.save')}
            </button>
          </>
        }
      >
        {form && (
          <form id="food-form" onSubmit={submitItem} className="space-y-4">
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('food.itemName')} required className="sm:col-span-2">
                <input
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  className="input"
                  placeholder="Fresh milk 500ml"
                />
              </Field>
              <Field label={t('food.category')}>
                <Select value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })}>
                  <option value="">{t('common.notSpecified')}</option>
                  {(categories.data || []).map((category) => (
                    <option key={category.id} value={category.id}>
                      {language === 'sw' && category.name_sw ? category.name_sw : category.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('food.location')}>
                <Select value={form.location_id} onChange={(event) => setForm({ ...form, location_id: event.target.value })}>
                  <option value="">{t('common.notSpecified')}</option>
                  {(locations.data || []).map((location) => (
                    <option key={location.id} value={location.id}>{location.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('food.batch')}>
                <input
                  value={form.batch_code}
                  onChange={(event) => setForm({ ...form, batch_code: event.target.value })}
                  className="input"
                  placeholder="BATCH-2026-001"
                />
              </Field>
              <Field label={t('food.supplier')}>
                <input
                  value={form.supplier}
                  onChange={(event) => setForm({ ...form, supplier: event.target.value })}
                  className="input"
                  placeholder="Supplier name"
                />
              </Field>
              <Field label={t('food.quantity')} required>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={form.quantity}
                  onChange={(event) => setForm({ ...form, quantity: event.target.value })}
                  className="input"
                />
              </Field>
              <Field label={t('food.unit')} required>
                <Select value={form.unit} onChange={(event) => setForm({ ...form, unit: event.target.value })}>
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('food.storedAt')}>
                <input
                  type="date"
                  value={form.stored_at}
                  onChange={(event) => setForm({ ...form, stored_at: event.target.value })}
                  className="input"
                />
              </Field>
              <Field label={t('food.expiresAt')} required>
                <input
                  type="date"
                  required
                  value={form.expires_at}
                  onChange={(event) => setForm({ ...form, expires_at: event.target.value })}
                  className="input"
                />
              </Field>
              {modal.mode === 'edit' && (
                <Field label={t('food.status')}>
                  <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                    {STATUSES.map((value) => (
                      <option key={value} value={value}>{t(`food.${value}`)}</option>
                    ))}
                  </Select>
                </Field>
              )}
              <Field label={t('food.notes')} className="sm:col-span-2">
                <Textarea
                  rows={2}
                  value={form.notes}
                  onChange={(event) => setForm({ ...form, notes: event.target.value })}
                />
              </Field>
            </div>
            <p className="text-[10px] leading-relaxed text-navy-400">{t('food.disclaimer')}</p>
          </form>
        )}
      </Modal>

      <Modal
        open={categoryModal}
        onClose={() => !busy && setCategoryModal(false)}
        title={t('food.categoryTitle')}
        footer={
          <>
            <button type="button" onClick={() => setCategoryModal(false)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="category-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('common.create')}
            </button>
          </>
        }
      >
        <form id="category-form" onSubmit={submitCategory} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <Field label={t('food.categoryName')} required>
            <input
              required
              minLength={2}
              value={categoryForm.name}
              onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })}
              className="input"
              placeholder="Dairy"
            />
          </Field>
          <Field label={t('food.categoryNameSw')}>
            <input
              value={categoryForm.name_sw}
              onChange={(event) => setCategoryForm({ ...categoryForm, name_sw: event.target.value })}
              className="input"
              placeholder="Maziwa"
            />
          </Field>
          <Field label={t('food.shelfLife')}>
            <input
              type="number"
              min="1"
              value={categoryForm.default_shelf_life_days}
              onChange={(event) => setCategoryForm({ ...categoryForm, default_shelf_life_days: event.target.value })}
              className="input"
              placeholder="7"
            />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
