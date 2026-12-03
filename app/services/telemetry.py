"""Authenticated, idempotent telemetry ingestion."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Device, Sensor, TemperatureReading
from app.schemas import ReadingIngest
from app.services.ai import detect_reading_anomaly
from app.services.alerts import create_alert


def _utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def process_reading(
    db: Session,
    *,
    device: Device,
    payload: ReadingIngest,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    recorded_at = _utc(payload.recorded_at) if payload.recorded_at else now
    if recorded_at > now + timedelta(minutes=2):
        return {
            "accepted": False,
            "reason": "Reading timestamp is too far in the future.",
        }

    existing = db.scalar(
        select(TemperatureReading).where(
            TemperatureReading.device_id == device.id,
            TemperatureReading.recorded_at == recorded_at,
        )
    )
    if existing:
        return {
            "accepted": False,
            "duplicate": True,
            "reason": "A reading for this device and timestamp already exists.",
            "reading_id": existing.id,
        }

    sensor = db.scalar(
        select(Sensor).where(
            Sensor.device_id == device.id,
            Sensor.sensor_code == payload.sensor_code,
        )
    )
    if sensor is None:
        sensor = Sensor(
            device_id=device.id,
            sensor_code=payload.sensor_code,
            sensor_type="temperature",
            label="Primary probe"
            if payload.sensor_code == "temp-1"
            else payload.sensor_code,
            status="active",
        )
        db.add(sensor)
        db.flush()

    previous_values = db.scalars(
        select(TemperatureReading.temperature_c)
        .where(TemperatureReading.device_id == device.id)
        .order_by(TemperatureReading.recorded_at.desc())
        .limit(30)
    ).all()
    anomaly = detect_reading_anomaly(
        [float(value) for value in reversed(previous_values)], payload.temperature_c
    )

    reading = TemperatureReading(
        organization_id=device.organization_id,
        device_id=device.id,
        sensor_id=sensor.id,
        temperature_c=payload.temperature_c,
        recorded_at=recorded_at,
        received_at=now,
        is_anomaly=anomaly,
        source=payload.source or "sensor",
    )
    db.add(reading)
    sensor.last_value = payload.temperature_c
    sensor.last_seen_at = now
    sensor.status = "active"
    device.last_seen_at = now
    device.status = "online"
    if payload.firmware_version:
        device.firmware_version = payload.firmware_version
    db.flush()

    alert_created = False
    if payload.temperature_c > device.alert_max_c:
        excess = payload.temperature_c - device.alert_max_c
        alert = create_alert(
            db,
            organization_id=device.organization_id,
            device_id=device.id,
            alert_type="temperature_high",
            severity="critical" if excess >= 3 else "warning",
            title=f"{device.name} above configured temperature maximum",
            message=(
                f"Reading {payload.temperature_c:.1f} °C exceeded the configured maximum "
                f"{device.alert_max_c:.1f} °C. Verify with a calibrated thermometer, inspect the "
                "unit and follow the approved SOP. This reading does not by itself prove food is unsafe."
            ),
            extra_data={
                "temperature_c": payload.temperature_c,
                "threshold_c": device.alert_max_c,
                "reading_id": reading.id,
            },
        )
        alert_created = alert is not None
    elif device.alert_min_c is not None and payload.temperature_c < device.alert_min_c:
        deficit = device.alert_min_c - payload.temperature_c
        alert = create_alert(
            db,
            organization_id=device.organization_id,
            device_id=device.id,
            alert_type="temperature_low",
            severity="critical" if deficit >= 3 else "warning",
            title=f"{device.name} below configured temperature minimum",
            message=(
                f"Reading {payload.temperature_c:.1f} °C is below the configured minimum "
                f"{device.alert_min_c:.1f} °C. Check thermostat, sensor placement and product condition."
            ),
            extra_data={
                "temperature_c": payload.temperature_c,
                "threshold_c": device.alert_min_c,
                "reading_id": reading.id,
            },
        )
        alert_created = alert is not None

    if anomaly:
        alert = create_alert(
            db,
            organization_id=device.organization_id,
            device_id=device.id,
            alert_type="anomaly",
            severity="warning",
            title=f"Unusual temperature pattern on {device.name}",
            message=(
                f"An unusual reading of {payload.temperature_c:.1f} °C was detected relative to recent "
                "measurements. Check for door openings, defrost cycles, sensor faults or equipment issues."
            ),
            extra_data={
                "temperature_c": payload.temperature_c,
                "reading_id": reading.id,
            },
            dedupe_minutes=30,
        )
        alert_created = alert_created or alert is not None

    return {
        "accepted": True,
        "duplicate": False,
        "reading_id": reading.id,
        "alert_created": alert_created,
        "is_anomaly": anomaly,
        "device_code": device.device_code,
        "received_at": now.isoformat(),
        "message": "Reading stored.",
    }
