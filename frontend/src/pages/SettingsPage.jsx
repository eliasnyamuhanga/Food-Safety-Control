import { useEffect, useState } from 'react'
import {
  Activity,
  BellRing,
  Building2,
  CheckCircle2,
  Globe2,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  ShieldCheck,
  User,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { Field, Select, Textarea, Toggle } from '../components/FormField'
import { Spinner } from '../components/Loading'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../lib/i18n'
import { useToast } from '../contexts/ToastContext'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { cn, organizationTypeLabel, titleCase } from '../lib/utils'

const TABS = [
  { key: 'settings.account', icon: User },
  { key: 'settings.changePassword', icon: KeyRound },
  { key: 'settings.organization', icon: Building2, managerOnly: true },
  { key: 'settings.preferences', icon: SettingsIcon },
]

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

export default function SettingsPage() {
  const { user, setUser } = useAuth()
  const { t, language, setLanguage } = useI18n()
  const { addToast } = useToast()
  const isManager = ['super_admin', 'business_owner'].includes(user?.role?.slug)
  const {
    data: health,
    loading: healthLoading,
    error: healthError,
    reload: reloadHealth,
  } = useApi('/api/health')

  const [tab, setTab] = useState(0)
  const [profile, setProfile] = useState({ full_name: user?.full_name || '', phone: user?.phone || '' })
  const [password, setPassword] = useState({ current_password: '', new_password: '', confirm: '' })
  const [org, setOrg] = useState(null)
  const [prefs, setPrefs] = useState({ emailAlerts: true, sms: false, whatsapp: false })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setProfile({ full_name: user?.full_name || '', phone: user?.phone || '' })
  }, [user])

  useEffect(() => {
    if (user?.organization) {
      setOrg({
        id: user.organization.id,
        name: user.organization.name,
        organization_type: user.organization.organization_type,
        email: '',
        phone: '',
        region: '',
        district: '',
        address: '',
      })
      api
        .get(`/api/organizations/${user.organization.id}`)
        .then((data) => {
          setOrg({
            id: data.id,
            name: data.name,
            organization_type: data.organization_type,
            email: data.email || '',
            phone: data.phone || '',
            region: data.region || '',
            district: data.district || '',
            address: data.address || '',
            settings: data.settings || {},
          })
          setPrefs({
            emailAlerts: data.settings?.email_alerts ?? true,
            sms: data.settings?.sms_alerts ?? false,
            whatsapp: data.settings?.whatsapp_alerts ?? false,
          })
        })
        .catch(() => {
          /* organization might not be accessible for this role */
        })
    }
  }, [user?.organization?.id])

  const saveProfile = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const updated = await api.patch('/api/auth/profile', {
        full_name: profile.full_name.trim(),
        phone: profile.phone.trim() || null,
      })
      setUser(updated)
      addToast(t('settings.profileSaved'))
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const savePassword = async (event) => {
    event.preventDefault()
    setError('')
    if (password.new_password !== password.confirm) {
      setError(t('auth.passwordMismatch'))
      return
    }
    setBusy(true)
    try {
      await api.post('/api/auth/change-password', {
        current_password: password.current_password,
        new_password: password.new_password,
      })
      setPassword({ current_password: '', new_password: '', confirm: '' })
      addToast(t('settings.passwordChanged'))
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const saveOrg = async (event) => {
    event.preventDefault()
    if (!org) return
    setBusy(true)
    setError('')
    try {
      await api.patch(`/api/organizations/${org.id}`, {
        name: org.name.trim(),
        organization_type: org.organization_type,
        email: org.email.trim() || null,
        phone: org.phone.trim() || null,
        region: org.region.trim() || null,
        district: org.district.trim() || null,
        address: org.address.trim() || null,
        settings: {
          ...(org.settings || {}),
          email_alerts: prefs.emailAlerts,
          sms_alerts: prefs.sms,
          whatsapp_alerts: prefs.whatsapp,
        },
      })
      addToast(t('settings.saved'))
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const visibleTabs = TABS.filter((item) => !item.managerOnly || isManager)

  return (
    <div>
      <PageHeader eyebrow={t('nav.administration')} title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        <aside className="card h-max p-2">
          {visibleTabs.map((item) => {
            const Icon = item.icon
            const index = TABS.indexOf(item)
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(index)
                  setError('')
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition',
                  tab === index ? 'bg-navy-950 text-white' : 'text-navy-600 hover:bg-navy-50',
                )}
              >
                <Icon className="h-4 w-4" />
                {t(item.key)}
              </button>
            )
          })}
        </aside>

        <div className="space-y-5">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

          {tab === 0 && (
            <form onSubmit={saveProfile} className="card p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-navy-950">{t('settings.account')}</h2>
                  <p className="mt-0.5 text-xs text-navy-500">{t('common.profile')}</p>
                </div>
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy-950 font-display text-sm font-bold text-mint-400">
                  {(user?.full_name || '')
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((part) => part[0]?.toUpperCase())
                    .join('')}
                </span>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label={t('settings.fullName')} required>
                  <input
                    required
                    minLength={2}
                    value={profile.full_name}
                    onChange={(event) => setProfile({ ...profile, full_name: event.target.value })}
                    className="input"
                  />
                </Field>
                <Field label={t('settings.phone')}>
                  <input
                    value={profile.phone}
                    onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
                    className="input"
                  />
                </Field>
                <Field label={t('settings.email')}>
                  <input value={user?.email || ''} readOnly className="input bg-navy-50/60 text-navy-500" />
                </Field>
                <Field label={t('users.role')}>
                  <input value={user?.role?.name || ''} readOnly className="input bg-navy-50/60 text-navy-500" />
                </Field>
                <Field label={t('users.org')} className="sm:col-span-2">
                  <input value={user?.organization?.name || '—'} readOnly className="input bg-navy-50/60 text-navy-500" />
                </Field>
              </div>
              <div className="mt-5 flex justify-end">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                  {t('common.save')}
                </button>
              </div>
            </form>
          )}

          {tab === 1 && (
            <form onSubmit={savePassword} className="card p-5 sm:p-6">
              <h2 className="font-display text-lg font-semibold text-navy-950">{t('settings.changePassword')}</h2>
              <p className="mt-0.5 text-xs text-navy-500">{t('auth.passwordHint')}</p>
              <div className="mt-5 grid max-w-md gap-4">
                <Field label={t('settings.currentPassword')} required>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password.current_password}
                      onChange={(event) => setPassword({ ...password, current_password: event.target.value })}
                      className="input pl-10"
                    />
                  </div>
                </Field>
                <Field label={t('settings.newPassword')} required>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password.new_password}
                    onChange={(event) => setPassword({ ...password, new_password: event.target.value })}
                    className="input"
                  />
                </Field>
                <Field label={t('settings.confirmPassword')} required>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password.confirm}
                    onChange={(event) => setPassword({ ...password, confirm: event.target.value })}
                    className="input"
                  />
                </Field>
              </div>
              <div className="mt-5 flex justify-end">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? <Spinner className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                  {t('common.save')}
                </button>
              </div>
            </form>
          )}

          {tab === 2 && isManager && org && (
            <form onSubmit={saveOrg} className="card p-5 sm:p-6">
              <h2 className="font-display text-lg font-semibold text-navy-950">{t('settings.organization')}</h2>
              <p className="mt-0.5 text-xs text-navy-500">{t('orgs.subtitle')}</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label={t('settings.orgName')} required className="sm:col-span-2">
                  <input
                    required
                    value={org.name}
                    onChange={(event) => setOrg({ ...org, name: event.target.value })}
                    className="input"
                  />
                </Field>
                <Field label={t('settings.orgType')}>
                  <Select
                    value={org.organization_type}
                    onChange={(event) => setOrg({ ...org, organization_type: event.target.value })}
                  >
                    {ORG_TYPES.map((type) => (
                      <option key={type} value={type}>{titleCase(type)}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={t('settings.contactEmail')}>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
                    <input
                      type="email"
                      value={org.email}
                      onChange={(event) => setOrg({ ...org, email: event.target.value })}
                      className="input pl-10"
                    />
                  </div>
                </Field>
                <Field label={t('settings.contactPhone')}>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
                    <input
                      value={org.phone}
                      onChange={(event) => setOrg({ ...org, phone: event.target.value })}
                      className="input pl-10"
                    />
                  </div>
                </Field>
                <Field label={t('settings.region')}>
                  <input
                    value={org.region}
                    onChange={(event) => setOrg({ ...org, region: event.target.value })}
                    className="input"
                  />
                </Field>
                <Field label={t('settings.district')}>
                  <input
                    value={org.district}
                    onChange={(event) => setOrg({ ...org, district: event.target.value })}
                    className="input"
                  />
                </Field>
                <Field label={t('settings.address')} className="sm:col-span-2">
                  <Textarea
                    rows={2}
                    value={org.address}
                    onChange={(event) => setOrg({ ...org, address: event.target.value })}
                  />
                </Field>
              </div>

              <div className="mt-6 rounded-xl border border-navy-100 bg-navy-50/40 p-4">
                <div className="flex items-center gap-2">
                  <BellRing className="h-4 w-4 text-mint-600" />
                  <p className="text-xs font-semibold text-navy-900">{t('settings.integrations')}</p>
                </div>
                <div className="mt-3 space-y-3">
                  <Toggle
                    checked={prefs.emailAlerts}
                    onChange={(value) => setPrefs({ ...prefs, emailAlerts: value })}
                    label={t('settings.emailAlerts')}
                    description={t('settings.emailAlertsBody')}
                  />
                  <Toggle
                    checked={prefs.sms}
                    onChange={(value) => setPrefs({ ...prefs, sms: value })}
                    label={t('settings.sms')}
                    description={t('settings.comingSoonBody')}
                  />
                  <Toggle
                    checked={prefs.whatsapp}
                    onChange={(value) => setPrefs({ ...prefs, whatsapp: value })}
                    label={t('settings.whatsapp')}
                    description={t('settings.comingSoonBody')}
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end">
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                  {t('common.save')}
                </button>
              </div>
            </form>
          )}

          {tab === 3 && (
            <div className="space-y-5">
              <div className="card p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <Globe2 className="h-4 w-4 text-mint-600" />
                  <h2 className="font-display text-lg font-semibold text-navy-950">{t('settings.language')}</h2>
                </div>
                <p className="mt-1 text-xs text-navy-500">{t('settings.languageBody')}</p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {[
                    { value: 'en', title: 'English', body: 'Interface and reports in English.' },
                    { value: 'sw', title: 'Kiswahili', body: 'Kiolesura na ripoti kwa Kiswahili.' },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setLanguage(option.value)}
                      className={cn(
                        'rounded-xl border p-4 text-left transition',
                        language === option.value
                          ? 'border-mint-400 bg-mint-50 ring-1 ring-mint-300'
                          : 'border-navy-100 bg-white hover:border-navy-200',
                      )}
                    >
                      <p className="text-sm font-semibold text-navy-900">{option.title}</p>
                      <p className="mt-0.5 text-[11px] text-navy-500">{option.body}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="card p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-mint-600" />
                    <div>
                      <h2 className="font-display text-lg font-semibold text-navy-950">{t('settings.systemStatus')}</h2>
                      <p className="mt-0.5 text-xs text-navy-500">{t('settings.systemStatusBody')}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={reloadHealth}
                    disabled={healthLoading}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', healthLoading && 'animate-spin')} />
                    {t('settings.recheck')}
                  </button>
                </div>
                <div
                  className={cn(
                    'mt-4 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium',
                    healthError
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : health
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-navy-100 bg-navy-50 text-navy-500',
                  )}
                >
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      healthError ? 'bg-red-500' : health ? 'bg-emerald-500' : 'bg-navy-300',
                    )}
                  />
                  {healthError
                    ? t('settings.systemOffline')
                    : health
                      ? t('settings.systemOnline')
                      : t('common.loading')}
                </div>
                <dl className="mt-4 grid gap-2 sm:grid-cols-3">
                  {[
                    [t('settings.version'), health?.version || '—'],
                    [t('settings.environment'), health?.environment || '—'],
                    [t('settings.database'), health?.database || '—'],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-navy-100 bg-white px-3 py-2">
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-navy-400">
                        {label}
                      </dt>
                      <dd className="mt-0.5 text-xs font-semibold text-navy-800">{value}</dd>
                    </div>
                  ))}
                </dl>
                {health && health.environment !== 'production' && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] leading-relaxed text-amber-900">
                    <p className="font-semibold">{t('settings.notProd')}</p>
                    <p className="mt-1">{t('settings.notProdBody')}</p>
                  </div>
                )}
              </div>

              <div className="card p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-mint-600" />
                  <h2 className="font-display text-lg font-semibold text-navy-950">{t('settings.safetyPolicy')}</h2>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-navy-500">{t('settings.safetyPolicyBody')}</p>
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] leading-relaxed text-amber-900">
                  {t('footer.safetyNote')}
                </div>
              </div>

              <div className="card p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <SettingsIcon className="h-4 w-4 text-navy-500" />
                  <h2 className="font-display text-lg font-semibold text-navy-950">{t('settings.integrations')}</h2>
                </div>
                <p className="mt-1 text-xs text-navy-500">{t('settings.comingSoonBody')}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {['settings.emailAlerts', 'settings.sms', 'settings.whatsapp'].map((key) => (
                    <div key={key} className="rounded-lg border border-navy-100 px-3 py-2 text-[11px] text-navy-500">
                      {t(key)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
