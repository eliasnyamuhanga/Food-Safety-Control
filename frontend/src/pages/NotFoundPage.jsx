import { Link } from 'react-router-dom'
import { ArrowLeft, LayoutDashboard, SearchX } from 'lucide-react'
import Logo from '../components/Logo'
import { useAuth } from '../contexts/AuthContext'
import { useI18n } from '../lib/i18n'

export default function NotFoundPage() {
  const { t } = useI18n()
  const { isAuthenticated } = useAuth()

  return (
    <div className="grid min-h-screen place-items-center bg-[#F4F7FA] px-5">
      <div className="w-full max-w-md text-center">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white text-navy-400 shadow-card ring-1 ring-navy-100">
          <SearchX className="h-7 w-7" />
        </span>
        <p className="mt-6 font-display text-6xl font-bold tracking-tight text-navy-950">404</p>
        <h1 className="mt-2 font-display text-xl font-semibold text-navy-900">{t('notFound.title')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-navy-500">{t('notFound.body')}</p>
        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          <Link to="/" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" />
            {t('notFound.home')}
          </Link>
          <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn-primary">
            <LayoutDashboard className="h-4 w-4" />
            {t('notFound.dashboard')}
          </Link>
        </div>
      </div>
    </div>
  )
}
