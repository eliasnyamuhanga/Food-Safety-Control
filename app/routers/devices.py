from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.constants import MANAGER_ROLES, OPERATIONAL_ROLES
from app.deps import (
    CurrentUser,
    DbSession,
    require_organization_id,
    resolve_organization_id,
)
from app.models import Device, Organization, Sensor, StorageLocation, TemperatureReading
from app.schemas import DeviceCreate, DeviceUpdate, MessageOut, ReadingOut
from app.security import generate_device_key, hash_device_key
from app.services.ai import analyze_device_risk
from app.services.alerts import evaluate_device_stale
from app.services.audit import record_audit
from app.services.serializers import device_payload, reading_payload

router = APIRouter(prefix="/devices", tags=["Devices"])


def _get_device(db, user, device_id: int) -> Device:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Device not found.")
    if (
        user.role.slug != "super_admin"
        and device.organization_id != user.organization_id
    ):
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    return device


def _validate_location(db, organization_id: int, location_id: int | None) -> None:
    if location_id is None:
        return
    location = db.get(StorageLocation, location_id)
    if (
        location is None
        or location.organization_id != organization_id
        or not location.is_active
    ):
        raise HTTPException(
            status_code=400,
            detail="Select a valid active storage location in this organization.",
        )


@router.get("")
def list_devices(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    include_inactive: bool = False,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view devices.")
    scope = resolve_organization_id(user, organization_id)
    evaluate_device_stale(db, scope)
    db.commit()
    query = select(Device).order_by(Device.name)
    if scope is not None:
        query = query.where(Device.organization_id == scope)
    if not include_inactive:
        query = query.where(Device.is_active.is_(True))
    devices = db.scalars(query).all()
    return [device_payload(db, device) for device in devices]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_device(
    payload: DeviceCreate, user: CurrentUser, db: DbSession, request: Request
):
    if user.role.slug not in MANAGER_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Only owners and administrators can register devices.",
        )
    organization_id = require_organization_id(user, payload.organization_id)
    organization = db.get(Organization, organization_id)
    if organization is None or not organization.is_active:
        raise HTTPException(status_code=400, detail="Select an active organization.")
    _validate_location(db, organization_id, payload.location_id)
    if db.scalar(select(Device).where(Device.device_code == payload.device_code)):
        raise HTTPException(
            status_code=409, detail="Device code already exists. Use a unique code."
        )

    device_key = generate_device_key()
    device = Device(
        **payload.model_dump(exclude={"organization_id"}),
        organization_id=organization_id,
        api_key_hash=hash_device_key(device_key),
        status="never_connected",
    )
    db.add(device)
    db.flush()
    db.add(
        Sensor(
            device_id=device.id,
            sensor_code="temp-1",
            sensor_type="temperature",
            label="Primary probe",
            status="active",
        )
    )
    record_audit(
        db,
        user=user,
        action="device.created",
        entity_type="device",
        entity_id=device.id,
        details={"device_code": device.device_code, "name": device.name},
        organization_id=organization_id,
        request=request,
    )
    db.commit()
    db.refresh(device)
    return {
        "device": device_payload(db, device),
        "device_key": device_key,
        "message": "Device registered. Store the device key securely; it is shown only once.",
    }


@router.get("/{device_id}")
def get_device(device_id: int, user: CurrentUser, db: DbSession):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view devices.")
    device = _get_device(db, user, device_id)
    return device_payload(db, device)


@router.patch("/{device_id}")
def update_device(
    device_id: int,
    payload: DeviceUpdate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in MANAGER_ROLES:
        raise HTTPException(
            status_code=403, detail="Only owners and administrators can edit devices."
        )
    device = _get_device(db, user, device_id)
    data = payload.model_dump(exclude_unset=True)
    if "location_id" in data:
        _validate_location(db, device.organization_id, data["location_id"])
    minimum = data.get("alert_min_c", device.alert_min_c)
    maximum = data.get("alert_max_c", device.alert_max_c)
    if minimum is not None and maximum is not None and minimum >= maximum:
        raise HTTPException(
            status_code=422, detail="Minimum alert temperature must be below maximum."
        )
    for key, value in data.items():
        setattr(device, key, value)
    if data.get("is_active") is True:
        device.status = "never_connected" if device.last_seen_at is None else "online"
    if data.get("is_active") is False:
        device.status = "inactive"
    record_audit(
        db,
        user=user,
        action="device.updated",
        entity_type="device",
        entity_id=device.id,
        details={"fields": sorted(data.keys())},
        organization_id=device.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(device)
    return device_payload(db, device)


@router.post("/{device_id}/rotate-key")
def rotate_device_key(
    device_id: int,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in MANAGER_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Only owners and administrators can rotate device keys.",
        )
    device = _get_device(db, user, device_id)
    new_key = generate_device_key()
    device.api_key_hash = hash_device_key(new_key)
    record_audit(
        db,
        user=user,
        action="device.key_rotated",
        entity_type="device",
        entity_id=device.id,
        organization_id=device.organization_id,
        request=request,
    )
    db.commit()
    return {
        "device_key": new_key,
        "message": "Device key rotated. Update the firmware immediately; the previous key no longer works.",
    }


@router.delete("/{device_id}", response_model=MessageOut)
def deactivate_device(
    device_id: int, user: CurrentUser, db: DbSession, request: Request
):
    if user.role.slug not in MANAGER_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Only owners and administrators can deactivate devices.",
        )
    device = _get_device(db, user, device_id)
    device.is_active = False
    device.status = "inactive"
    for sensor in device.sensors:
        sensor.status = "disconnected"
    record_audit(
        db,
        user=user,
        action="device.deactivated",
        entity_type="device",
        entity_id=device.id,
        organization_id=device.organization_id,
        request=request,
    )
    db.commit()
    return {"message": "Device deactivated. Historical readings are retained."}


@router.get("/{device_id}/readings", response_model=list[ReadingOut])
def device_readings(
    device_id: int,
    user: CurrentUser,
    db: DbSession,
    hours: int = 24,
    limit: int = 500,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view readings.")
    device = _get_device(db, user, device_id)
    hours = max(1, min(hours, 24 * 90))
    limit = max(1, min(limit, 5000))
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    readings = db.scalars(
        select(TemperatureReading)
        .where(
            TemperatureReading.device_id == device.id,
            TemperatureReading.recorded_at >= cutoff,
        )
        .order_by(TemperatureReading.recorded_at.desc())
        .limit(limit)
    ).all()
    return [reading_payload(row, device) for row in reversed(readings)]


@router.get("/{device_id}/risk")
def device_risk(
    device_id: int,
    user: CurrentUser,
    db: DbSession,
    hours: int = 168,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view risk analysis.")
    device = _get_device(db, user, device_id)
    hours = max(1, min(hours, 24 * 30))
    return analyze_device_risk(db, device, hours=hours)
