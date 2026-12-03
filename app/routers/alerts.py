from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import func, select

from app.constants import OPERATIONAL_ROLES
from app.deps import CurrentUser, DbSession, resolve_organization_id
from app.models import Alert, CorrectiveAction
from app.schemas import AlertAcknowledge, AlertOut, AlertResolve
from app.services.alerts import evaluate_all
from app.services.audit import record_audit
from app.services.serializers import alert_payload

router = APIRouter(prefix="/alerts", tags=["Alerts"])


def _get_alert(db, user, alert_id: int) -> Alert:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status_code=404, detail="Alert not found.")
    if (
        user.role.slug != "super_admin"
        and alert.organization_id != user.organization_id
    ):
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    return alert


@router.get("", response_model=list[AlertOut])
def list_alerts(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    status: str | None = None,
    severity: str | None = None,
    alert_type: str | None = None,
    device_id: int | None = None,
    limit: int = 100,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view alerts.")
    scope = resolve_organization_id(user, organization_id)
    evaluate_all(db, scope)
    limit = max(1, min(limit, 500))
    query = select(Alert).order_by(Alert.created_at.desc()).limit(limit)
    if scope is not None:
        query = query.where(Alert.organization_id == scope)
    if status:
        query = query.where(Alert.status == status)
    if severity:
        query = query.where(Alert.severity == severity)
    if alert_type:
        query = query.where(Alert.alert_type == alert_type)
    if device_id:
        query = query.where(Alert.device_id == device_id)
    rows = db.scalars(query).all()
    return [alert_payload(db, alert) for alert in rows]


@router.get("/stats")
def alert_stats(user: CurrentUser, db: DbSession, organization_id: int | None = None):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view alerts.")
    scope = resolve_organization_id(user, organization_id)
    evaluate_all(db, scope)
    status_query = select(Alert.status, func.count(Alert.id)).group_by(Alert.status)
    severity_query = select(Alert.severity, func.count(Alert.id)).group_by(
        Alert.severity
    )
    if scope is not None:
        status_query = status_query.where(Alert.organization_id == scope)
        severity_query = severity_query.where(Alert.organization_id == scope)
    statuses = {status: count for status, count in db.execute(status_query).all()}
    severities = {
        severity: count for severity, count in db.execute(severity_query).all()
    }
    open_query = select(func.count(Alert.id)).where(
        Alert.status.in_(["open", "acknowledged"])
    )
    if scope is not None:
        open_query = open_query.where(Alert.organization_id == scope)
    actions_query = select(func.count(CorrectiveAction.id)).where(
        CorrectiveAction.status.in_(["open", "in_progress"])
    )
    if scope is not None:
        actions_query = actions_query.where(CorrectiveAction.organization_id == scope)
    return {
        "by_status": {
            "open": statuses.get("open", 0),
            "acknowledged": statuses.get("acknowledged", 0),
            "resolved": statuses.get("resolved", 0),
        },
        "by_severity": {
            "info": severities.get("info", 0),
            "warning": severities.get("warning", 0),
            "critical": severities.get("critical", 0),
        },
        "active": int(db.scalar(open_query) or 0),
        "open_corrective_actions": int(db.scalar(actions_query) or 0),
    }


@router.get("/{alert_id}", response_model=AlertOut)
def get_alert(alert_id: int, user: CurrentUser, db: DbSession):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view alerts.")
    return alert_payload(db, _get_alert(db, user, alert_id))


@router.post("/{alert_id}/acknowledge", response_model=AlertOut)
def acknowledge_alert(
    alert_id: int,
    payload: AlertAcknowledge,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot acknowledge alerts.")
    alert = _get_alert(db, user, alert_id)
    if alert.status == "resolved":
        raise HTTPException(status_code=409, detail="This alert is already resolved.")
    alert.status = "acknowledged"
    alert.acknowledged_by = user.id
    alert.acknowledged_at = datetime.now(timezone.utc)
    if payload.note:
        extras = dict(alert.extra_data or {})
        extras["acknowledgement_note"] = payload.note
        alert.extra_data = extras
    record_audit(
        db,
        user=user,
        action="alert.acknowledged",
        entity_type="alert",
        entity_id=alert.id,
        details={"note": payload.note},
        organization_id=alert.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(alert)
    return alert_payload(db, alert)


@router.post("/{alert_id}/resolve", response_model=AlertOut)
def resolve_alert(
    alert_id: int,
    payload: AlertResolve,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot resolve alerts.")
    alert = _get_alert(db, user, alert_id)
    if alert.status == "resolved":
        raise HTTPException(status_code=409, detail="This alert is already resolved.")
    now = datetime.now(timezone.utc)
    if alert.acknowledged_at is None:
        alert.acknowledged_by = user.id
        alert.acknowledged_at = now
    alert.status = "resolved"
    alert.resolved_by = user.id
    alert.resolved_at = now
    alert.resolution_notes = payload.resolution_notes
    record_audit(
        db,
        user=user,
        action="alert.resolved",
        entity_type="alert",
        entity_id=alert.id,
        details={"resolution_notes": payload.resolution_notes},
        organization_id=alert.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(alert)
    return alert_payload(db, alert)
