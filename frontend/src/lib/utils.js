export function cn(...values) {
  return values.filter(Boolean).join(' ')
}

export function formatDate(value, language = 'en', options = {}) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(language === 'sw' ? 'sw-TZ' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...options,
  }).format(date)
}

export function formatDateTime(value, language = 'en') {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(language === 'sw' ? 'sw-TZ' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatTime(value, language = 'en') {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(language === 'sw' ? 'sw-TZ' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function relativeTime(value, t, language = 'en') {
  if (!value) return t('common.never')
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return '—'
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000))
  if (seconds < 60) return t('common.justNow')
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return t('common.minutesAgo', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('common.hoursAgo', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 30) return t('common.daysAgo', { count: days })
  return formatDate(value, language)
}

export function formatTemp(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return `${Number(value).toFixed(digits)}°C`
}

export function titleCase(value = '') {
  return String(value)
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function riskColor(level) {
  return (
    {
      low: {
        text: 'text-emerald-700',
        bg: 'bg-emerald-50',
        border: 'border-emerald-200',
        dot: 'bg-emerald-500',
        hex: '#10B981',
      },
      medium: {
        text: 'text-amber-700',
        bg: 'bg-amber-50',
        border: 'border-amber-200',
        dot: 'bg-amber-500',
        hex: '#F59E0B',
      },
      high: {
        text: 'text-orange-700',
        bg: 'bg-orange-50',
        border: 'border-orange-200',
        dot: 'bg-orange-500',
        hex: '#F97316',
      },
      critical: {
        text: 'text-red-700',
        bg: 'bg-red-50',
        border: 'border-red-200',
        dot: 'bg-red-500',
        hex: '#EF4444',
      },
    }[level] || {
      text: 'text-navy-600',
      bg: 'bg-navy-50',
      border: 'border-navy-200',
      dot: 'bg-navy-400',
      hex: '#648EAF',
    }
  )
}

export function statusTone(status) {
  const tones = {
    online: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    stored: 'bg-sky-50 text-sky-700 border-sky-200',
    scheduled: 'bg-sky-50 text-sky-700 border-sky-200',
    in_progress: 'bg-sky-50 text-sky-700 border-sky-200',
    acknowledged: 'bg-amber-50 text-amber-700 border-amber-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    medium: 'bg-amber-50 text-amber-700 border-amber-200',
    critical: 'bg-red-50 text-red-700 border-red-200',
    high: 'bg-orange-50 text-orange-700 border-orange-200',
    open: 'bg-red-50 text-red-700 border-red-200',
    offline: 'bg-red-50 text-red-700 border-red-200',
    never_connected: 'bg-navy-100 text-navy-600 border-navy-200',
    inactive: 'bg-navy-100 text-navy-500 border-navy-200',
    consumed: 'bg-navy-100 text-navy-600 border-navy-200',
    discarded: 'bg-navy-100 text-navy-600 border-navy-200',
    expired: 'bg-red-50 text-red-700 border-red-200',
    info: 'bg-sky-50 text-sky-700 border-sky-200',
    low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    fail: 'bg-red-50 text-red-700 border-red-200',
    na: 'bg-navy-100 text-navy-600 border-navy-200',
  }
  return tones[status] || 'bg-navy-50 text-navy-600 border-navy-200'
}

export function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

export function toInputDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10)
}

export function toInputDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16)
}

export function isoFromDateInput(value) {
  if (!value) return null
  return new Date(value).toISOString()
}

export function localizedCategory(item, language) {
  if (!item) return '—'
  return language === 'sw' && item.category_name_sw ? item.category_name_sw : item.category_name || '—'
}

export function organizationTypeLabel(value = '') {
  return titleCase(value)
}
