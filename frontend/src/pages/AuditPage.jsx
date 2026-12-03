import { useMemo, useState } from 'react'
import { Download, Filter, ScrollText, Search, ShieldCheck } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import Badge from '../components/Badge'
import EmptyState from '../components/EmptyState'
import { Select } from '../components/FormField'
import { PageLoader } from '../components/Loading'
import { useI18n } from '../lib/i18n'
import { useToast } from '../contexts/ToastContext'
import { useApi } from '../lib/useApi'
import { api } from '../lib/api'
import { formatDateTime, titleCase } from '../lib/utils'

export default function AuditPage() {
  const { t, language } = useI18n()
  const { addToast } = useToast()
  const { data, loading } = useApi('/api/audit-logs?limit=300', { deps: [] })
  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('')

  const actions = useMemo(() => {
    const set = new Set((data || []).map((row) => row.action))
    return Array.from(set).sort()
  }, [data])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return (data || []).filter(
      (row) =>
        (!actionFilter || row.action === actionFilter) &&
        (!term ||
          row.user_name?.toLowerCase().includes(term) ||
          row.entity_type?.toLowerCase().includes(term) ||
          row.action.toLowerCase().includes(term) ||
          JSON.stringify(row.details || {}).toLowerCase().includes(term)),
    )
  }, [data, search, actionFilter])

  const exportLogs = async () => {
    try {
      await api.download('/api/audit-logs/export.csv')
      addToast(t('toast.downloaded'))
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.administration')}
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        actions={
          <button type="button" onClick={exportLogs} className="btn-secondary">
            <Download className="h-4 w-4" />
            {t('audit.export')}
          </button>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-xl border border-navy-100 bg-white px-4 py-3 text-[11px] leading-relaxed text-navy-500">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-600" />
        <p>
          Audit entries record who did what and when. Details are append-only from the application&apos;s
          perspective and support traceability during reviews.
        </p>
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
          <Select value={actionFilter} onChange={(event) => setActionFilter(event.target.value)} className="w-full sm:w-auto">
            <option value="">{t('audit.action')}: {t('common.all')}</option>
            {actions.map((action) => (
              <option key={action} value={action}>{action}</option>
            ))}
          </Select>
        </div>

        {loading && !data ? (
          <PageLoader />
        ) : !filtered.length ? (
          <EmptyState icon={ScrollText} title={t('audit.noLogs')} body={t('audit.noLogsBody')} />
        ) : (
          <div className="table-wrap max-h-[70vh] overflow-y-auto">
            <table className="data-table">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th>{t('audit.time')}</th>
                  <th>{t('audit.actor')}</th>
                  <th>{t('audit.action')}</th>
                  <th>{t('audit.entity')}</th>
                  <th>{t('audit.ip')}</th>
                  <th>{t('audit.details')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap text-[11px]">{formatDateTime(row.created_at, language)}</td>
                    <td className="whitespace-nowrap">
                      <span className="text-xs font-semibold text-navy-900">{row.user_name || t('audit.system')}</span>
                    </td>
                    <td>
                      <Badge status={row.action.includes('delete') || row.action.includes('deactivated') ? 'critical' : row.action.includes('created') ? 'active' : 'info'}>
                        {titleCase(row.action)}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap text-[11px]">
                      {titleCase(row.entity_type)}
                      {row.entity_id ? <span className="text-navy-400"> #{row.entity_id}</span> : null}
                    </td>
                    <td className="whitespace-nowrap font-mono text-[10px] text-navy-400">{row.ip_address || '—'}</td>
                    <td className="max-w-[320px]">
                      <p className="truncate font-mono text-[10px] text-navy-500">
                        {Object.keys(row.details || {}).length ? JSON.stringify(row.details) : '—'}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
