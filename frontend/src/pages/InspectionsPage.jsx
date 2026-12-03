import { useMemo, useState } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  MapPin,
  Plus,
  Trash2,
  UserCheck,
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
import { cn, formatDate, formatDateTime, titleCase, toInputDateTime } from '../lib/utils'

const DEFAULT_QUESTIONS = [
  'Cold storage is within the required temperature range.',
  'Frozen storage is at or below the required temperature.',
  'Temperature records are complete and up to date.',
  'Raw and ready-to-eat food are separated.',
  'Food is labelled with batch and expiry date.',
  'Surfaces and utensils are clean and sanitised.',
  'Hand-washing facilities are stocked and accessible.',
  'Pests and waste are controlled.',
  'Staff handling food are trained and healthy.',
  'Expired or spoiled food is segregated and documented.',
]

const STATUSES = ['scheduled', 'in_progress', 'completed']

function blankChecklist() {
  return DEFAULT_QUESTIONS.map((question) => ({ question, answer: 'pass', note: '' }))
}

export default function InspectionsPage() {
  const { user } = useAuth()
  const { t, language } = useI18n()
  const { addToast } = useToast()
  const canManage = ['super_admin', 'business_owner', 'food_safety_inspector'].includes(user?.role?.slug)

  const inspections = useApi('/api/inspections', { deps: [] })
  const locations = useApi('/api/locations', { deps: [] })
  const people = useApi('/api/users', { enabled: canManage, deps: [canManage] })

  const [status, setStatus] = useState('')
  const [scheduleModal, setScheduleModal] = useState(false)
  const [completeModal, setCompleteModal] = useState(null)
  const [detailsModal, setDetailsModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [scheduleForm, setScheduleForm] = useState({
    location_id: '',
    inspector_id: '',
    scheduled_for: toInputDateTime(new Date(Date.now() + 86400000)),
    findings: '',
    recommendations: '',
    checklist: blankChecklist().map((row) => ({ ...row, answer: 'na' })),
  })
  const [checklist, setChecklist] = useState(blankChecklist())
  const [completeInfo, setCompleteInfo] = useState({ findings: '', recommendations: '' })

  const inspectorOptions = useMemo(
    () =>
      (people.data || []).filter((person) =>
        ['food_safety_inspector', 'business_owner'].includes(person.role.slug),
      ),
    [people.data],
  )

  const filtered = useMemo(
    () => (inspections.data || []).filter((row) => !status || row.status === status),
    [inspections.data, status],
  )

  const summary = useMemo(() => {
    const rows = inspections.data || []
    const completed = rows.filter((row) => row.status === 'completed')
    return {
      total: rows.length,
      scheduled: rows.filter((row) => row.status === 'scheduled').length,
      completed: completed.length,
      averageScore:
        completed.filter((row) => row.score !== null).length > 0
          ? Math.round(
              completed.reduce((sum, row) => sum + (row.score || 0), 0) /
                completed.filter((row) => row.score !== null).length,
            )
          : null,
    }
  }, [inspections.data])

  const openSchedule = () => {
    setError('')
    setScheduleForm({
      location_id: locations.data?.[0]?.id ?? '',
      inspector_id: '',
      scheduled_for: toInputDateTime(new Date(Date.now() + 86400000)),
      findings: '',
      recommendations: '',
      checklist: blankChecklist().map((row) => ({ ...row, answer: 'na' })),
    })
    setScheduleModal(true)
  }

  const submitSchedule = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post('/api/inspections', {
        location_id: scheduleForm.location_id ? Number(scheduleForm.location_id) : null,
        inspector_id: scheduleForm.inspector_id ? Number(scheduleForm.inspector_id) : null,
        scheduled_for: new Date(scheduleForm.scheduled_for).toISOString(),
        findings: scheduleForm.findings.trim() || null,
        recommendations: scheduleForm.recommendations.trim() || null,
        checklist: scheduleForm.checklist,
      })
      addToast(t('insp.createdToast'))
      setScheduleModal(false)
      inspections.reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const openComplete = (inspection) => {
    setError('')
    const existing = Array.isArray(inspection.checklist) && inspection.checklist.length
      ? inspection.checklist.map((row) => ({
          question: row.question,
          answer: row.answer || 'pass',
          note: row.note || '',
        }))
      : blankChecklist()
    setChecklist(existing)
    setCompleteInfo({ findings: inspection.findings || '', recommendations: inspection.recommendations || '' })
    setCompleteModal(inspection)
  }

  const submitComplete = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post(`/api/inspections/${completeModal.id}/complete`, {
        checklist: checklist.filter((row) => row.question.trim().length >= 2),
        findings: completeInfo.findings.trim() || null,
        recommendations: completeInfo.recommendations.trim() || null,
      })
      addToast(t('insp.completedToast'))
      setCompleteModal(null)
      inspections.reload()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const startInspection = async (inspection) => {
    try {
      await api.patch(`/api/inspections/${inspection.id}`, { status: 'in_progress' })
      inspections.reload()
    } catch (err) {
      addToast(err.message || t('toast.error'), 'error')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.operations')}
        title={t('insp.title')}
        subtitle={t('insp.subtitle')}
        actions={
          canManage ? (
            <button type="button" onClick={openSchedule} className="btn-primary">
              <Plus className="h-4 w-4" />
              {t('insp.schedule')}
            </button>
          ) : null
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: t('insp.title'), value: summary.total, icon: ClipboardList, tone: 'bg-navy-50 text-navy-700' },
          { label: t('insp.scheduled'), value: summary.scheduled, icon: CalendarClock, tone: 'bg-sky-50 text-sky-700' },
          { label: t('insp.completed'), value: summary.completed, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700' },
          { label: t('insp.score'), value: summary.averageScore !== null ? `${summary.averageScore}%` : '—', icon: UserCheck, tone: 'bg-amber-50 text-amber-700' },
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

      <div className="mb-4 flex justify-end">
        <Select value={status} onChange={(event) => setStatus(event.target.value)} className="w-full sm:w-auto">
          <option value="">{t('common.all')}</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>{titleCase(value)}</option>
          ))}
        </Select>
      </div>

      {inspections.loading && !inspections.data ? (
        <PageLoader />
      ) : !filtered.length ? (
        <div className="card">
          <EmptyState
            icon={ClipboardCheck}
            title={t('insp.noInspections')}
            body={t('insp.noInspectionsBody')}
            action={
              canManage ? (
                <button type="button" onClick={openSchedule} className="btn-primary">
                  <Plus className="h-4 w-4" />
                  {t('insp.schedule')}
                </button>
              ) : null
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((inspection) => {
            const overdue =
              inspection.status !== 'completed' && new Date(inspection.scheduled_for) < new Date()
            return (
              <article key={inspection.id} className="card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <span
                      className={cn(
                        'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                        inspection.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : overdue
                            ? 'bg-red-50 text-red-600'
                            : 'bg-sky-50 text-sky-700',
                      )}
                    >
                      <ClipboardCheck className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-sm font-semibold text-navy-950">
                        {inspection.location_name || t('common.notSpecified')}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-navy-400">
                        <Clock className="h-3 w-3" />
                        {formatDateTime(inspection.scheduled_for, language)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge status={inspection.status}>{titleCase(inspection.status)}</Badge>
                    {overdue && <Badge status="critical">{t('insp.overdue')}</Badge>}
                    {inspection.score !== null && (
                      <span className="font-display text-sm font-bold text-navy-900">{inspection.score}%</span>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] text-navy-500">
                  <p className="flex items-center gap-1">
                    <UserCheck className="h-3 w-3" /> {inspection.inspector_name || '—'}
                  </p>
                  <p className="flex items-center gap-1">
                    <ClipboardList className="h-3 w-3" />
                    {t('insp.questions', { count: (inspection.checklist || []).length })}
                  </p>
                  {inspection.completed_at && (
                    <p className="col-span-2 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      {t('insp.completed')}: {formatDate(inspection.completed_at, language)}
                    </p>
                  )}
                </div>

                {inspection.findings && (
                  <p className="mt-2 line-clamp-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    {inspection.findings}
                  </p>
                )}

                <div className="mt-auto flex flex-wrap gap-2 border-t border-navy-50 pt-3">
                  <button type="button" onClick={() => setDetailsModal(inspection)} className="btn-secondary btn-sm">
                    {t('insp.details')}
                  </button>
                  {canManage && inspection.status === 'scheduled' && (
                    <button type="button" onClick={() => startInspection(inspection)} className="btn-ghost btn-sm">
                      {t('insp.inProgress')}
                    </button>
                  )}
                  {canManage && inspection.status !== 'completed' && (
                    <button type="button" onClick={() => openComplete(inspection)} className="btn-primary btn-sm">
                      {t('insp.complete')}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      <p className="mt-4 rounded-xl border border-navy-100 bg-white px-4 py-3 text-[10px] leading-relaxed text-navy-400">
        {t('insp.autoAction')}
      </p>

      <Modal
        open={scheduleModal}
        onClose={() => !busy && setScheduleModal(false)}
        title={t('insp.createTitle')}
        subtitle={t('insp.defaultQuestions')}
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setScheduleModal(false)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="schedule-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('insp.schedule')}
            </button>
          </>
        }
      >
        <form id="schedule-form" onSubmit={submitSchedule} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('insp.location')}>
              <Select
                value={scheduleForm.location_id}
                onChange={(event) => setScheduleForm({ ...scheduleForm, location_id: event.target.value })}
              >
                <option value="">{t('common.notSpecified')}</option>
                {(locations.data || []).map((location) => (
                  <option key={location.id} value={location.id}>{location.name}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('insp.inspector')}>
              <Select
                value={scheduleForm.inspector_id}
                onChange={(event) => setScheduleForm({ ...scheduleForm, inspector_id: event.target.value })}
              >
                <option value="">{t('common.notSpecified')}</option>
                {inspectorOptions.map((person) => (
                  <option key={person.id} value={person.id}>{person.full_name}</option>
                ))}
              </Select>
            </Field>
            <Field label={t('insp.date')} required className="sm:col-span-2">
              <input
                type="datetime-local"
                required
                value={scheduleForm.scheduled_for}
                onChange={(event) => setScheduleForm({ ...scheduleForm, scheduled_for: event.target.value })}
                className="input"
              />
            </Field>
          </div>
          <div>
            <p className="label">{t('insp.checklist')}</p>
            <div className="space-y-1.5">
              {scheduleForm.checklist.map((row, index) => (
                <div key={index} className="flex items-start gap-2 rounded-lg border border-navy-100 bg-navy-50/40 px-2.5 py-2">
                  <span className="mt-0.5 text-[10px] font-bold text-navy-400">{index + 1}.</span>
                  <input
                    value={row.question}
                    onChange={(event) => {
                      const next = [...scheduleForm.checklist]
                      next[index] = { ...next[index], question: event.target.value }
                      setScheduleForm({ ...scheduleForm, checklist: next })
                    }}
                    className="flex-1 border-0 bg-transparent text-[11px] text-navy-700 outline-none"
                  />
                  <Select
                    value={row.answer}
                    onChange={(event) => {
                      const next = [...scheduleForm.checklist]
                      next[index] = { ...next[index], answer: event.target.value }
                      setScheduleForm({ ...scheduleForm, checklist: next })
                    }}
                    className="w-24 !py-1 text-[10px]"
                  >
                    <option value="na">{t('insp.na')}</option>
                    <option value="pass">{t('insp.pass')}</option>
                    <option value="fail">{t('insp.fail')}</option>
                  </Select>
                </div>
              ))}
            </div>
          </div>
          <Field label={t('insp.findings')}>
            <Textarea
              rows={2}
              value={scheduleForm.findings}
              onChange={(event) => setScheduleForm({ ...scheduleForm, findings: event.target.value })}
              placeholder={t('insp.findingsPlaceholder')}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(completeModal)}
        onClose={() => !busy && setCompleteModal(null)}
        title={t('insp.completeTitle')}
        subtitle={completeModal ? `${completeModal.location_name || '—'} · ${formatDateTime(completeModal.scheduled_for, language)}` : ''}
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setCompleteModal(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="complete-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('insp.complete')}
            </button>
          </>
        }
      >
        <form id="complete-form" onSubmit={submitComplete} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <div className="space-y-2">
            {checklist.map((row, index) => (
              <div key={index} className="rounded-xl border border-navy-100 p-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[11px] font-medium leading-relaxed text-navy-800">
                    {index + 1}. {row.question}
                  </p>
                  <div className="flex shrink-0 gap-1">
                    {['pass', 'fail', 'na'].map((answer) => (
                      <button
                        key={answer}
                        type="button"
                        onClick={() => {
                          const next = [...checklist]
                          next[index] = { ...next[index], answer }
                          setChecklist(next)
                        }}
                        className={cn(
                          'rounded-md px-2 py-1 text-[10px] font-semibold transition',
                          row.answer === answer
                            ? answer === 'pass'
                              ? 'bg-emerald-600 text-white'
                              : answer === 'fail'
                                ? 'bg-red-600 text-white'
                                : 'bg-navy-600 text-white'
                            : 'bg-navy-50 text-navy-500 hover:bg-navy-100',
                        )}
                      >
                        {t(`insp.${answer}`)}
                      </button>
                    ))}
                  </div>
                </div>
                {row.answer === 'fail' && (
                  <input
                    value={row.note || ''}
                    onChange={(event) => {
                      const next = [...checklist]
                      next[index] = { ...next[index], note: event.target.value }
                      setChecklist(next)
                    }}
                    placeholder={t('insp.notes')}
                    className="input mt-2 !py-1.5 text-[11px]"
                  />
                )}
              </div>
            ))}
          </div>
          <Field label={t('insp.findings')}>
            <Textarea
              rows={3}
              value={completeInfo.findings}
              onChange={(event) => setCompleteInfo({ ...completeInfo, findings: event.target.value })}
              placeholder={t('insp.findingsPlaceholder')}
            />
          </Field>
          <Field label={t('insp.recommendations')}>
            <Textarea
              rows={2}
              value={completeInfo.recommendations}
              onChange={(event) => setCompleteInfo({ ...completeInfo, recommendations: event.target.value })}
              placeholder={t('insp.recommendationsPlaceholder')}
            />
          </Field>
          <p className="text-[10px] leading-relaxed text-navy-400">{t('insp.autoAction')}</p>
        </form>
      </Modal>

      <Modal
        open={Boolean(detailsModal)}
        onClose={() => setDetailsModal(null)}
        title={t('insp.details')}
        subtitle={detailsModal ? `${detailsModal.location_name || '—'} · ${formatDate(detailsModal.scheduled_for, language)}` : ''}
        size="lg"
        footer={
          <button type="button" onClick={() => setDetailsModal(null)} className="btn-secondary">
            {t('common.close')}
          </button>
        }
      >
        {detailsModal && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-navy-50 p-3">
                <p className="text-[10px] uppercase tracking-wide text-navy-400">{t('common.status')}</p>
                <p className="mt-0.5 text-xs font-semibold text-navy-900">{titleCase(detailsModal.status)}</p>
              </div>
              <div className="rounded-xl bg-navy-50 p-3">
                <p className="text-[10px] uppercase tracking-wide text-navy-400">{t('insp.score')}</p>
                <p className="mt-0.5 text-xs font-semibold text-navy-900">
                  {detailsModal.score !== null ? `${detailsModal.score}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-navy-50 p-3">
                <p className="text-[10px] uppercase tracking-wide text-navy-400">{t('insp.inspector')}</p>
                <p className="mt-0.5 truncate text-xs font-semibold text-navy-900">{detailsModal.inspector_name || '—'}</p>
              </div>
              <div className="rounded-xl bg-navy-50 p-3">
                <p className="text-[10px] uppercase tracking-wide text-navy-400">{t('insp.date')}</p>
                <p className="mt-0.5 text-xs font-semibold text-navy-900">{formatDate(detailsModal.scheduled_for, language)}</p>
              </div>
            </div>

            <div>
              <p className="label">{t('insp.checklist')}</p>
              {!(detailsModal.checklist || []).length ? (
                <p className="text-xs text-navy-400">{t('insp.noChecklist')}</p>
              ) : (
                <div className="space-y-1.5">
                  {detailsModal.checklist.map((row, index) => (
                    <div key={index} className="flex items-start justify-between gap-3 rounded-lg border border-navy-100 px-3 py-2">
                      <div>
                        <p className="text-[11px] text-navy-800">{row.question}</p>
                        {row.note && <p className="mt-0.5 text-[10px] text-navy-400">{row.note}</p>}
                      </div>
                      <Badge status={row.answer}>{t(`insp.${row.answer || 'na'}`)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detailsModal.findings && (
              <div>
                <p className="label">{t('insp.findings')}</p>
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                  {detailsModal.findings}
                </p>
              </div>
            )}
            {detailsModal.recommendations && (
              <div>
                <p className="label">{t('insp.recommendations')}</p>
                <p className="rounded-lg bg-mint-50 px-3 py-2 text-[11px] leading-relaxed text-mint-800">
                  {detailsModal.recommendations}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
