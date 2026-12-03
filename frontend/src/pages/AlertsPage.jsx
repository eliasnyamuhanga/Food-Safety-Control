import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Filter,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wrench,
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
import { cn, formatDate, relativeTime, titleCase } from '../lib/utils'

const TABS = ['alerts.alertsTab', 'alerts.actionsTab']
const ALERT_STATUSES = ['open', 'acknowledged', 'resolved']
const SEVERITIES = ['critical', 'warning', 'info']
const ACTION_STATUSES = ['open', 'in_progress', 'completed', 'verified']
const PRIORITIES = ['critical', 'high', 'medium', 'low']

function AlertStatusBadge({ status }) {
  const map = { open: 'open', acknowledged: 'acknowledged', resolved: 'resolved' }
  return <Badge status={map[status] || 'info'}>{titleCase(status)}</Badge>
}

export default function AlertsPage() {
  const { user } = useAuth()
  const { t, language } = useI18n()
  const { addToast } = useToast()
  const [tab, setTab] = useState(0)

  const alerts = useApi('/api/alerts?limit=200', { deps: [] })
  const actions = useApi('/api/corrective-actions', { deps: [] })
  const stats = useApi('/api/alerts/stats', { deps: [] })
  const people = useApi('/api/users', {
    enabled: ['super_admin', 'business_owner'].includes(user?.role?.slug),
  })

  const [severity, setSeverity] = useState('')
  const [alertStatus, setAlertStatus] = useState('')
  const [actionStatus, setActionStatus] = useState('')
  const [ackAlert, setAckAlert] = useState(null)
  const [ackNote, setAckNote] = useState('')
  const [resolveAlert, setResolveAlert] = useState(null)
  const [resolution, setResolution] = useState('')
  const [actionModal, setActionModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const actionForm = actionModal?.action || null
  const setActionForm = (value) => setActionModal((current) => ({ ...current, action: value }))

  const filteredAlerts = useMemo(() => {
    return (alerts.data || []).filter(
      (row) => (!severity || row.severity === severity) && (!alertStatus || row.status === alertStatus),
    )
  }, [alerts.data, severity, alertStatus])

  const filteredActions = useMemo(() => {
    return (actions.data || []).filter((row) => !actionStatus || row.status === actionStatus)
  }, [actions.data, actionStatus])

  const refreshAll = () => {
    alerts.reload()
    actions.reload()
    stats.reload()
  }

  const submitAck = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post(`/api/alerts/${ackAlert.id}/acknowledge`, { note: ackNote.trim() || null })
      addToast(t('alerts.acknowledgedToast'))
      setAckAlert(null)
      setAckNote('')
      refreshAll()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const submitResolve = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post(`/api/alerts/${resolveAlert.id}/resolve`, { resolution_notes: resolution.trim() })
      addToast(t('alerts.resolvedToast'))
      setResolveAlert(null)
      setResolution('')
      refreshAll()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const openNewAction = (alert = null) => {
    setError('')
    setActionModal({
      mode: 'create',
      alert,
      action: {
        title: alert ? `Corrective action: ${alert.title}` : '',
        description: '',
        priority: alert?.severity === 'critical' ? 'critical' : alert?.severity === 'warning' ? 'high' : 'medium',
        assigned_to: '',
        due_at: '',
        status: 'open',
        alert_id: alert?.id ?? '',
        verification_notes: '',
      },
    })
  }

  const openEditAction = (action) => {
    setError('')
    setActionModal({
      mode: 'edit',
      action: {
        ...action,
        assigned_to: action.assigned_to ?? '',
        due_at: action.due_at ? action.due_at.slice(0, 16) : '',
        verification_notes: action.verification_notes || '',
      },
    })
  }

  const saveAction = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (actionModal.mode === 'create') {
        await api.post('/api/corrective-actions', {
          title: actionForm.title.trim(),
          description: actionForm.description.trim(),
          priority: actionForm.priority,
          alert_id: actionForm.alert_id ? Number(actionForm.alert_id) : null,
          assigned_to: actionForm.assigned_to ? Number(actionForm.assigned_to) : null,
          due_at: actionForm.due_at ? new Date(actionForm.due_at).toISOString() : null,
        })
        addToast(t('alerts.actionCreated'))
      } else {
        await api.patch(`/api/corrective-actions/${actionForm.id}`, {
          title: actionForm.title.trim(),
          description: actionForm.description.trim(),
          priority: actionForm.priority,
          assigned_to: actionForm.assigned_to ? Number(actionForm.assigned_to) : null,
          due_at: actionForm.due_at ? new Date(actionForm.due_at).toISOString() : null,
          status: actionForm.status,
          verification_notes: actionForm.verification_notes.trim() || null,
        })
        addToast(t('alerts.actionUpdated'))
      }
      setActionModal(null)
      refreshAll()
    } catch (err) {
      setError(err.message || t('toast.error'))
    } finally {
      setBusy(false)
    }
  }

  const canVerify = ['super_admin', 'business_owner', 'food_safety_inspector'].includes(user?.role?.slug)

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.operations')}
        title={t('alerts.title')}
        subtitle={t('alerts.subtitle')}
        actions={
          <>
            <button type="button" onClick={refreshAll} className="btn-secondary">
              <RefreshCw className="h-4 w-4" />
              {t('common.refresh')}
            </button>
            <button type="button" onClick={() => openNewAction()} className="btn-primary">
              <Plus className="h-4 w-4" />
              {t('alerts.actionTitle')}
            </button>
          </>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: t('alerts.open'), value: stats.data?.by_status?.open ?? 0, icon: BellRing, tone: 'bg-red-50 text-red-600' },
          { label: t('alerts.acknowledged'), value: stats.data?.by_status?.acknowledged ?? 0, icon: AlertTriangle, tone: 'bg-amber-50 text-amber-600' },
          { label: t('alerts.resolved'), value: stats.data?.by_status?.resolved ?? 0, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-600' },
          { label: t('alerts.actionsTab'), value: stats.data?.open_corrective_actions ?? 0, icon: Wrench, tone: 'bg-sky-50 text-sky-600' },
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

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-navy-100 bg-white p-1">
          {TABS.map((key, index) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(index)}
              className={cn(
                'rounded-lg px-4 py-2 text-xs font-semibold transition',
                tab === index ? 'bg-navy-950 text-white' : 'text-navy-500 hover:text-navy-900',
              )}
            >
              {t(key)}
            </button>
          ))}
        </div>

        {tab === 0 ? (
          <div className="flex flex-wrap gap-2">
            <Select value={severity} onChange={(event) => setSeverity(event.target.value)} className="w-auto text-xs">
              <option value="">{t('alerts.severity')}: {t('alerts.all')}</option>
              {SEVERITIES.map((value) => (
                <option key={value} value={value}>{t(`alerts.${value}`)}</option>
              ))}
            </Select>
            <Select value={alertStatus} onChange={(event) => setAlertStatus(event.target.value)} className="w-auto text-xs">
              <option value="">{t('common.status')}: {t('alerts.all')}</option>
              {ALERT_STATUSES.map((value) => (
                <option key={value} value={value}>{titleCase(value)}</option>
              ))}
            </Select>
          </div>
        ) : (
          <Select value={actionStatus} onChange={(event) => setActionStatus(event.target.value)} className="w-auto text-xs">
            <option value="">{t('common.status')}: {t('alerts.all')}</option>
            {ACTION_STATUSES.map((value) => (
              <option key={value} value={value}>{titleCase(value)}</option>
            ))}
          </Select>
        )}
      </div>

      {tab === 0 && (
        <>
          {alerts.loading && !alerts.data ? (
            <PageLoader />
          ) : !filteredAlerts.length ? (
            <div className="card">
              <EmptyState icon={ShieldCheck} title={t('alerts.noAlerts')} body={t('alerts.noAlertsBody')} />
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAlerts.map((alert) => (
                <article key={alert.id} className="card p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 gap-3">
                      <span
                        className={cn(
                          'mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                          alert.severity === 'critical'
                            ? 'bg-red-50 text-red-600'
                            : alert.severity === 'warning'
                              ? 'bg-amber-50 text-amber-600'
                              : 'bg-sky-50 text-sky-600',
                        )}
                      >
                        <AlertTriangle className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-sm font-semibold text-navy-950">{alert.title}</h2>
                          <Badge status={alert.severity}>{t(`alerts.${alert.severity}`)}</Badge>
                          <AlertStatusBadge status={alert.status} />
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-navy-500">{alert.message}</p>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-navy-400">
                          <span>{alert.device_name || alert.device_code || '—'}</span>
                          <span>·</span>
                          <span>{relativeTime(alert.created_at, t)}</span>
                          {alert.corrective_action_count > 0 && (
                            <>
                              <span>·</span>
                              <span>{alert.corrective_action_count} {t('alerts.correctiveCount')}</span>
                            </>
                          )}
                        </p>
                        {alert.resolution_notes && (
                          <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
                            {alert.resolution_notes}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                      {alert.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAckAlert(alert)
                            setAckNote('')
                            setError('')
                          }}
                          className="btn-secondary btn-sm"
                        >
                          {t('alerts.acknowledge')}
                        </button>
                      )}
                      {alert.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => {
                            setResolveAlert(alert)
                            setResolution('')
                            setError('')
                          }}
                          className="btn-primary btn-sm"
                        >
                          {t('alerts.resolve')}
                        </button>
                      )}
                      <button type="button" onClick={() => openNewAction(alert)} className="btn-ghost btn-sm">
                        <Plus className="h-3.5 w-3.5" />
                        {t('alerts.actionTitle')}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 1 && (
        <>
          {actions.loading && !actions.data ? (
            <PageLoader />
          ) : !filteredActions.length ? (
            <div className="card">
              <EmptyState icon={ClipboardList} title={t('alerts.noActions')} body={t('alerts.noActionsBody')} />
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredActions.map((action) => {
                const overdue =
                  action.due_at && new Date(action.due_at) < new Date() && !['completed', 'verified'].includes(action.status)
                return (
                  <article key={action.id} className="card flex flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-sm font-semibold text-navy-950">{action.title}</h2>
                          <Badge status={action.priority}>{titleCase(action.priority)}</Badge>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-navy-500">{action.description}</p>
                      </div>
                      <Badge status={action.status}>{titleCase(action.status)}</Badge>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] text-navy-500">
                      <p>
                        <span className="text-navy-400">{t('alerts.assignee')}: </span>
                        {action.assignee_name || t('alerts.unassigned')}
                      </p>
                      <p className={overdue ? 'font-semibold text-red-600' : ''}>
                        <span className="text-navy-400">{t('alerts.due')}: </span>
                        {action.due_at ? formatDate(action.due_at, language) : '—'}
                        {overdue ? ` · ${t('alerts.overdue')}` : ''}
                      </p>
                    </div>
                    {action.verification_notes && (
                      <p className="mt-2 rounded-lg bg-navy-50 px-3 py-2 text-[11px] text-navy-600">
                        {action.verification_notes}
                      </p>
                    )}
                    <div className="mt-auto flex flex-wrap gap-2 border-t border-navy-50 pt-3">
                      <button type="button" onClick={() => openEditAction(action)} className="btn-secondary btn-sm">
                        {t('alerts.updateStatus')}
                      </button>
                      {['open', 'in_progress'].includes(action.status) && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.patch(`/api/corrective-actions/${action.id}`, { status: 'completed' })
                              addToast(t('alerts.actionUpdated'))
                              refreshAll()
                            } catch (err) {
                              addToast(err.message || t('toast.error'), 'error')
                            }
                          }}
                          className="btn-ghost btn-sm"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t('alerts.completed')}
                        </button>
                      )}
                      {canVerify && action.status === 'completed' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.patch(`/api/corrective-actions/${action.id}`, { status: 'verified' })
                              addToast(t('alerts.actionUpdated'))
                              refreshAll()
                            } catch (err) {
                              addToast(err.message || t('toast.error'), 'error')
                            }
                          }}
                          className="btn-ghost btn-sm"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {t('alerts.verified')}
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(ackAlert)}
        onClose={() => !busy && setAckAlert(null)}
        title={t('alerts.ackTitle')}
        subtitle={t('alerts.ackBody')}
        footer={
          <>
            <button type="button" onClick={() => setAckAlert(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="ack-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('alerts.acknowledge')}
            </button>
          </>
        }
      >
        <form id="ack-form" onSubmit={submitAck} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {ackAlert && (
            <div className="rounded-xl border border-navy-100 bg-navy-50/60 px-4 py-3">
              <p className="text-xs font-semibold text-navy-900">{ackAlert.title}</p>
              <p className="mt-0.5 text-[11px] text-navy-500">{ackAlert.message}</p>
            </div>
          )}
          <Field label={t('alerts.ackNote')}>
            <Textarea
              rows={3}
              value={ackNote}
              onChange={(event) => setAckNote(event.target.value)}
              placeholder={t('alerts.ackNotePlaceholder')}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(resolveAlert)}
        onClose={() => !busy && setResolveAlert(null)}
        title={t('alerts.resolveTitle')}
        subtitle={t('alerts.resolveBody')}
        footer={
          <>
            <button type="button" onClick={() => setResolveAlert(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="resolve-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('alerts.resolve')}
            </button>
          </>
        }
      >
        <form id="resolve-form" onSubmit={submitResolve} className="space-y-4">
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          {resolveAlert && (
            <div className="rounded-xl border border-navy-100 bg-navy-50/60 px-4 py-3">
              <p className="text-xs font-semibold text-navy-900">{resolveAlert.title}</p>
              <p className="mt-0.5 text-[11px] text-navy-500">{resolveAlert.message}</p>
            </div>
          )}
          <Field label={t('alerts.resolutionNotes')} required>
            <Textarea
              rows={4}
              required
              minLength={2}
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
              placeholder={t('alerts.resolutionPlaceholder')}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(actionModal)}
        onClose={() => !busy && setActionModal(null)}
        title={actionModal?.mode === 'edit' ? t('alerts.updateStatus') : t('alerts.actionTitle')}
        subtitle={t('alerts.actionSubtitle')}
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setActionModal(null)} className="btn-secondary" disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" form="action-form" className="btn-primary" disabled={busy}>
              {busy && <Spinner className="h-4 w-4" />}
              {t('common.save')}
            </button>
          </>
        }
      >
        {actionForm && (
          <form id="action-form" onSubmit={saveAction} className="space-y-4">
            {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
            <Field label={t('alerts.actionName')} required>
              <input
                required
                minLength={2}
                value={actionForm.title}
                onChange={(event) => setActionForm({ ...actionForm, title: event.target.value })}
                className="input"
              />
            </Field>
            <Field label={t('alerts.actionDescription')} required>
              <Textarea
                rows={4}
                required
                minLength={2}
                value={actionForm.description}
                onChange={(event) => setActionForm({ ...actionForm, description: event.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('alerts.priority')}>
                <Select
                  value={actionForm.priority}
                  onChange={(event) => setActionForm({ ...actionForm, priority: event.target.value })}
                >
                  {PRIORITIES.map((value) => (
                    <option key={value} value={value}>{titleCase(value)}</option>
                  ))}
                </Select>
              </Field>
              <Field label={t('alerts.dueDate')}>
                <input
                  type="datetime-local"
                  value={actionForm.due_at}
                  onChange={(event) => setActionForm({ ...actionForm, due_at: event.target.value })}
                  className="input"
                />
              </Field>
              <Field label={t('alerts.assignee')}>
                <Select
                  value={actionForm.assigned_to}
                  onChange={(event) => setActionForm({ ...actionForm, assigned_to: event.target.value })}
                >
                  <option value="">{t('alerts.unassigned')}</option>
                  {(people.data || []).map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.full_name} · {person.role.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {actionModal.mode === 'edit' && (
                <Field label={t('common.status')}>
                  <Select
                    value={actionForm.status}
                    onChange={(event) => setActionForm({ ...actionForm, status: event.target.value })}
                  >
                    {ACTION_STATUSES.map((value) => (
                      <option key={value} value={value}>{titleCase(value)}</option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
            {actionModal.mode === 'edit' && (
              <Field label={t('alerts.verificationNotes')}>
                <Textarea
                  rows={2}
                  value={actionForm.verification_notes}
                  onChange={(event) => setActionForm({ ...actionForm, verification_notes: event.target.value })}
                />
              </Field>
            )}
          </form>
        )}
      </Modal>
    </div>
  )
}
