from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.constants import MANAGER_ROLES, OPERATIONAL_ROLES, ROLE_INSPECTOR
from app.deps import (
    CurrentUser,
    DbSession,
    require_organization_id,
    resolve_organization_id,
)
from app.models import Alert, CorrectiveAction, Inspection, User
from app.schemas import (
    CorrectiveActionCreate,
    CorrectiveActionOut,
    CorrectiveActionUpdate,
)
from app.services.audit import record_audit
from app.services.serializers import action_payload

router = APIRouter(prefix="/corrective-actions", tags=["Corrective actions"])


def _get_action(db, user, action_id: int) -> CorrectiveAction:
    action = db.get(CorrectiveAction, action_id)
    if action is None:
        raise HTTPException(status_code=404, detail="Corrective action not found.")
    if (
        user.role.slug != "super_admin"
        and action.organization_id != user.organization_id
    ):
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    return action


def _validate_references(
    db, organization_id: int, alert_id, inspection_id, assigned_to
) -> None:
    if alert_id is not None:
        alert = db.get(Alert, alert_id)
        if alert is None or alert.organization_id != organization_id:
            raise HTTPException(
                status_code=400, detail="Alert does not belong to this organization."
            )
    if inspection_id is not None:
        inspection = db.get(Inspection, inspection_id)
        if inspection is None or inspection.organization_id != organization_id:
            raise HTTPException(
                status_code=400,
                detail="Inspection does not belong to this organization.",
            )
    if assigned_to is not None:
        assignee = db.get(User, assigned_to)
        if (
            assignee is None
            or assignee.organization_id != organization_id
            or not assignee.is_active
        ):
            raise HTTPException(
                status_code=400,
                detail="Assign a valid active user in this organization.",
            )


@router.get("", response_model=list[CorrectiveActionOut])
def list_actions(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    status_filter: str | None = None,
    alert_id: int | None = None,
    inspection_id: int | None = None,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(
            status_code=403, detail="You cannot view corrective actions."
        )
    scope = resolve_organization_id(user, organization_id)
    query = (
        select(CorrectiveAction).order_by(CorrectiveAction.created_at.desc()).limit(300)
    )
    if scope is not None:
        query = query.where(CorrectiveAction.organization_id == scope)
    if status_filter:
        query = query.where(CorrectiveAction.status == status_filter)
    if alert_id:
        query = query.where(CorrectiveAction.alert_id == alert_id)
    if inspection_id:
        query = query.where(CorrectiveAction.inspection_id == inspection_id)
    rows = db.scalars(query).all()
    return [action_payload(action) for action in rows]


@router.post(
    "", response_model=CorrectiveActionOut, status_code=status.HTTP_201_CREATED
)
def create_action(
    payload: CorrectiveActionCreate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(
            status_code=403, detail="You cannot create corrective actions."
        )
    organization_id = require_organization_id(user, payload.organization_id)
    _validate_references(
        db,
        organization_id,
        payload.alert_id,
        payload.inspection_id,
        payload.assigned_to,
    )
    action = CorrectiveAction(
        **payload.model_dump(exclude={"organization_id"}),
        organization_id=organization_id,
        created_by=user.id,
    )
    db.add(action)
    db.flush()
    record_audit(
        db,
        user=user,
        action="corrective_action.created",
        entity_type="corrective_action",
        entity_id=action.id,
        details={"title": action.title, "priority": action.priority},
        organization_id=organization_id,
        request=request,
    )
    db.commit()
    db.refresh(action)
    return action_payload(action)


@router.patch("/{action_id}", response_model=CorrectiveActionOut)
def update_action(
    action_id: int,
    payload: CorrectiveActionUpdate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(
            status_code=403, detail="You cannot update corrective actions."
        )
    action = _get_action(db, user, action_id)
    data = payload.model_dump(exclude_unset=True)
    if "assigned_to" in data:
        _validate_references(
            db, action.organization_id, None, None, data["assigned_to"]
        )
    if data.get("status") == "verified" and user.role.slug not in (
        *MANAGER_ROLES,
        ROLE_INSPECTOR,
    ):
        raise HTTPException(
            status_code=403,
            detail="Only an inspector or manager can verify a corrective action.",
        )
    for key, value in data.items():
        setattr(action, key, value)
    if data.get("status") in ("completed", "verified"):
        action.completed_at = action.completed_at or datetime.now(timezone.utc)
    if data.get("status") in ("open", "in_progress"):
        action.completed_at = None
    record_audit(
        db,
        user=user,
        action="corrective_action.updated",
        entity_type="corrective_action",
        entity_id=action.id,
        details={"fields": sorted(data.keys()), "status": action.status},
        organization_id=action.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(action)
    return action_payload(action)
