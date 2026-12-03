import re
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.constants import ADMIN_ROLES, ROLE_SUPER_ADMIN
from app.deps import CurrentUser, DbSession, resolve_organization_id
from app.models import Organization
from app.schemas import (
    MessageOut,
    OrganizationCreate,
    OrganizationOut,
    OrganizationUpdate,
)
from app.services.audit import record_audit
from app.services.serializers import organization_payload

router = APIRouter(prefix="/organizations", tags=["Organizations"])


def _slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")[:140] or "organization"


@router.get("", response_model=list[OrganizationOut])
def list_organizations(
    user: CurrentUser, db: DbSession, include_inactive: bool = False
):
    if user.role.slug == ROLE_SUPER_ADMIN:
        query = select(Organization).order_by(Organization.name)
        if not include_inactive:
            query = query.where(Organization.is_active.is_(True))
    else:
        query = select(Organization).where(Organization.id == user.organization_id)
    organizations = db.scalars(query).all()
    return [organization_payload(db, organization) for organization in organizations]


@router.post("", response_model=OrganizationOut, status_code=status.HTTP_201_CREATED)
def create_organization(
    payload: OrganizationCreate,
    db: DbSession,
    request: Request,
    user: CurrentUser,
):
    if user.role.slug != ROLE_SUPER_ADMIN:
        raise HTTPException(
            status_code=403,
            detail="Only a super administrator can create organizations.",
        )
    base = _slugify(payload.name)
    slug = base
    counter = 2
    while db.scalar(select(Organization).where(Organization.slug == slug)):
        slug = f"{base}-{counter}"
        counter += 1
    organization = Organization(
        **payload.model_dump(),
        slug=slug,
        settings={
            "language": "en",
            "default_alert_max_c": 5.0,
            "default_offline_minutes": 15,
            "email_alerts": True,
            "sms_alerts": False,
            "whatsapp_alerts": False,
        },
    )
    db.add(organization)
    db.flush()
    record_audit(
        db,
        user=user,
        action="organization.created",
        entity_type="organization",
        entity_id=organization.id,
        details={"name": organization.name},
        organization_id=organization.id,
        request=request,
    )
    db.commit()
    db.refresh(organization)
    return organization_payload(db, organization)


@router.patch("/{organization_id}", response_model=OrganizationOut)
def update_organization(
    organization_id: int,
    payload: OrganizationUpdate,
    db: DbSession,
    request: Request,
    user=CurrentUser,
):
    if user.role.slug not in ADMIN_ROLES:
        raise HTTPException(
            status_code=403, detail="You cannot update organization settings."
        )
    organization = db.get(Organization, organization_id)
    if organization is None:
        raise HTTPException(status_code=404, detail="Organization not found.")
    if user.role.slug != ROLE_SUPER_ADMIN and organization.id != user.organization_id:
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    if user.role.slug != ROLE_SUPER_ADMIN and payload.is_active is not None:
        raise HTTPException(
            status_code=403,
            detail="Only a super administrator can change organization status.",
        )

    data = payload.model_dump(exclude_unset=True)
    if "settings" in data and data["settings"] is not None:
        merged = dict(organization.settings or {})
        merged.update(data["settings"])
        data["settings"] = merged
    for key, value in data.items():
        setattr(organization, key, value)
    organization.updated_at = datetime.now(timezone.utc)
    record_audit(
        db,
        user=user,
        action="organization.updated",
        entity_type="organization",
        entity_id=organization.id,
        details={"fields": sorted(data.keys())},
        organization_id=organization.id,
        request=request,
    )
    db.commit()
    db.refresh(organization)
    return organization_payload(db, organization)


@router.get("/{organization_id}", response_model=OrganizationOut)
def get_organization(organization_id: int, user: CurrentUser, db: DbSession):
    scope = resolve_organization_id(user, organization_id)
    organization = db.get(Organization, scope)
    if organization is None:
        raise HTTPException(status_code=404, detail="Organization not found.")
    return organization_payload(db, organization)


@router.post("/{organization_id}/deactivate", response_model=MessageOut)
def deactivate_organization(
    organization_id: int,
    db: DbSession,
    request: Request,
    user: CurrentUser,
):
    if user.role.slug != ROLE_SUPER_ADMIN:
        raise HTTPException(
            status_code=403,
            detail="Only a super administrator can deactivate organizations.",
        )
    organization = db.get(Organization, organization_id)
    if organization is None:
        raise HTTPException(status_code=404, detail="Organization not found.")
    organization.is_active = False
    record_audit(
        db,
        user=user,
        action="organization.deactivated",
        entity_type="organization",
        entity_id=organization.id,
        organization_id=organization.id,
        request=request,
    )
    db.commit()
    return {"message": "Organization deactivated."}
