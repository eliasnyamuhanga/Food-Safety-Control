from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.constants import MANAGER_ROLES, OPERATIONAL_ROLES, ROLE_INSPECTOR
from app.deps import (
    CurrentUser,
    DbSession,
    require_organization_id,
    resolve_organization_id,
)
from app.models import CorrectiveAction, Inspection, StorageLocation, User
from app.schemas import (
    InspectionComplete,
    InspectionCreate,
    InspectionOut,
    InspectionUpdate,
)
from app.services.audit import record_audit
from app.services.serializers import inspection_payload

router = APIRouter(prefix="/inspections", tags=["Inspections"])


def _can_manage(user) -> bool:
    return user.role.slug in (*MANAGER_ROLES, ROLE_INSPECTOR)


def _get_inspection(db, user, inspection_id: int) -> Inspection:
    inspection = db.get(Inspection, inspection_id)
    if inspection is None:
        raise HTTPException(status_code=404, detail="Inspection not found.")
    if (
        user.role.slug != "super_admin"
        and inspection.organization_id != user.organization_id
    ):
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    return inspection


def _validate_people(
    db, organization_id: int, location_id: int | None, inspector_id: int | None
) -> None:
    if location_id is not None:
        location = db.get(StorageLocation, location_id)
        if location is None or location.organization_id != organization_id:
            raise HTTPException(
                status_code=400, detail="Select a valid storage location."
            )
    if inspector_id is not None:
        inspector = db.get(User, inspector_id)
        if (
            inspector is None
            or inspector.organization_id != organization_id
            or not inspector.is_active
        ):
            raise HTTPException(
                status_code=400, detail="Select a valid inspector in this organization."
            )
        if inspector.role.slug not in (ROLE_INSPECTOR, "business_owner", "super_admin"):
            raise HTTPException(
                status_code=400,
                detail="The selected user cannot be assigned as inspector.",
            )


@router.get("", response_model=list[InspectionOut])
def list_inspections(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    status_filter: str | None = None,
    location_id: int | None = None,
    limit: int = 200,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view inspections.")
    scope = resolve_organization_id(user, organization_id)
    limit = max(1, min(limit, 500))
    query = select(Inspection).order_by(Inspection.scheduled_for.desc()).limit(limit)
    if scope is not None:
        query = query.where(Inspection.organization_id == scope)
    if status_filter:
        query = query.where(Inspection.status == status_filter)
    if location_id:
        query = query.where(Inspection.location_id == location_id)
    rows = db.scalars(query).all()
    return [inspection_payload(row) for row in rows]


@router.post("", response_model=InspectionOut, status_code=status.HTTP_201_CREATED)
def create_inspection(
    payload: InspectionCreate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if not _can_manage(user):
        raise HTTPException(
            status_code=403,
            detail="Only inspectors and managers can create inspections.",
        )
    organization_id = require_organization_id(user, payload.organization_id)
    inspector_id = payload.inspector_id
    if inspector_id is None and user.role.slug in (ROLE_INSPECTOR, *MANAGER_ROLES):
        inspector_id = user.id
    _validate_people(db, organization_id, payload.location_id, inspector_id)
    inspection = Inspection(
        **payload.model_dump(exclude={"organization_id", "inspector_id"}),
        organization_id=organization_id,
        inspector_id=inspector_id,
        status="scheduled",
    )
    db.add(inspection)
    db.flush()
    record_audit(
        db,
        user=user,
        action="inspection.created",
        entity_type="inspection",
        entity_id=inspection.id,
        details={"scheduled_for": inspection.scheduled_for.isoformat()},
        organization_id=organization_id,
        request=request,
    )
    db.commit()
    db.refresh(inspection)
    return inspection_payload(inspection)


@router.patch("/{inspection_id}", response_model=InspectionOut)
def update_inspection(
    inspection_id: int,
    payload: InspectionUpdate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if not _can_manage(user):
        raise HTTPException(
            status_code=403, detail="Only inspectors and managers can edit inspections."
        )
    inspection = _get_inspection(db, user, inspection_id)
    if inspection.status == "completed":
        raise HTTPException(
            status_code=409, detail="Completed inspections are read-only."
        )
    data = payload.model_dump(exclude_unset=True)
    if data.get("status") == "completed":
        raise HTTPException(
            status_code=422, detail="Use the complete endpoint to score an inspection."
        )
    location_id = data.get("location_id", inspection.location_id)
    inspector_id = data.get("inspector_id", inspection.inspector_id)
    _validate_people(db, inspection.organization_id, location_id, inspector_id)
    if "checklist" in data and data["checklist"] is not None:
        data["checklist"] = [
            item.model_dump() if hasattr(item, "model_dump") else item
            for item in data["checklist"]
        ]
    for key, value in data.items():
        setattr(inspection, key, value)
    record_audit(
        db,
        user=user,
        action="inspection.updated",
        entity_type="inspection",
        entity_id=inspection.id,
        details={"fields": sorted(data.keys())},
        organization_id=inspection.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(inspection)
    return inspection_payload(inspection)


@router.post("/{inspection_id}/complete", response_model=InspectionOut)
def complete_inspection(
    inspection_id: int,
    payload: InspectionComplete,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if not _can_manage(user):
        raise HTTPException(
            status_code=403,
            detail="Only inspectors and managers can complete inspections.",
        )
    inspection = _get_inspection(db, user, inspection_id)
    if inspection.status == "completed":
        raise HTTPException(
            status_code=409, detail="This inspection is already completed."
        )
    checklist = [item.model_dump() for item in payload.checklist]
    applicable = [item for item in checklist if item["answer"] in ("pass", "fail")]
    passed = sum(1 for item in applicable if item["answer"] == "pass")
    score = round((passed / len(applicable)) * 100, 1) if applicable else None
    now = datetime.now(timezone.utc)
    inspection.checklist = checklist
    inspection.findings = payload.findings
    inspection.recommendations = payload.recommendations
    inspection.score = score
    inspection.completed_at = now
    inspection.status = "completed"
    if inspection.inspector_id is None:
        inspection.inspector_id = user.id

    failed = [item for item in checklist if item["answer"] == "fail"]
    if failed:
        existing = db.scalar(
            select(CorrectiveAction).where(
                CorrectiveAction.inspection_id == inspection.id
            )
        )
        if existing is None:
            description = "Failed inspection items requiring correction:\n" + "\n".join(
                f"- {item['question']}"
                + (f" ({item['note']})" if item.get("note") else "")
                for item in failed
            )
            db.add(
                CorrectiveAction(
                    organization_id=inspection.organization_id,
                    inspection_id=inspection.id,
                    assigned_to=inspection.inspector_id or user.id,
                    title=f"Address {len(failed)} failed inspection item(s)",
                    description=description,
                    priority="high" if len(failed) > 1 else "medium",
                    status="open",
                    due_at=now + timedelta(days=7),
                    created_by=user.id,
                )
            )
    record_audit(
        db,
        user=user,
        action="inspection.completed",
        entity_type="inspection",
        entity_id=inspection.id,
        details={"score": score, "failed_items": len(failed)},
        organization_id=inspection.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(inspection)
    return inspection_payload(inspection)
