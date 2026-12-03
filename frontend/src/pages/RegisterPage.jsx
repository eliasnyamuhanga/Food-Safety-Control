import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Building2, Eye, EyeOff, Lock, Mail, MapPin, Phone, User } from 'lucide-react'
import AuthLayout from '../components/AuthLayout'
import { Field, Select } from '../components/FormField'
import { Spinner } from '../components/Loading'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../lib/i18n'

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

export default function RegisterPage() {
  const { t } = useI18n()
  const { register, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    organization_name: '',
    organization_type: 'restaurant',
    full_name: '',
    email: '',
    phone: '',
    region: '',
    district: '',
    password: '',
    confirmPassword: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  if (isAuthenticated) return <Navigate to="/dashboard" replace />

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (form.password !== form.confirmPassword) {
      setError(t('auth.passwordMismatch'))
      return
    }
    setLoading(true)
    try {
      await register({
        organization_name: form.organization_name.trim(),
        organization_type: form.organization_type,
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        region: form.region.trim() || null,
        district: form.district.trim() || null,
        password: form.password,
      })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSubtitle')}
      footer={
        <>
          {t('auth.hasAccount')}{' '}
          <Link to="/login" className="font-semibold text-mint-600 hover:text-mint-700">
            {t('auth.signIn')}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('auth.orgName')} required className="sm:col-span-2">
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input
                required
                minLength={2}
                value={form.organization_name}
                onChange={update('organization_name')}
                placeholder="Majimaji Restaurant"
                className="input pl-10"
              />
            </div>
          </Field>
          <Field label={t('auth.orgType')} required>
            <Select value={form.organization_type} onChange={update('organization_type')}>
              {ORG_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('auth.fullName')} required>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input
                required
                minLength={2}
                value={form.full_name}
                onChange={update('full_name')}
                placeholder="Amina Mwinyi"
                className="input pl-10"
              />
            </div>
          </Field>
          <Field label={t('auth.email')} required className="sm:col-span-2">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input
                type="email"
                required
                autoComplete="email"
                value={form.email}
                onChange={update('email')}
                placeholder="owner@business.co.tz"
                className="input pl-10"
              />
            </div>
          </Field>
          <Field label={t('auth.phone')}>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input
                value={form.phone}
                onChange={update('phone')}
                placeholder="+255 7xx xxx xxx"
                className="input pl-10"
              />
            </div>
          </Field>
          <Field label={t('auth.region')}>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input
                value={form.region}
                onChange={update('region')}
                placeholder="Dar es Salaam"
                className="input pl-10"
              />
            </div>
          </Field>
          <Field label={t('auth.district')}>
            <input
              value={form.district}
              onChange={update('district')}
              placeholder="Kinondoni"
              className="input"
            />
          </Field>
          <Field label={t('auth.password')} hint={t('auth.passwordHint')} required>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={form.password}
                onChange={update('password')}
                className="input pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-navy-400 hover:bg-navy-50"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>
          <Field label={t('auth.confirmPassword')} required className="sm:col-span-2">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={update('confirmPassword')}
              className="input"
            />
          </Field>
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full py-3">
          {loading ? <Spinner className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
          {loading ? t('auth.registering') : t('auth.register')}
        </button>
      </form>
    </AuthLayout>
  )
}
