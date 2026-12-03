import re
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.config import settings
from app.constants import DEFAULT_FOOD_CATEGORIES, ROLE_BUSINESS_OWNER
from app.deps import CurrentUser, DbSession
from app.models import FoodCategory, Organization, Role, StorageLocation, User
from app.schemas import (
    ChangePasswordIn,
    LoginIn,
    MessageOut,
    ProfileUpdate,
    RegisterIn,
    TokenOut,
    UserOut,
)
from app.security import create_access_token, hash_password, verify_password
from app.services.audit import record_audit
from app.services.serializers import user_payload

router = APIRouter(prefix="/auth", tags=["Authentication"])


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:140] or "organization"


def _token_for(db, user: User) -> dict:
    token = create_access_token(user.id, user.role.slug, user.organization_id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "user": user_payload(user),
    }


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterIn, db: DbSession, request: Request):
    email = str(payload.email).lower().strip()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(
            status_code=409, detail="An account with this email already exists."
        )

    base_slug = slugify(payload.organization_name)
    slug = base_slug
    counter = 2
    while db.scalar(select(Organization).where(Organization.slug == slug)):
        slug = f"{base_slug}-{counter}"
        counter += 1

    role = db.scalar(select(Role).where(Role.slug == ROLE_BUSINESS_OWNER))
    if role is None:
        raise HTTPException(
            status_code=503, detail="Roles are not initialized. Try again shortly."
        )

    organization = Organization(
        name=payload.organization_name,
        slug=slug,
        organization_type=payload.organization_type,
        email=email,
        phone=payload.phone,
        country=payload.country,
        region=payload.region,
        district=payload.district,
        settings={
            "language": "en",
            "default_alert_max_c": settings.default_alert_max_c,
            "default_offline_minutes": settings.default_offline_minutes,
            "email_alerts": True,
            "sms_alerts": False,
            "whatsapp_alerts": False,
        },
    )
    db.add(organization)
    db.flush()

    user = User(
        organization_id=organization.id,
        role_id=role.id,
        email=email,
        full_name=payload.full_name,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.flush()

    # Give every new organization a usable storage location and global categories.
    db.add(
        StorageLocation(
            organization_id=organization.id,
            name="Main Storage",
            location_type="other",
            region=payload.region,
            description="Created automatically. Rename and configure it for your site.",
        )
    )
    existing_categories = db.scalar(select(FoodCategory).limit(1))
    if existing_categories is None:
        for definition in DEFAULT_FOOD_CATEGORIES:
            db.add(FoodCategory(organization_id=None, **definition))

    record_audit(
        db,
        user=user,
        action="auth.register",
        entity_type="organization",
        entity_id=organization.id,
        details={"organization_name": organization.name},
        organization_id=organization.id,
        request=request,
    )
    db.commit()
    db.refresh(user)
    return _token_for(db, user)


@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, db: DbSession, request: Request):
    email = str(payload.email).lower().strip()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="This account is inactive. Contact an administrator.",
        )
    if user.organization and not user.organization.is_active:
        raise HTTPException(status_code=403, detail="This organization is inactive.")

    user.last_login_at = datetime.now(timezone.utc)
    record_audit(
        db,
        user=user,
        action="auth.login",
        entity_type="user",
        entity_id=user.id,
        details={"email": user.email},
        request=request,
    )
    db.commit()
    db.refresh(user)
    return _token_for(db, user)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    return user_payload(user)


@router.patch("/profile", response_model=UserOut)
def update_profile(payload: ProfileUpdate, user: CurrentUser, db: DbSession):
    if payload.full_name is not None:
        user.full_name = payload.full_name
    if payload.phone is not None:
        user.phone = payload.phone
    db.commit()
    db.refresh(user)
    return user_payload(user)


@router.post("/change-password", response_model=MessageOut)
def change_password(
    payload: ChangePasswordIn, user: CurrentUser, db: DbSession, request: Request
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    user.password_hash = hash_password(payload.new_password)
    record_audit(
        db,
        user=user,
        action="auth.password_changed",
        entity_type="user",
        entity_id=user.id,
        request=request,
    )
    db.commit()
    return {
        "message": "Password updated successfully.",
        "detail": "Use your new password next time.",
    }
