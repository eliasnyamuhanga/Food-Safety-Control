import { Languages } from 'lucide-react'
import { useI18n } from '../lib/i18n'
import { cn } from '../lib/utils'

export default function LanguageSwitcher({ light = false, compact = false }) {
  const { language, setLanguage, t } = useI18n()
  return (
    <div
      className={cn(
        'inline-flex items-center gap-0.5 rounded-lg p-0.5',
        light ? 'bg-white/10 ring-1 ring-white/15' : 'bg-navy-50 ring-1 ring-navy-100',
      )}
      title={t('language.switch')}
    >
      {!compact && (
        <Languages className={cn('ml-1.5 h-3.5 w-3.5', light ? 'text-navy-300' : 'text-navy-400')} />
      )}
      {['en', 'sw'].map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLanguage(code)}
          className={cn(
            'rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition',
            language === code
              ? light
                ? 'bg-white text-navy-900'
                : 'bg-white text-navy-900 shadow-sm'
              : light
                ? 'text-navy-200 hover:text-white'
                : 'text-navy-500 hover:text-navy-800',
          )}
        >
          {code === 'en' ? 'EN' : 'SW'}
        </button>
      ))}
    </div>
  )
}
