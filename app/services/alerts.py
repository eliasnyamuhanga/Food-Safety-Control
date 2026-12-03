"""Alert generation, deduplication and notification fan-out."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.constants import OPERATIONAL_ROLES
from app.models import (
    Alert,
    Device,
    FoodItem,
    Inspection,
    Notification,
    Role,
    User,
)

logger = logging.getLogger("foodsafety.alerts")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _is_recent(existing: datetime, cutoff: datetime) -> bool:
    if existing.tzinfo is None:
        existing = existing.replace(tzinfo=timezone.utc)
    return existing >= cutoff


def create_alert(
    db: Session,
    *,
    organization_id: int,
    alert_type: str,
    severity: str,
    title: str,
    message: str,
    device_id: int | None = None,
    extra_data: dict[str, Any] | None = None,
    dedupe_minutes: int | None = None,
    notify: bool = True,
) -> Alert | None:
    """Create an alert unless an equivalent active alert exists in the cooldown.

    Returns the new alert, or None when suppressed as a duplicate.
    """
    cooldown = (
        settings.alert_dedupe_minutes if dedupe_minutes is None else dedupe_minutes
    )
    cutoff = _utcnow() - timedelta(minutes=cooldown)
    extras = extra_data or {}

    candidates = db.scalars(
        select(Alert)
        .where(
            Alert.organization_id == organization_id,
            Alert.alert_type == alert_type,
            Alert.status.in_(["open", "acknowledged"]),
            Alert.created_at >= cutoff,
        )
        .order_by(Alert.created_at.desc())
    ).all()
    for candidate in candidates:
        candidate_extras = candidate.extra_data or {}
        if device_id and candidate.device_id not in (None, device_id):
            continue
        entity_matches = True
        for key in ("food_item_id", "inspection_id"):
            if extras.get(key) and candidate_extras.get(key) not in (
                None,
                extras.get(key),
            ):
                entity_matches = False
                break
        if entity_matches:
            return None

    alert = Alert(
        organization_id=organization_id,
        device_id=device_id,
        alert_type=alert_type,
        severity=severity,
        title=title,
        message=message,
        status="open",
        extra_data=extras,
    )
    db.add(alert)
    db.flush()

    if notify:
        recipients = db.scalars(
            select(User)
            .join(Role, User.role_id == Role.id)
            .where(
                User.organization_id == organization_id,
                User.is_active.is_(True),
                Role.slug.in_(OPERATIONAL_ROLES),
            )
        ).all()
        for recipient in recipients:
            db.add(
                Notification(
                    organization_id=organization_id,
                    user_id=recipient.id,
                    alert_id=alert.id,
                    channel="in_app",
                    title=title,
                    message=message,
                )
            )
        # Email/SMS adapters are intentionally explicit placeholders. The audit
        # trail records intended delivery; production requires a configured provider.
        logger.info(
            "ALERT org=%s type=%s severity=%s title=%s (email adapter: logging only)",
            organization_id,
            alert_type,
            severity,
            title,
        )
    return alert


def evaluate_device_stale(db: Session, organization_id: int | None = None) -> int:
    """Mark overdue devices offline and raise deduplicated stale alerts."""
    now = _utcnow()
    query = select(Device).where(Device.is_active.is_(True))
    if organization_id is not None:
        query = query.where(Device.organization_id == organization_id)
    devices = db.scalars(query).all()
    created = 0
    for device in devices:
        reference = device.last_seen_at or device.created_at
        if reference is None:
            continue
        if reference.tzinfo is None:
            reference = reference.replace(tzinfo=timezone.utc)
        overdue_after = timedelta(minutes=device.offline_after_minutes)
        if now - reference <= overdue_after:
            continue
        previous_status = device.status
        device.status = "offline"
        for sensor in device.sensors:
            sensor.status = "disconnected"
        if previous_status != "offline":
            logger.info(
                "Device %s marked offline after %.0f minutes",
                device.device_code,
                (now - reference).total_seconds() / 60,
            )
        alert = create_alert(
            db,
            organization_id=device.organization_id,
            device_id=device.id,
            alert_type="device_stale",
            severity="critical" if now - reference > timedelta(hours=2) else "warning",
            title=f"No recent readings from {device.name}",
            message=(
                f"{device.name} ({device.device_code}) has not sent a reading since "
                f"{reference.astimezone(timezone.utc).isoformat(timespec='minutes')}. "
                "Check power, Wi-Fi and sensor connection, then verify storage conditions manually."
            ),
            extra_data={
                "device_code": device.device_code,
                "last_seen_at": reference.isoformat(),
                "expected_interval_seconds": device.reading_interval_seconds,
            },
        )
        if alert:
            created += 1
    return created


def evaluate_food_expiry(db: Session, organization_id: int | None = None) -> int:
    """Raise alerts for food approaching/past its recorded expiry date."""
    now = _utcnow()
    query = select(FoodItem).where(FoodItem.status == "stored")
    if organization_id is not None:
        query = query.where(FoodItem.organization_id == organization_id)
    items = db.scalars(query).all()
    created = 0
    for item in items:
        expires = item.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        days_left = (expires - now).days
        if days_left < 0 and item.status == "stored":
            item.status = "expired"
        if days_left > 3:
            continue
        severity = "critical" if days_left < 0 else "warning"
        label = (
            "has passed its recorded expiry date"
            if days_left < 0
            else f"expires in {max(days_left, 0)} day(s)"
        )
        alert = create_alert(
            db,
            organization_id=item.organization_id,
            alert_type="food_expiry",
            severity=severity,
            title=f"Food record review: {item.name}",
            message=(
                f"{item.name} ({item.quantity:g} {item.unit}) {label}. "
                "Follow your approved stock-rotation and disposal SOP. Do not use this record alone to judge safety."
            ),
            extra_data={
                "food_item_id": item.id,
                "expires_at": expires.isoformat(),
                "days_to_expiry": days_left,
            },
        )
        if alert:
            created += 1
    return created


def evaluate_inspection_overdue(db: Session, organization_id: int | None = None) -> int:
    now = _utcnow()
    query = select(Inspection).where(
        Inspection.status.in_(["scheduled", "in_progress"]),
        Inspection.scheduled_for < now - timedelta(hours=24),
    )
    if organization_id is not None:
        query = query.where(Inspection.organization_id == organization_id)
    inspections = db.scalars(query).all()
    created = 0
    for inspection in inspections:
        alert = create_alert(
            db,
            organization_id=inspection.organization_id,
            alert_type="inspection_overdue",
            severity="warning",
            title="Inspection is overdue",
            message=(
                f"A scheduled inspection has been overdue since "
                f"{inspection.scheduled_for.isoformat(timespec='minutes')}. "
                "Assign an inspector or reschedule with a documented reason."
            ),
            extra_data={"inspection_id": inspection.id},
        )
        if alert:
            created += 1
    return created


def evaluate_all(db: Session, organization_id: int | None = None) -> dict[str, int]:
    result = {
        "stale_device_alerts": evaluate_device_stale(db, organization_id),
        "food_expiry_alerts": evaluate_food_expiry(db, organization_id),
        "inspection_alerts": evaluate_inspection_overdue(db, organization_id),
    }
    db.commit()
    return result
