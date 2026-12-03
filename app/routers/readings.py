import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app.constants import OPERATIONAL_ROLES
from app.deps import CurrentUser, DbSession, resolve_organization_id
from app.models import Device, TemperatureReading
from app.schemas import ReadingOut
from app.services.serializers import iso, reading_payload

router = APIRouter(prefix="/readings", tags=["Temperature readings"])


@router.get("", response_model=list[ReadingOut])
def list_readings(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    device_id: int | None = None,
    hours: int = 24,
    limit: int = 500,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view readings.")
    scope = resolve_organization_id(user, organization_id)
    hours = max(1, min(hours, 24 * 90))
    limit = max(1, min(limit, 5000))
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    query = (
        select(TemperatureReading)
        .join(Device, TemperatureReading.device_id == Device.id)
        .where(TemperatureReading.recorded_at >= cutoff)
        .order_by(TemperatureReading.recorded_at.desc())
        .limit(limit)
    )
    if scope is not None:
        query = query.where(TemperatureReading.organization_id == scope)
    if device_id is not None:
        query = query.where(TemperatureReading.device_id == device_id)
    rows = db.scalars(query).all()
    return [reading_payload(row) for row in rows]


@router.get("/export.csv")
def export_readings(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    days: int = 30,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot export readings.")
    scope = resolve_organization_id(user, organization_id)
    days = max(1, min(days, 365))
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    query = (
        select(TemperatureReading, Device)
        .join(Device, TemperatureReading.device_id == Device.id)
        .where(TemperatureReading.recorded_at >= cutoff)
        .order_by(TemperatureReading.recorded_at.desc())
        .limit(100_000)
    )
    if scope is not None:
        query = query.where(TemperatureReading.organization_id == scope)
    rows = db.execute(query).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "reading_id",
            "device_code",
            "device_name",
            "temperature_c",
            "recorded_at_utc",
            "received_at_utc",
            "is_anomaly",
            "source",
        ]
    )
    for reading, device in rows:
        writer.writerow(
            [
                reading.id,
                device.device_code,
                device.name,
                reading.temperature_c,
                iso(reading.recorded_at),
                iso(reading.received_at),
                reading.is_anomaly,
                reading.source,
            ]
        )
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=food-safety-temperature-readings.csv"
        },
    )
