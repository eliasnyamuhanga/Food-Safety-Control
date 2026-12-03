import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BellRing,
  Boxes,
  BrainCircuit,
  Building2,
  ChevronDown,
  ClipboardCheck,
  Cpu,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  Thermometer,
  Users,
  X,
} from 'lucide-react'
import Logo from './Logo'
import LanguageSwitcher from './LanguageSwitcher'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../lib/i18n'
import { useToast } from '../contexts/ToastContext'
import { api } from '../lib/api'
import { cn, initials, relativeTime } from '../lib/utils'

const NAV = [
  {
    label: 'nav.overview',
    items: [{ to: '/dashboard', icon: LayoutDashboard, key: 'nav.overview', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] }],
  },
  {
    label: 'nav.operations',
    items: [
      { to: '/monitoring', icon: Thermometer, key: 'nav.monitoring', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] },
      { to: '/devices', icon: Cpu, key: 'nav.devices', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] },
      { to: '/locations', icon: MapPin, key: 'nav.locations', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] },
      { to: '/alerts', icon: BellRing, key: 'nav.alerts', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] },
      { to: '/food', icon: Boxes, key: 'nav.food', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] },
      { to: '/inspections', icon: ClipboardCheck, key: 'nav.inspections', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] },
    ],
  },
  {
    label: 'nav.intelligence',
    items: [{ to: '/analytics', icon: BrainCircuit, key: 'nav.analytics', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] }],
  },
  {
    label: 'nav.administration',
    items: [
      { to: '/users', icon: Users, key: 'nav.users', roles: ['super_admin', 'business_owner'] },
      { to: '/organizations', icon: Building2, key: 'nav.organizations', roles: ['super_admin'] },
      { to: '/audit', icon: ScrollText, key: 'nav.audit', roles: ['super_admin', 'business_owner'] },
      { to: '/settings', icon: Settings, key: 'nav.settings', roles: ['super_admin', 'business_owner', 'food_safety_inspector', 'staff'] },
    ],
  },
]

