from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Alert,
    AuditLog,
    CorrectiveAction,
    Device,
    FoodItem,
    Inspection,
    StorageLocation,
    TemperatureReading,
    User,
)


def iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "phone": user.phone,
        "is_active": user.is_active,
        "organization_id": user.organization_id,
        "organization": (
            {
                "id": user.organization.id,
                "name": user.organization.name,
                "organization_type": user.organization.organization_type,
            }
            if user.organization
            else None
        ),
        "role": {"id": user.role.id, "slug": user.role.slug, "name": user.role.name},
        "last_login_at": iso(user.last_login_at),
        "created_at": iso(user.created_at),
    }


def organization_payload(db: Session, organization: Any) -> dict[str, Any]:
    user_count = int(
        db.scalar(
            select(func.count(User.id)).where(User.organization_id == organization.id)
        )
        or 0
    )
    device_count = int(
        db.scalar(
            select(func.count(Device.id)).where(
                Device.organization_id == organization.id
            )
        )
        or 0
    )
    return {
        "id": organization.id,
        "name": organization.name,
        "slug": organization.slug,
        "organization_type": organization.organization_type,
        "email": organization.email,
        "phone": organization.phone,
        "country": organization.country,
        "region": organization.region,
        "district": organization.district,
        "address": organization.address,
        "timezone": organization.timezone,
        "settings": organization.settings or {},
        "is_active": organization.is_active,
        "created_at": iso(organization.created_at),
        "user_count": user_count,
        "device_count": device_count,
    }


def location_payload(db: Session, location: StorageLocation) -> dict[str, Any]:
    device_count = int(
        db.scalar(
            select(func.count(Device.id)).where(Device.location_id == location.id)
        )
        or 0
    )
    food_count = int(
        db.scalar(
            select(func.count(FoodItem.id)).where(
                FoodItem.location_id == location.id, FoodItem.status == "stored"
            )
        )
        or 0
    )
    return {
        "id": location.id,
        "organization_id": location.organization_id,
        "name": location.name,
        "location_type": location.location_type,
        "address": location.address,
        "region": location.region,
        "description": location.description,
        "is_active": location.is_active,
        "device_count": device_count,
        "food_count": food_count,
        "created_at": iso(location.created_at),
    }


def device_payload(db: Session, device: Device) -> dict[str, Any]:
    latest = db.scalar(
        select(TemperatureReading)
        .where(TemperatureReading.device_id == device.id)
        .order_by(TemperatureReading.recorded_at.desc())
        .limit(1)
    )
    now = datetime.now(timezone.utc)
    last_seen = device.last_seen_at
    if last_seen is not None and last_seen.tzinfo is None:
        last_seen = last_seen.replace(tzinfo=timezone.utc)

    if not device.is_active:
        status = "inactive"
    elif last_seen is None:
        status = "never_connected"
    elif (now - last_seen).total_seconds() > device.offline_after_minutes * 60:
        status = "offline"
    else:
        status = "online"

    latest_temperature = latest.temperature_c if latest else None
    out_of_range = False
    if latest_temperature is not None:
        out_of_range = latest_temperature > device.alert_max_c or (
            device.alert_min_c is not None and latest_temperature < device.alert_min_c
        )

    return {
        "id": device.id,
        "organization_id": device.organization_id,
        "location_id": device.location_id,
        "location_name": device.location.name if device.location else None,
        "device_code": device.device_code,
        "name": device.name,
        "model": device.model,
        "firmware_version": device.firmware_version,
        "status": status,
        "is_active": device.is_active,
        "alert_min_c": device.alert_min_c,
        "alert_max_c": device.alert_max_c,
        "reading_interval_seconds": device.reading_interval_seconds,
        "offline_after_minutes": device.offline_after_minutes,
        "last_seen_at": iso(device.last_seen_at),
        "latest_temperature_c": latest_temperature,
        "latest_recorded_at": iso(latest.recorded_at) if latest else None,
        "out_of_range": out_of_range,
        "sensor_count": len(device.sensors),
        "sensors": [
            {
                "id": sensor.id,
                "sensor_code": sensor.sensor_code,
                "sensor_type": sensor.sensor_type,
                "label": sensor.label,
                "status": sensor.status,
                "last_value": sensor.last_value,
                "last_seen_at": iso(sensor.last_seen_at),
            }
            for sensor in device.sensors
        ],
        "created_at": iso(device.created_at),
    }


