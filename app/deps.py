from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.constants import ROLE_SUPER_ADMIN
from app.database import get_db
from app.models import User
from app.security import decode_access_token

bearer_scheme = HTTPBearer(
    auto_error=False, description="JWT access token from /api/auth/login"
)

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> User:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_access_token(credentials.credentials)
    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=401, detail="Invalid token subject.") from exc
    user = db.scalar(select(User).where(User.id == user_id))
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive.")
    if user.organization is not None and not user.organization.is_active:
        raise HTTPException(status_code=403, detail="Organization is inactive.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*role_slugs: str) -> Callable:
    def dependency(user: CurrentUser) -> User:
        if user.role.slug not in role_slugs:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )
        return user

    return dependency


def resolve_organization_id(
    user: User, requested_organization_id: int | None = None
) -> int | None:
    """Return the organization scope for a request.

    Super administrators may target another organization. Other users are
    always locked to their own organization, even if they tamper with a query.
    """
    if user.role.slug == ROLE_SUPER_ADMIN:
        return requested_organization_id or user.organization_id
    if requested_organization_id and requested_organization_id != user.organization_id:
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    return user.organization_id


def require_organization_id(
    user: User, requested_organization_id: int | None = None
) -> int:
    organization_id = resolve_organization_id(user, requested_organization_id)
    if organization_id is None:
        raise HTTPException(
            status_code=400,
            detail="An organization is required for this operation.",
        )
    return organization_id


def ensure_same_organization(user: User, organization_id: int | None) -> None:
    if user.role.slug == ROLE_SUPER_ADMIN:
        return
    if organization_id != user.organization_id:
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
