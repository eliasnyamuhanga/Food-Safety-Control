import csv
import io

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app.constants import OPERATIONAL_ROLES
from app.deps import CurrentUser, DbSession, resolve_organization_id
from app.models import Alert, Device
from app.services.ai import MODEL_INFO, DISCLAIMER, analyze_device_risk, build_overview

router = APIRouter(prefix="/analytics", tags=["AI analytics"])


def _ensure_access(user):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view analytics.")


@router.get("/overview")
def analytics_overview(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    days: int = 7,
):
    _ensure_access(user)
    scope = resolve_organization_id(user, organization_id)
    days = max(1, min(days, 30))
    return build_overview(db, scope, days=days)


@router.get("/device-risk")
def device_risk_list(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    hours: int = 168,
):
    _ensure_access(user)
    scope = resolve_organization_id(user, organization_id)
    hours = max(1, min(hours, 24 * 30))
    query = select(Device).where(Device.is_active.is_(True)).order_by(Device.name)
    if scope is not None:
        query = query.where(Device.organization_id == scope)
    devices = db.scalars(query).all()
    results = [analyze_device_risk(db, device, hours=hours) for device in devices]
    return sorted(results, key=lambda item: item["risk_score"], reverse=True)


@router.get("/failure-patterns")
def failure_patterns(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    days: int = 30,
):
    _ensure_access(user)
    scope = resolve_organization_id(user, organization_id)
    days = max(1, min(days, 365))
    return build_overview(db, scope, days=min(days, 30))["failure_patterns"]


@router.get("/model-info")
def model_info(user: CurrentUser):
    _ensure_access(user)
    return MODEL_INFO


@router.get("/export/risk.csv")
def export_risk_report(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    hours: int = 168,
):
    _ensure_access(user)
    scope = resolve_organization_id(user, organization_id)
    query = select(Device).where(Device.is_active.is_(True)).order_by(Device.name)
    if scope is not None:
        query = query.where(Device.organization_id == scope)
    devices = db.scalars(query).all()
    risks = [analyze_device_risk(db, device, hours=hours) for device in devices]
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "device_code",
            "device_name",
            "location",
            "risk_score",
            "risk_level",
            "latest_temperature_c",
            "latest_recorded_at",
            "readings",
            "exceedance_percent",
            "high_degree_hours",
            "low_degree_hours",
            "anomaly_count",
            "trend_c_per_hour",
            "stale_minutes",
            "top_factor",
            "recommended_action",
            "disclaimer",
        ]
    )
    for risk in risks:
        metrics = risk["metrics"]
        writer.writerow(
            [
                risk["device_code"],
                risk["device_name"],
                risk["location_name"] or "",
                risk["risk_score"],
                risk["risk_level"],
                risk["latest_temperature_c"],
                risk["latest_recorded_at"],
                metrics["reading_count"],
                metrics["exceedance_percent"],
                metrics["high_degree_hours"],
                metrics["low_degree_hours"],
                metrics["anomaly_count"],
                metrics["trend_c_per_hour"],
                metrics["stale_minutes"],
                risk["factors"][0]["label"] if risk["factors"] else "",
                risk["recommendations"][0] if risk["recommendations"] else "",
                DISCLAIMER,
            ]
        )
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=food-safety-risk-indicators.csv"
        },
    )


@router.get("/export/alerts.csv")
def export_alerts(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
):
    _ensure_access(user)
    scope = resolve_organization_id(user, organization_id)
    query = select(Alert).order_by(Alert.created_at.desc()).limit(20_000)
    if scope is not None:
        query = query.where(Alert.organization_id == scope)
    alerts = db.scalars(query).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "id",
            "alert_type",
            "severity",
            "status",
            "title",
            "message",
            "device_id",
            "created_at",
            "acknowledged_at",
            "resolved_at",
            "resolution_notes",
        ]
    )
    for alert in alerts:
        writer.writerow(
            [
                alert.id,
                alert.alert_type,
                alert.severity,
                alert.status,
                alert.title,
                alert.message,
                alert.device_id,
                alert.created_at.isoformat(),
                alert.acknowledged_at.isoformat() if alert.acknowledged_at else "",
                alert.resolved_at.isoformat() if alert.resolved_at else "",
                alert.resolution_notes or "",
            ]
        )
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=food-safety-alerts.csv"},
    )
