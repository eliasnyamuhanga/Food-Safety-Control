from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.constants import LOCATION_TYPES, MANAGER_ROLES, OPERATIONAL_ROLES
from app.deps import (
    CurrentUser,
    DbSession,
    require_organization_id,
    resolve_organization_id,
)
from app.models import Device, StorageLocation
from app.schemas import LocationCreate, LocationOut, LocationUpdate, MessageOut
from app.services.audit import record_audit
from app.services.serializers import location_payload

router = APIRouter(prefix="/locations", tags=["Storage locations"])


def _get_scoped(db, user, location_id: int) -> StorageLocation:
    location = db.get(StorageLocation, location_id)
    if location is None:
        raise HTTPException(status_code=404, detail="Storage location not found.")
    if (
        user.role.slug != "super_admin"
        and location.organization_id != user.organization_id
    ):
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    return location


@router.get("", response_model=list[LocationOut])
def list_locations(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    include_inactive: bool = False,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(
            status_code=403, detail="You cannot view storage locations."
        )
    scope = resolve_organization_id(user, organization_id)
    query = select(StorageLocation).order_by(StorageLocation.name)
    if scope is not None:
        query = query.where(StorageLocation.organization_id == scope)
    if not include_inactive:
        query = query.where(StorageLocation.is_active.is_(True))
    rows = db.scalars(query).all()
    return [location_payload(db, row) for row in rows]


@router.post("", response_model=LocationOut, status_code=status.HTTP_201_CREATED)
def create_location(
    payload: LocationCreate, user: CurrentUser, db: DbSession, request: Request
):
    if user.role.slug not in MANAGER_ROLES:
        raise HTTPException(
            status_code=403, detail="Only owners and administrators can add locations."
        )
    if payload.location_type not in LOCATION_TYPES:
        raise HTTPException(status_code=400, detail="Invalid location type.")
    organization_id = require_organization_id(user, payload.organization_id)
    if db.scalar(
        select(StorageLocation).where(
            StorageLocation.organization_id == organization_id,
            StorageLocation.name == payload.name,
        )
    ):
        raise HTTPException(
            status_code=409, detail="A storage location with this name already exists."
        )
    location = StorageLocation(
        **payload.model_dump(exclude={"organization_id"}),
        organization_id=organization_id,
    )
    db.add(location)
    db.flush()
    record_audit(
        db,
        user=user,
        action="location.created",
        entity_type="storage_location",
        entity_id=location.id,
        details={"name": location.name, "type": location.location_type},
        organization_id=organization_id,
        request=request,
    )
    db.commit()
    db.refresh(location)
    return location_payload(db, location)


@router.patch("/{location_id}", response_model=LocationOut)
def update_location(
    location_id: int,
    payload: LocationUpdate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in MANAGER_ROLES:
        raise HTTPException(
            status_code=403, detail="Only owners and administrators can edit locations."
        )
    location = _get_scoped(db, user, location_id)
    data = payload.model_dump(exclude_unset=True)
    if "location_type" in data and data["location_type"] not in LOCATION_TYPES:
        raise HTTPException(status_code=400, detail="Invalid location type.")
    if "name" in data and data["name"] != location.name:
        duplicate = db.scalar(
            select(StorageLocation).where(
                StorageLocation.organization_id == location.organization_id,
                StorageLocation.name == data["name"],
                StorageLocation.id != location.id,
            )
        )
        if duplicate:
            raise HTTPException(
                status_code=409,
                detail="A storage location with this name already exists.",
            )
    for key, value in data.items():
        setattr(location, key, value)
    record_audit(
        db,
        user=user,
        action="location.updated",
        entity_type="storage_location",
        entity_id=location.id,
        details={"fields": sorted(data.keys())},
        organization_id=location.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(location)
    return location_payload(db, location)


@router.delete("/{location_id}", response_model=MessageOut)
def deactivate_location(
    location_id: int, user: CurrentUser, db: DbSession, request: Request
):
    if user.role.slug not in MANAGER_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Only owners and administrators can deactivate locations.",
        )
    location = _get_scoped(db, user, location_id)
    devices = db.scalars(select(Device).where(Device.location_id == location.id)).all()
    if devices:
        raise HTTPException(
            status_code=409,
            detail="Reassign or deactivate devices in this location before deactivating it.",
        )
    location.is_active = False
    record_audit(
        db,
        user=user,
        action="location.deactivated",
        entity_type="storage_location",
        entity_id=location.id,
        organization_id=location.organization_id,
        request=request,
    )
    db.commit()
    return {"message": "Storage location deactivated."}
