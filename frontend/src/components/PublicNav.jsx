import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Menu, X } from 'lucide-react'
import Logo from './Logo'
import LanguageSwitcher from './LanguageSwitcher'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../contexts/AuthContext'

export default function PublicNav() {
  const { t } = useI18n()
  const { isAuthenticated } = useAuth()
  const [open, setOpen] = useState(false)
  const location = useLocation()

  useEffect(() => setOpen(false), [location.pathname, location.hash])

  const links = [
    { href: '/#features', label: t('landing.featuresEyebrow') },
    { href: '/#how-it-works', label: t('landing.howEyebrow') },
    { href: '/education', label: t('education.title') },
    { href: '/#pilot', label: t('landing.ctaTitle') },
  ]

  return (
    <header className="sticky top-0 z-50 border-b border-navy-100/80 bg-white/90 backdrop-blur-xl">
      <div className="container-page flex h-[72px] items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-navy-600 transition hover:bg-navy-50 hover:text-navy-950"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          <LanguageSwitcher />
          {isAuthenticated ? (
            <Link to="/dashboard" className="btn-primary">
              {t('notFound.dashboard')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn-ghost text-sm">
                {t('landing.signIn')}
              </Link>
              <Link to="/register" className="btn-primary">
                {t('landing.getStarted')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="rounded-lg p-2 text-navy-700 hover:bg-navy-50 lg:hidden"
          aria-label="Toggle navigation"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-navy-100 bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-1">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-navy-700 hover:bg-navy-50"
              >
                {link.label}
              </a>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-navy-100 pt-4">
            <LanguageSwitcher />
            <div className="flex gap-2">
              {isAuthenticated ? (
                <Link to="/dashboard" className="btn-primary btn-sm">
                  {t('notFound.dashboard')}
                </Link>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary btn-sm">
                    {t('landing.signIn')}
                  </Link>
                  <Link to="/register" className="btn-primary btn-sm">
                    {t('landing.getStarted')}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
