from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from app.constants import OPERATIONAL_ROLES
from app.deps import CurrentUser, DbSession, resolve_organization_id
from app.models import (
    Alert,
    AuditLog,
    CorrectiveAction,
    Device,
    FoodItem,
    Inspection,
    TemperatureReading,
)
from app.services.alerts import evaluate_all
from app.services.serializers import (
    alert_payload,
    audit_payload,
    device_payload,
    food_item_payload,
    iso,
    reading_payload,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _scoped(query, model, organization_id):
    if organization_id is not None:
        return query.where(model.organization_id == organization_id)
    return query


@router.get("/summary")
def dashboard_summary(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view the dashboard.")
    scope = resolve_organization_id(user, organization_id)
    evaluate_all(db, scope)
    now = datetime.now(timezone.utc)

    device_query = _scoped(select(Device), Device, scope).order_by(Device.name)
    devices = db.scalars(device_query).all()
    device_payloads = [device_payload(db, device) for device in devices]
    status_counts = {"online": 0, "offline": 0, "never_connected": 0, "inactive": 0}
    for device in device_payloads:
        status_counts[device["status"]] = status_counts.get(device["status"], 0) + 1

    alert_query = _scoped(select(Alert), Alert, scope).order_by(Alert.created_at.desc())
    active_alerts = db.scalars(
        alert_query.where(Alert.status.in_(["open", "acknowledged"])).limit(100)
    ).all()
    critical_active = sum(1 for alert in active_alerts if alert.severity == "critical")
    recent_alert_rows = db.scalars(
        _scoped(select(Alert), Alert, scope).order_by(Alert.created_at.desc()).limit(6)
    ).all()

    reading_count_query = _scoped(
        select(func.count(TemperatureReading.id)).where(
            TemperatureReading.recorded_at >= now - timedelta(hours=24)
        ),
        TemperatureReading,
        scope,
    )
    reading_count_24h = int(db.scalar(reading_count_query) or 0)
    avg_temp_query = _scoped(
        select(func.avg(TemperatureReading.temperature_c)).where(
            TemperatureReading.recorded_at >= now - timedelta(hours=24)
        ),
        TemperatureReading,
        scope,
    )
    average_temperature = db.scalar(avg_temp_query)

    trend_start = (now - timedelta(hours=23)).replace(minute=0, second=0, microsecond=0)
    trend_query = (
        select(TemperatureReading)
        .where(TemperatureReading.recorded_at >= trend_start)
        .order_by(TemperatureReading.recorded_at.asc())
    )
    if scope is not None:
        trend_query = trend_query.where(TemperatureReading.organization_id == scope)
    trend_rows = db.scalars(trend_query).all()
    buckets: dict[str, list[float]] = defaultdict(list)
    for row in trend_rows:
        recorded = row.recorded_at
        if recorded.tzinfo is None:
            recorded = recorded.replace(tzinfo=timezone.utc)
        key = recorded.replace(minute=0, second=0, microsecond=0).isoformat()
        buckets[key].append(row.temperature_c)
    trend = []
    for offset in range(24):
        point = trend_start + timedelta(hours=offset)
        key = point.isoformat()
        values = buckets.get(key, [])
        trend.append(
            {
                "hour": key,
                "label": point.strftime("%H:%M"),
                "average_c": round(sum(values) / len(values), 2) if values else None,
                "min_c": round(min(values), 2) if values else None,
                "max_c": round(max(values), 2) if values else None,
                "reading_count": len(values),
            }
        )

    food_query = _scoped(
        select(FoodItem).where(FoodItem.status == "stored"),
        FoodItem,
        scope,
    )
    food_items = db.scalars(food_query).all()
    expiring = []
    for item in food_items:
        expiry = item.expires_at
        if expiry.tzinfo is None:
            expiry = expiry.replace(tzinfo=timezone.utc)
        if (expiry - now).days <= 3:
            expiring.append(item)
    expiring.sort(key=lambda item: item.expires_at)
    expiring_count = len(expiring)

    inspection_query = _scoped(
        select(Inspection).where(Inspection.status.in_(["scheduled", "in_progress"])),
        Inspection,
        scope,
    ).order_by(Inspection.scheduled_for.asc())
    pending_inspections = db.scalars(inspection_query).all()

    actions_query = _scoped(
        select(func.count(CorrectiveAction.id)).where(
            CorrectiveAction.status.in_(["open", "in_progress"])
        ),
        CorrectiveAction,
        scope,
    )

    audit_query = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(8)
    if scope is not None:
        audit_query = audit_query.where(AuditLog.organization_id == scope)
    audit_rows = db.scalars(audit_query).all()

    recent_reading_rows = db.scalars(
        _scoped(select(TemperatureReading), TemperatureReading, scope)
        .order_by(TemperatureReading.recorded_at.desc())
        .limit(8)
    ).all()

    out_of_range = sum(1 for device in device_payloads if device["out_of_range"])
    compliance_base = len(pending_inspections) + int(
        db.scalar(
            _scoped(
                select(func.count(Inspection.id)).where(
                    Inspection.status == "completed",
                    Inspection.completed_at >= now - timedelta(days=30),
                ),
                Inspection,
                scope,
            )
        )
        or 0
    )
    completed_recent = int(
        db.scalar(
            _scoped(
                select(func.count(Inspection.id)).where(
                    Inspection.status == "completed",
                    Inspection.completed_at >= now - timedelta(days=30),
                ),
                Inspection,
                scope,
            )
        )
        or 0
    )
    inspection_completion = (
        round(completed_recent / compliance_base * 100, 1) if compliance_base else None
    )

    return {
        "generated_at": now.isoformat(),
        "organization_id": scope,
        "kpis": {
            "total_devices": len(devices),
            "online_devices": status_counts["online"],
            "offline_devices": status_counts["offline"]
            + status_counts["never_connected"],
            "active_alerts": len(active_alerts),
            "critical_alerts": critical_active,
            "readings_24h": reading_count_24h,
            "average_temperature_c": round(float(average_temperature), 2)
            if average_temperature is not None
            else None,
            "tracked_food_items": len(food_items),
            "expiring_soon": expiring_count,
            "scheduled_inspections": len(pending_inspections),
            "open_corrective_actions": int(db.scalar(actions_query) or 0),
            "devices_out_of_range": out_of_range,
            "inspection_completion_percent": inspection_completion,
        },
        "device_status": status_counts,
        "devices": device_payloads[:8],
        "recent_alerts": [alert_payload(db, alert) for alert in recent_alert_rows],
        "active_alert_count": len(active_alerts),
        "recent_readings": [reading_payload(row) for row in recent_reading_rows],
        "temperature_trend": trend,
        "expiring_food": [food_item_payload(item) for item in expiring[:5]],
        "upcoming_inspections": [
            {
                "id": inspection.id,
                "scheduled_for": iso(inspection.scheduled_for),
                "status": inspection.status,
                "location_id": inspection.location_id,
            }
            for inspection in pending_inspections[:5]
        ],
        "recent_activity": [audit_payload(log) for log in audit_rows],
    }