function NotificationBell() {
  const { t } = useI18n()
  const { addToast } = useToast()
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState(0)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const wrapper = useRef(null)

  const load = async () => {
    try {
      const [unread, list] = await Promise.all([
        api.get('/api/notifications/unread-count'),
        api.get('/api/notifications?limit=8'),
      ])
      setCount(unread.unread || 0)
      setItems(list || [])
    } catch {
      /* notifications are non-critical */
    }
  }

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 30000)
    const onClick = (event) => {
      if (wrapper.current && !wrapper.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('mousedown', onClick)
    }
  }, [])

  const openPanel = async () => {
    setOpen((value) => !value)
    if (!open) {
      setLoading(true)
      await load()
      setLoading(false)
    }
  }

  const markRead = async (item) => {
    if (!item.is_read) {
      try {
        await api.post(`/api/notifications/${item.id}/read`)
        setItems((current) => current.map((row) => (row.id === item.id ? { ...row, is_read: true } : row)))
        setCount((value) => Math.max(0, value - 1))
      } catch {
        addToast(t('toast.error'), 'error')
      }
    }
  }

  const markAll = async () => {
    try {
      await api.post('/api/notifications/read-all')
      setItems((current) => current.map((row) => ({ ...row, is_read: true })))
      setCount(0)
    } catch {
      addToast(t('toast.error'), 'error')
    }
  }

  return (
    <div className="relative" ref={wrapper}>
      <button
        type="button"
        onClick={openPanel}
        className="relative rounded-xl p-2.5 text-navy-600 transition hover:bg-navy-50 hover:text-navy-900"
        aria-label="Notifications"
      >
        <BellRing className="h-5 w-5" />
        {count > 0 && (
          <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white">
            {count > 9 ? '9+' : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(92vw,360px)] animate-slide-up overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-elevated">
          <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3">
            <p className="text-sm font-semibold text-navy-900">{t('nav.alerts')}</p>
            {count > 0 && (
              <button type="button" onClick={markAll} className="text-[11px] font-semibold text-mint-600 hover:text-mint-700">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[340px] overflow-y-auto">
            {loading && <p className="px-4 py-6 text-center text-xs text-navy-400">{t('common.loading')}</p>}
            {!loading && !items.length && (
              <p className="px-4 py-8 text-center text-xs text-navy-400">{t('dash.noAlertsBody')}</p>
            )}
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => markRead(item)}
                className={cn(
                  'flex w-full gap-3 border-b border-navy-50 px-4 py-3 text-left transition hover:bg-navy-50/60',
                  !item.is_read && 'bg-mint-50/40',
                )}
              >
                <span
                  className={cn(
                    'mt-1 h-2 w-2 shrink-0 rounded-full',
                    item.is_read ? 'bg-navy-200' : 'bg-mint-500',
                  )}
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-navy-900">{item.title}</span>
                  <span className="mt-0.5 block line-clamp-2 text-[11px] leading-relaxed text-navy-500">{item.message}</span>
                  <span className="mt-1 block text-[10px] text-navy-400">{relativeTime(item.created_at, t)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function AppShell() {
  const { user, logout } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    setMobileOpen(false)
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const handleOnline = () => setOnline(true)
    const handleOffline = () => setOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const groups = useMemo(
    () =>
      NAV.map((group) => ({
        ...group,
        items: group.items.filter((item) => item.roles.includes(user?.role?.slug)),
      })).filter((group) => group.items.length),
    [user?.role?.slug],
  )

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-950">
      <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-white/[0.07] px-5">
        <Logo variant="light" />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-navy-300 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="section-label mb-2">{t(group.label)}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn('sidebar-link', isActive && 'sidebar-link-active')
                    }
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0 opacity-80" />
                    <span className="truncate">{t(item.key)}</span>
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="shrink-0 border-t border-white/[0.07] p-3">
        <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/[0.06]">
          <div className="flex items-center gap-2 text-mint-400">
            <ShieldCheck className="h-4 w-4" />
            <p className="text-[10px] font-bold uppercase tracking-[0.14em]">{t('brand.tagline')}</p>
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-navy-300">{t('footer.safetyNote')}</p>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#F4F7FA]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm"
          />
          <div className="absolute inset-y-0 left-0 w-[280px] animate-slide-right">{sidebar}</div>
        </div>
      )}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-30 border-b border-navy-100/80 bg-white/90 backdrop-blur-xl">
          <div className="flex h-[72px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-navy-700 hover:bg-navy-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-navy-400">
                {user?.organization?.name || t('common.demo')}
              </p>
              <p className="truncate text-sm font-semibold text-navy-900">
                {user?.role?.name}
              </p>
            </div>
            <LanguageSwitcher />
            <NotificationBell />
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((value) => !value)}
                className="flex items-center gap-2 rounded-xl border border-navy-100 bg-white p-1.5 pr-2 transition hover:border-navy-200 hover:bg-navy-50"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-navy-950 text-[11px] font-bold text-mint-400">
                  {initials(user?.full_name)}
                </span>
                <span className="hidden max-w-[120px] truncate text-xs font-semibold text-navy-800 sm:block">
                  {user?.full_name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-navy-400" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-12 z-50 w-60 animate-slide-up overflow-hidden rounded-xl border border-navy-100 bg-white shadow-elevated">
                  <div className="border-b border-navy-50 px-4 py-3">
                    <p className="truncate text-sm font-semibold text-navy-900">{user?.full_name}</p>
                    <p className="truncate text-[11px] text-navy-500">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/settings')}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-navy-700 hover:bg-navy-50"
                  >
                    <Settings className="h-4 w-4" />
                    {t('settings.account')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      logout()
                      navigate('/login')
                    }}
                    className="flex w-full items-center gap-2.5 border-t border-navy-50 px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    {t('common.logout')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {!online && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
            {t('common.offline')}
          </div>
        )}

        <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1400px] animate-fade-in">
            <Outlet />
          </div>
          <footer className="mx-auto mt-8 flex w-full max-w-[1400px] flex-col gap-1 border-t border-navy-100 pt-5 text-[10px] leading-relaxed text-navy-400 sm:flex-row sm:items-center sm:justify-between">
            <p>{t('footer.safetyNote')}</p>
            <p>{t('footer.version')}</p>
          </footer>
        </main>
      </div>
    </div>
  )
}