def reading_payload(
    reading: TemperatureReading, device: Device | None = None
) -> dict[str, Any]:
    return {
        "id": reading.id,
        "device_id": reading.device_id,
        "device_code": device.device_code
        if device
        else (reading.device.device_code if reading.device else None),
        "device_name": device.name
        if device
        else (reading.device.name if reading.device else None),
        "sensor_id": reading.sensor_id,
        "temperature_c": reading.temperature_c,
        "recorded_at": iso(reading.recorded_at),
        "received_at": iso(reading.received_at),
        "is_anomaly": reading.is_anomaly,
        "source": reading.source,
    }


def food_item_payload(item: FoodItem) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    expiry = item.expires_at
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=timezone.utc)
    days = (expiry - now).days
    return {
        "id": item.id,
        "organization_id": item.organization_id,
        "name": item.name,
        "category_id": item.category_id,
        "category_name": item.category.name if item.category else None,
        "category_name_sw": item.category.name_sw if item.category else None,
        "location_id": item.location_id,
        "location_name": item.location.name if item.location else None,
        "batch_code": item.batch_code,
        "quantity": item.quantity,
        "unit": item.unit,
        "stored_at": iso(item.stored_at),
        "expires_at": iso(item.expires_at),
        "supplier": item.supplier,
        "status": item.status,
        "notes": item.notes,
        "days_to_expiry": days,
        "created_at": iso(item.created_at),
    }


def inspection_payload(inspection: Inspection) -> dict[str, Any]:
    return {
        "id": inspection.id,
        "organization_id": inspection.organization_id,
        "location_id": inspection.location_id,
        "location_name": inspection.location.name if inspection.location else None,
        "inspector_id": inspection.inspector_id,
        "inspector_name": inspection.inspector.full_name
        if inspection.inspector
        else None,
        "scheduled_for": iso(inspection.scheduled_for),
        "completed_at": iso(inspection.completed_at),
        "status": inspection.status,
        "score": inspection.score,
        "checklist": inspection.checklist or [],
        "findings": inspection.findings,
        "recommendations": inspection.recommendations,
        "created_at": iso(inspection.created_at),
    }


def alert_payload(db: Session, alert: Alert) -> dict[str, Any]:
    action_count = int(
        db.scalar(
            select(func.count(CorrectiveAction.id)).where(
                CorrectiveAction.alert_id == alert.id
            )
        )
        or 0
    )
    return {
        "id": alert.id,
        "organization_id": alert.organization_id,
        "device_id": alert.device_id,
        "device_name": alert.device.name if alert.device else None,
        "device_code": alert.device.device_code if alert.device else None,
        "alert_type": alert.alert_type,
        "severity": alert.severity,
        "title": alert.title,
        "message": alert.message,
        "status": alert.status,
        "acknowledged_by": alert.acknowledged_by,
        "acknowledged_at": iso(alert.acknowledged_at),
        "resolved_by": alert.resolved_by,
        "resolved_at": iso(alert.resolved_at),
        "resolution_notes": alert.resolution_notes,
        "extra_data": alert.extra_data or {},
        "created_at": iso(alert.created_at),
        "corrective_action_count": action_count,
    }


def action_payload(action: CorrectiveAction) -> dict[str, Any]:
    return {
        "id": action.id,
        "organization_id": action.organization_id,
        "alert_id": action.alert_id,
        "inspection_id": action.inspection_id,
        "assigned_to": action.assigned_to,
        "assignee_name": action.assignee.full_name if action.assignee else None,
        "title": action.title,
        "description": action.description,
        "priority": action.priority,
        "status": action.status,
        "due_at": iso(action.due_at),
        "completed_at": iso(action.completed_at),
        "verification_notes": action.verification_notes,
        "created_at": iso(action.created_at),
        "updated_at": iso(action.updated_at),
    }


def audit_payload(log: AuditLog) -> dict[str, Any]:
    return {
        "id": log.id,
        "organization_id": log.organization_id,
        "user_id": log.user_id,
        "user_name": log.user.full_name if log.user else "System",
        "action": log.action,
        "entity_type": log.entity_type,
        "entity_id": log.entity_id,
        "details": log.details or {},
        "ip_address": log.ip_address,
        "created_at": iso(log.created_at),
    }
