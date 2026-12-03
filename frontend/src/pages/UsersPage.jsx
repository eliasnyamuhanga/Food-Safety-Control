import { useMemo, useState } from 'react'
import {
  BadgeCheck,
  Building2,
  KeyRound,
  Mail,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserPlus,
  UserX,
  Users,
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
import { initials, relativeTime, titleCase } from '../lib/utils'

const ROLES = [
  { value: 'business_owner', key: 'users.roleOwner' },
  { value: 'food_safety_inspector', key: 'users.roleInspector' },
  { value: 'staff', key: 'users.roleStaff' },
]

const EMPTY = {
  full_name: '',
  email: '',
  phone: '',
  password: '',
  role_slug: 'staff',
  organization_id: '',
}

export default function UsersPage() {
  const { user } = useAuth()
  const { t } = useI18n()
  const { addToast } = useToast()
  const isSuper = user?.role?.slug === 'super_admin'

  const users = useApi('/api/users?include_inactive=true', { deps: [] })
  const organizations = useApi('/api/organizations', { enabled: isSuper, deps: [isSuper] })

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editUser, setEditUser] = useState(null)
  const [resetUser, setResetUser] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [editForm, setEditForm] = useState(null)
  const [resetForm, setResetForm] = useState({ password: '', confirm: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (users.data || []).filter(
      (row) =>
        (!roleFilter || row.role.slug === roleFilter) &&
        (!term ||
          row.full_name.toLowerCase().includes(term) ||
          row.email.toLowerCase().includes(term)),
    )
  }, [users.data, search, roleFilter])

  const summary = useMemo(() => {
    const rows = users.data || []
    return {
      total: rows.length,
      active: rows.filter((row) => row.is_active).length,
      owners: rows.filter((row) => row.role.slug === 'business_owner').length,
      inspectors: rows.filter((row) => row.role.slug === 'food_safety_inspector').length,
    }
  }, [users.data])

  const openCreate = () => {
    setError('')
    setForm({ ...EMPTY, organization_id: isSuper ? (organizations.data?.[0]?.id ?? '') : '' })
    setCreateOpen(true)
  }

  const openEdit = (row) => {
    setError('')
    setEditForm({
      id: row.id,
      full_name: row.full_name,
      phone: row.phone || '',
      role_slug: row.role.slug,
      is_active: row.is_active,
      is_super: row.role.slug === 'super_admin',
    })
    setEditUser(row)
  }

  const openReset = (row) => {
    setError('')
    setResetForm({ password: '', confirm: '' })
    setResetUser(row)
  }

  const submitCreate = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post('/api/users', {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        password: form.password,
        role_slug: form.role_slug,
        organization_id: isSuper && form.organization_id ? Number(form.organization_id) : null,
      })
      addToast(t('users.created'))
      setCreateOpen(false)
      users.reload()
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
      const payload = {
        full_name: editForm.full_name.trim(),
        phone: editForm.phone.trim() || null,
        is_active: editForm.is_active,
      }
      if (!editForm.is_super) payload.role_slug = editForm.role_slug
      await api.patch(`/api/users/${editForm.id}`, payload)
      addToast(t('users.updated'))
      setEditUser(null)
      users.reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const deactivate = async (row) => {
    if (!window.confirm(t('users.deactivateConfirm'))) return
    try {
      await api.delete(`/api/users/${row.id}`)
      addToast(t('users.updated'))
      users.reload()
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  const submitReset = async (event) => {
    event.preventDefault()
    if (!resetUser) return
    setError('')
    if (resetForm.password !== resetForm.confirm) {
      setError(t('auth.passwordMismatch'))
      return
    }
    setBusy(true)
    try {
      await api.post(`/api/users/${resetUser.id}/reset-password`, {
        new_password: resetForm.password,
      })
      addToast(t('users.resetSuccess'))
      setResetUser(null)
      setResetForm({ password: '', confirm: '' })
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const roleLabel = (slug) =>
    t(ROLES.find((role) => role.value === slug)?.key || 'users.roleStaff') ||
    titleCase(slug)

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.administration')}
        title={t('users.title')}
        subtitle={t('users.subtitle')}
        actions={
          <button type="button" onClick={openCreate} className="btn-primary">
            <UserPlus className="h-4 w-4" />
            {t('users.add')}
          </button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: t('users.title'), value: summary.total, icon: Users, tone: 'bg-navy-50 text-navy-700' },
          { label: t('users.activeUsers'), value: summary.active, icon: BadgeCheck, tone: 'bg-emerald-50 text-emerald-700' },
          { label: t('users.roleOwner'), value: summary.owners, icon: ShieldCheck, tone: 'bg-amber-50 text-amber-700' },
          { label: t('users.roleInspector'), value: summary.inspectors, icon: Building2, tone: 'bg-sky-50 text-sky-700' },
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

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('common.search')}
              className="input pl-10"
            />
          </div>
          <Select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="w-full sm:w-auto">
            <option value="">{t('users.role')}: {t('common.all')}</option>
            {ROLES.map((role) => (
              <option key={role.value} value={role.value}>{t(role.key)}</option>
            ))}
          </Select>
        </div>

        {users.loading && !users.data ? (
          <PageLoader />
        ) : !filtered.length ? (
          <EmptyState
            icon={Users}
            title={t('users.noUsers')}
            body={t('users.noUsersBody')}
            action={
              <button type="button" onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                {t('users.add')}
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('users.name')}</th>
                  <th>{t('users.role')}</th>
                  <th>{t('users.org')}</th>
                  <th>{t('users.lastLogin')}</th>
                  <th>{t('users.status')}</th>
                  <th className="text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy-950 text-[10px] font-bold text-mint-400">
                          {initials(row.full_name)}
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 font-semibold text-navy-900">
                            {row.full_name}
                            {row.id === user?.id && <span className="text-[9px] font-normal text-mint-600">({t('users.you')})</span>}
                          </p>
                          <p className="flex items-center gap-1 text-[10px] text-navy-400">
                            <Mail className="h-2.5 w-2.5" />
                            {row.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge status={row.role.slug === 'super_admin' ? 'critical' : row.role.slug === 'business_owner' ? 'warning' : 'info'}>
                        {row.role.slug === 'super_admin' ? t('users.roleSuper') : roleLabel(row.role.slug)}
                      </Badge>
                    </td>
                    <td className="text-[11px]">{row.organization?.name || '—'}</td>
                    <td className="whitespace-nowrap text-[11px]">{row.last_login_at ? relativeTime(row.last_login_at, t) : t('users.never')}</td>
                    <td>
                      <Badge status={row.is_active ? 'active' : 'inactive'}>
                        {row.is_active ? t('common.active') : t('common.inactive')}
                      </Badge>
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="rounded-lg p-1.5 text-navy-500 hover:bg-navy-50 hover:text-navy-900"
                          title={t('common.edit')}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {row.id !== user?.id && (isSuper || row.role.slug !== 'super_admin') && (
                          <button
                            type="button"
                            onClick={() => openReset(row)}
                            className="rounded-lg p-1.5 text-navy-500 hover:bg-navy-50 hover:text-navy-900"
                            title={t('users.resetPassword')}
                          >
                            <KeyRound className="h-4 w-4" />
                          </button>
                        )}
                        {row.is_active && row.id !== user?.id && row.role.slug !== 'super_admin' && (
                          <button
                            type="button"
                            onClick={() => deactivate(row)}
                            className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            title={t('users.deactivate')}
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-4 rounded-xl border border-navy-100 bg-white px-4 py-3 text-[10px] leading-relaxed text-navy-400">
        {t('users.instructions')}
      </p>

      <Modal
        open={createOpen}
        onClose={() => !busy && setCreateOpen(false)}
        title={t('users.addTitle')}
        subtitle={t('users.inviteHint')}
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="create-user-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('common.create')}
            </button>
          </>
        }
      >
        <form id="create-user-form" onSubmit={submitCreate} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('users.name')} required className="sm:col-span-2">
              <input
                required
                minLength={2}
                value={form.full_name}
                onChange={(event) => setForm({ ...form, full_name: event.target.value })}
                className="input"
                placeholder="Amina Mwinyi"
              />
            </Field>
            <Field label={t('users.email')} required>
              <input
                type="email"
                required
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                className="input"
                placeholder="name@business.co.tz"
              />
            </Field>
            <Field label={t('auth.phone')}>
              <input
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                className="input"
              />
            </Field>
            <Field label={t('users.role')} required>
              <Select value={form.role_slug} onChange={(event) => setForm({ ...form, role_slug: event.target.value })}>
                {ROLES.map((role) => (
                  <option key={role.value} value={role.value}>{t(role.key)}</option>
                ))}
              </Select>
            </Field>
            {isSuper && (
              <Field label={t('users.org')} required>
                <Select
                  value={form.organization_id}
                  onChange={(event) => setForm({ ...form, organization_id: event.target.value })}
                >
                  <option value="">—</option>
                  {(organizations.data || []).map((org) => (
                    <option key={org.id} value={org.id}>{org.name}</option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label={t('users.password')} hint={t('auth.passwordHint')} required className="sm:col-span-2">
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                className="input"
              />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editUser)}
        onClose={() => !busy && setEditUser(null)}
        title={t('common.edit')}
        footer={
          <>
            <button type="button" onClick={() => setEditUser(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="edit-user-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('common.save')}
            </button>
          </>
        }
      >
        {editForm && (
          <form id="edit-user-form" onSubmit={submitEdit} className="space-y-4">
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            <Field label={t('users.name')} required>
              <input
                required
                minLength={2}
                value={editForm.full_name}
                onChange={(event) => setEditForm({ ...editForm, full_name: event.target.value })}
                className="input"
              />
            </Field>
            <Field label={t('auth.phone')}>
              <input
                value={editForm.phone}
                onChange={(event) => setEditForm({ ...editForm, phone: event.target.value })}
                className="input"
              />
            </Field>
            {!editForm.is_super && (
              <Field label={t('users.role')}>
                <Select
                  value={editForm.role_slug}
                  onChange={(event) => setEditForm({ ...editForm, role_slug: event.target.value })}
                >
                  {ROLES.map((role) => (
                    <option key={role.value} value={role.value}>{t(role.key)}</option>
                  ))}
                </Select>
              </Field>
            )}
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
      <Modal
        open={Boolean(resetUser)}
        onClose={() => !busy && setResetUser(null)}
        title={t('users.resetTitle')}
        subtitle={resetUser ? `${resetUser.full_name} · ${resetUser.email}` : ''}
        footer={
          <>
            <button type="button" onClick={() => setResetUser(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="reset-user-form" className="btn-primary" disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
              {t('users.resetPassword')}
            </button>
          </>
        }
      >
        {resetUser && (
          <form id="reset-user-form" onSubmit={submitReset} className="space-y-4">
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            <p className="rounded-xl border border-navy-100 bg-navy-50/60 px-4 py-3 text-[11px] leading-relaxed text-navy-600">
              {t('users.resetBody')}
            </p>
            <Field label={t('users.newPassword')} hint={t('auth.passwordHint')} required>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={resetForm.password}
                onChange={(event) => setResetForm({ ...resetForm, password: event.target.value })}
                className="input"
              />
            </Field>
            <Field label={t('users.confirmNewPassword')} required>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={resetForm.confirm}
                onChange={(event) => setResetForm({ ...resetForm, confirm: event.target.value })}
                className="input"
              />
            </Field>
          </form>
        )}
      </Modal>
    </div>
  )
}
