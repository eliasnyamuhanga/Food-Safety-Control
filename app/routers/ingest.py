from fastapi import APIRouter, Header, HTTPException, Request
from sqlalchemy import select

from app.deps import DbSession
from app.models import Device, Sensor
from app.schemas import ReadingBatchIn, ReadingIngest
from app.security import verify_device_key
from app.services.audit import record_audit
from app.services.telemetry import process_reading

router = APIRouter(prefix="/ingest", tags=["IoT ingestion"])


def _authenticate_device(
    db,
    device_code: str,
    device_key: str,
    header_device_code: str | None,
) -> Device:
    normalized = device_code.strip().upper()
    if header_device_code and header_device_code.strip().upper() != normalized:
        raise HTTPException(
            status_code=403, detail="Device code header does not match request body."
        )
    device = db.scalar(select(Device).where(Device.device_code == normalized))
    if device is None:
        raise HTTPException(status_code=404, detail="Device is not registered.")
    if not device.is_active:
        raise HTTPException(status_code=403, detail="Device has been deactivated.")
    if not verify_device_key(device_key, device.api_key_hash):
        raise HTTPException(status_code=401, detail="Invalid device key.")
    return device


@router.post("/reading")
def ingest_reading(
    payload: ReadingIngest,
    db: DbSession,
    request: Request,
    x_device_key: str = Header(default="", alias="X-Device-Key"),
    x_device_code: str | None = Header(default=None, alias="X-Device-Code"),
):
    device = _authenticate_device(db, payload.device_code, x_device_key, x_device_code)
    result = process_reading(db, device=device, payload=payload)
    if result.get("accepted"):
        record_audit(
            db,
            user=None,
            action="telemetry.received",
            entity_type="temperature_reading",
            entity_id=result["reading_id"],
            details={
                "device_id": device.id,
                "device_code": device.device_code,
                "temperature_c": payload.temperature_c,
                "alert_created": result.get("alert_created", False),
            },
            organization_id=device.organization_id,
            request=request,
        )
    db.commit()
    return result


@router.post("/batch")
def ingest_batch(
    payload: ReadingBatchIn,
    db: DbSession,
    request: Request,
    x_device_key: str = Header(default="", alias="X-Device-Key"),
    x_device_code: str | None = Header(default=None, alias="X-Device-Code"),
):
    if not payload.readings:
        raise HTTPException(status_code=422, detail="At least one reading is required.")
    first = payload.readings[0]
    device = _authenticate_device(db, first.device_code, x_device_key, x_device_code)
    results = []
    for reading in payload.readings:
        if reading.device_code.strip().upper() != device.device_code:
            raise HTTPException(
                status_code=400, detail="A batch must contain readings for one device."
            )
        results.append(process_reading(db, device=device, payload=reading))
    accepted = sum(1 for item in results if item.get("accepted"))
    record_audit(
        db,
        user=None,
        action="telemetry.batch_received",
        entity_type="device",
        entity_id=device.id,
        details={"accepted": accepted, "submitted": len(results)},
        organization_id=device.organization_id,
        request=request,
    )
    db.commit()
    return {
        "accepted": accepted,
        "duplicates_or_rejected": len(results) - accepted,
        "results": results,
    }


@router.get("/device/status")
def device_status(
    db: DbSession,
    x_device_key: str = Header(default="", alias="X-Device-Key"),
    x_device_code: str = Header(default="", alias="X-Device-Code"),
):
    """Heartbeat/status check for deployed firmware."""
    device = db.scalar(
        select(Device).where(Device.device_code == x_device_code.strip().upper())
    )
    if device is None or not verify_device_key(x_device_key, device.api_key_hash):
        raise HTTPException(status_code=401, detail="Invalid device credentials.")
    sensor = db.scalar(
        select(Sensor).where(Sensor.device_id == device.id).order_by(Sensor.id)
    )
    return {
        "device_code": device.device_code,
        "name": device.name,
        "status": device.status,
        "is_active": device.is_active,
        "alert_min_c": device.alert_min_c,
        "alert_max_c": device.alert_max_c,
        "reading_interval_seconds": device.reading_interval_seconds,
        "last_seen_at": device.last_seen_at.isoformat()
        if device.last_seen_at
        else None,
        "sensor_status": sensor.status if sensor else None,
    }
