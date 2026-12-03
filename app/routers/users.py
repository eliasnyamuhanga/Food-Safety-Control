from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.constants import ADMIN_ROLES, ROLE_BUSINESS_OWNER, ROLE_SUPER_ADMIN
from app.deps import (
    CurrentUser,
    DbSession,
    require_organization_id,
    resolve_organization_id,
)
from app.models import Organization, Role, User
from app.schemas import (
    MessageOut,
    PasswordResetIn,
    UserCreate,
    UserOut,
    UserUpdate,
)
from app.security import hash_password
from app.services.audit import record_audit
from app.services.serializers import user_payload

router = APIRouter(prefix="/users", tags=["Users"])


def _load_target(db, user: User, user_id: int) -> User:
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found.")
    if (
        user.role.slug != ROLE_SUPER_ADMIN
        and target.organization_id != user.organization_id
    ):
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    return target


@router.get("", response_model=list[UserOut])
def list_users(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    include_inactive: bool = False,
):
    if user.role.slug not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="You cannot list users.")
    scope = resolve_organization_id(user, organization_id)
    query = select(User).order_by(User.full_name)
    if scope is not None:
        query = query.where(User.organization_id == scope)
    if not include_inactive:
        query = query.where(User.is_active.is_(True))
    users = db.scalars(query).all()
    return [user_payload(item) for item in users]


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate, user: CurrentUser, db: DbSession, request: Request
):
    if user.role.slug not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="You cannot create users.")
    organization_id = require_organization_id(user, payload.organization_id)
    organization = db.get(Organization, organization_id)
    if organization is None or not organization.is_active:
        raise HTTPException(status_code=400, detail="Select an active organization.")
    if user.role.slug != ROLE_SUPER_ADMIN and organization_id != user.organization_id:
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    if (
        user.role.slug == ROLE_BUSINESS_OWNER
        and payload.role_slug == ROLE_BUSINESS_OWNER
    ):
        # Owners may add another owner only if they intentionally choose that role.
        pass
    role = db.scalar(select(Role).where(Role.slug == payload.role_slug))
    if role is None:
        raise HTTPException(status_code=400, detail="Invalid role.")
    email = str(payload.email).lower().strip()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(
            status_code=409, detail="A user with this email already exists."
        )
    new_user = User(
        organization_id=organization_id,
        role_id=role.id,
        email=email,
        full_name=payload.full_name,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
    )
    db.add(new_user)
    db.flush()
    record_audit(
        db,
        user=user,
        action="user.created",
        entity_type="user",
        entity_id=new_user.id,
        details={"email": email, "role": payload.role_slug},
        organization_id=organization_id,
        request=request,
    )
    db.commit()
    db.refresh(new_user)
    return user_payload(new_user)


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    payload: UserUpdate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="You cannot update users.")
    target = _load_target(db, user, user_id)
    if target.role.slug == ROLE_SUPER_ADMIN and user.role.slug != ROLE_SUPER_ADMIN:
        raise HTTPException(
            status_code=403,
            detail="Only a super administrator can modify this account.",
        )
    if target.id == user.id and payload.is_active is False:
        raise HTTPException(
            status_code=400, detail="You cannot deactivate your own account."
        )
    data = payload.model_dump(exclude_unset=True)
    if "role_slug" in data and data["role_slug"]:
        role = db.scalar(select(Role).where(Role.slug == data["role_slug"]))
        if role is None:
            raise HTTPException(status_code=400, detail="Invalid role.")
        target.role_id = role.id
        data.pop("role_slug")
    for key, value in data.items():
        setattr(target, key, value)
    record_audit(
        db,
        user=user,
        action="user.updated",
        entity_type="user",
        entity_id=target.id,
        details={"fields": sorted(payload.model_dump(exclude_unset=True).keys())},
        organization_id=target.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(target)
    return user_payload(target)


@router.post("/{user_id}/reset-password", response_model=MessageOut)
def reset_user_password(
    user_id: int,
    payload: PasswordResetIn,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="You cannot reset passwords.")
    target = _load_target(db, user, user_id)
    if target.role.slug == ROLE_SUPER_ADMIN and user.role.slug != ROLE_SUPER_ADMIN:
        raise HTTPException(
            status_code=403,
            detail="Only a super administrator can reset this account.",
        )
    if target.id == user.id:
        raise HTTPException(
            status_code=400,
            detail="Use account settings to change your own password.",
        )
    target.password_hash = hash_password(payload.new_password)
    record_audit(
        db,
        user=user,
        action="user.password_reset",
        entity_type="user",
        entity_id=target.id,
        details={"email": target.email},
        organization_id=target.organization_id,
        request=request,
    )
    db.commit()
    return {
        "message": "Password reset successfully.",
        "detail": "Share the temporary password with the user and ask them to change it.",
    }


@router.delete("/{user_id}", response_model=MessageOut)
def deactivate_user(user_id: int, user: CurrentUser, db: DbSession, request: Request):
    if user.role.slug not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="You cannot deactivate users.")
    target = _load_target(db, user, user_id)
    if target.id == user.id:
        raise HTTPException(
            status_code=400, detail="You cannot deactivate your own account."
        )
    if target.role.slug == ROLE_SUPER_ADMIN and user.role.slug != ROLE_SUPER_ADMIN:
        raise HTTPException(
            status_code=403,
            detail="Only a super administrator can deactivate this account.",
        )
    target.is_active = False
    record_audit(
        db,
        user=user,
        action="user.deactivated",
        entity_type="user",
        entity_id=target.id,
        organization_id=target.organization_id,
        request=request,
    )
    db.commit()
    return {"message": "User deactivated."}
