import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import or_, select

from app.constants import (
    FOOD_STATUSES,
    MANAGER_ROLES,
    OPERATIONAL_ROLES,
    ROLE_INSPECTOR,
)
from app.deps import (
    CurrentUser,
    DbSession,
    require_organization_id,
    resolve_organization_id,
)
from app.models import FoodCategory, FoodItem, StorageLocation
from app.schemas import (
    FoodCategoryCreate,
    FoodCategoryOut,
    FoodItemCreate,
    FoodItemOut,
    FoodItemUpdate,
)
from app.services.alerts import evaluate_food_expiry
from app.services.audit import record_audit
from app.services.serializers import food_item_payload, iso

router = APIRouter(tags=["Food management"])


def _can_manage_food(user) -> bool:
    return user.role.slug in (*MANAGER_ROLES, ROLE_INSPECTOR)


def _get_item(db, user, item_id: int) -> FoodItem:
    item = db.get(FoodItem, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Food item not found.")
    if user.role.slug != "super_admin" and item.organization_id != user.organization_id:
        raise HTTPException(
            status_code=403, detail="Cross-organization access is not allowed."
        )
    return item


def _validate_category(db, organization_id: int, category_id: int | None) -> None:
    if category_id is None:
        return
    category = db.get(FoodCategory, category_id)
    if category is None or category.organization_id not in (None, organization_id):
        raise HTTPException(status_code=400, detail="Select a valid food category.")


def _validate_location(db, organization_id: int, location_id: int | None) -> None:
    if location_id is None:
        return
    location = db.get(StorageLocation, location_id)
    if location is None or location.organization_id != organization_id:
        raise HTTPException(status_code=400, detail="Select a valid storage location.")


@router.get("/food-categories", response_model=list[FoodCategoryOut])
def list_food_categories(
    user: CurrentUser, db: DbSession, organization_id: int | None = None
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view food categories.")
    scope = resolve_organization_id(user, organization_id)
    query = select(FoodCategory).order_by(FoodCategory.name)
    if scope is not None:
        query = query.where(
            or_(
                FoodCategory.organization_id.is_(None),
                FoodCategory.organization_id == scope,
            )
        )
    return db.scalars(query).all()


@router.post(
    "/food-categories",
    response_model=FoodCategoryOut,
    status_code=status.HTTP_201_CREATED,
)
def create_food_category(
    payload: FoodCategoryCreate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if user.role.slug not in MANAGER_ROLES:
        raise HTTPException(
            status_code=403, detail="Only owners and administrators can add categories."
        )
    organization_id = require_organization_id(user)
    if payload.min_safe_temp_c is not None and payload.max_safe_temp_c is not None:
        if payload.min_safe_temp_c >= payload.max_safe_temp_c:
            raise HTTPException(
                status_code=422,
                detail="Minimum safe temperature must be below maximum.",
            )
    duplicate = db.scalar(
        select(FoodCategory).where(
            FoodCategory.organization_id == organization_id,
            FoodCategory.name == payload.name,
        )
    )
    if duplicate:
        raise HTTPException(status_code=409, detail="This category already exists.")
    category = FoodCategory(**payload.model_dump(), organization_id=organization_id)
    db.add(category)
    db.flush()
    record_audit(
        db,
        user=user,
        action="food_category.created",
        entity_type="food_category",
        entity_id=category.id,
        details={"name": category.name},
        organization_id=organization_id,
        request=request,
    )
    db.commit()
    db.refresh(category)
    return category


@router.get("/food-items", response_model=list[FoodItemOut])
def list_food_items(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    status_filter: str | None = None,
    search: str | None = None,
    expiring_days: int | None = None,
    location_id: int | None = None,
    limit: int = 300,
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view food records.")
    scope = resolve_organization_id(user, organization_id)
    evaluate_food_expiry(db, scope)
    limit = max(1, min(limit, 1000))
    query = select(FoodItem).order_by(FoodItem.expires_at.asc()).limit(limit)
    if scope is not None:
        query = query.where(FoodItem.organization_id == scope)
    if status_filter:
        query = query.where(FoodItem.status == status_filter)
    if location_id:
        query = query.where(FoodItem.location_id == location_id)
    if search:
        like = f"%{search.strip()}%"
        query = query.where(
            or_(FoodItem.name.ilike(like), FoodItem.batch_code.ilike(like))
        )
    if expiring_days is not None:
        now = datetime.now(timezone.utc)
        query = query.where(
            FoodItem.expires_at
            <= now + timedelta(days=max(0, min(expiring_days, 365))),
            FoodItem.status == "stored",
        )
    rows = db.scalars(query).all()
    return [food_item_payload(item) for item in rows]


@router.post(
    "/food-items", response_model=FoodItemOut, status_code=status.HTTP_201_CREATED
)
def create_food_item(
    payload: FoodItemCreate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if not _can_manage_food(user):
        raise HTTPException(status_code=403, detail="You cannot add food records.")
    organization_id = require_organization_id(user, payload.organization_id)
    _validate_category(db, organization_id, payload.category_id)
    _validate_location(db, organization_id, payload.location_id)
    data = payload.model_dump(exclude={"organization_id"})
    data["stored_at"] = data.get("stored_at") or datetime.now(timezone.utc)
    if data["expires_at"] < data["stored_at"]:
        raise HTTPException(
            status_code=422, detail="Expiry must be after storage date."
        )
    item = FoodItem(
        **data,
        organization_id=organization_id,
        created_by=user.id,
    )
    db.add(item)
    db.flush()
    record_audit(
        db,
        user=user,
        action="food_item.created",
        entity_type="food_item",
        entity_id=item.id,
        details={
            "name": item.name,
            "batch": item.batch_code,
            "expires_at": iso(item.expires_at),
        },
        organization_id=organization_id,
        request=request,
    )
    db.commit()
    db.refresh(item)
    return food_item_payload(item)


@router.patch("/food-items/{item_id}", response_model=FoodItemOut)
def update_food_item(
    item_id: int,
    payload: FoodItemUpdate,
    user: CurrentUser,
    db: DbSession,
    request: Request,
):
    if not _can_manage_food(user):
        raise HTTPException(status_code=403, detail="You cannot update food records.")
    item = _get_item(db, user, item_id)
    data = payload.model_dump(exclude_unset=True)
    if "category_id" in data:
        _validate_category(db, item.organization_id, data["category_id"])
    if "location_id" in data:
        _validate_location(db, item.organization_id, data["location_id"])
    if "status" in data and data["status"] not in FOOD_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid food status.")
    stored = data.get("stored_at", item.stored_at)
    expires = data.get("expires_at", item.expires_at)
    if stored and expires and expires < stored:
        raise HTTPException(
            status_code=422, detail="Expiry must be after storage date."
        )
    for key, value in data.items():
        setattr(item, key, value)
    record_audit(
        db,
        user=user,
        action="food_item.updated",
        entity_type="food_item",
        entity_id=item.id,
        details={"fields": sorted(data.keys()), "status": item.status},
        organization_id=item.organization_id,
        request=request,
    )
    db.commit()
    db.refresh(item)
    return food_item_payload(item)


@router.delete("/food-items/{item_id}")
def discard_food_item(item_id: int, user: CurrentUser, db: DbSession, request: Request):
    if not _can_manage_food(user):
        raise HTTPException(status_code=403, detail="You cannot update food records.")
    item = _get_item(db, user, item_id)
    item.status = "discarded"
    record_audit(
        db,
        user=user,
        action="food_item.discarded",
        entity_type="food_item",
        entity_id=item.id,
        details={"name": item.name},
        organization_id=item.organization_id,
        request=request,
    )
    db.commit()
    return {
        "message": "Food record marked as discarded. Record the reason in notes per your SOP."
    }


@router.get("/food-items/export.csv")
def export_food_items(
    user: CurrentUser, db: DbSession, organization_id: int | None = None
):
    if user.role.slug not in OPERATIONAL_ROLES:
        raise HTTPException(status_code=403, detail="You cannot export food records.")
    scope = resolve_organization_id(user, organization_id)
    query = select(FoodItem).order_by(FoodItem.expires_at)
    if scope is not None:
        query = query.where(FoodItem.organization_id == scope)
    items = db.scalars(query).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "id",
            "name",
            "category",
            "location",
            "batch_code",
            "quantity",
            "unit",
            "stored_at",
            "expires_at",
            "status",
            "supplier",
        ]
    )
    for item in items:
        writer.writerow(
            [
                item.id,
                item.name,
                item.category.name if item.category else "",
                item.location.name if item.location else "",
                item.batch_code,
                item.quantity,
                item.unit,
                iso(item.stored_at),
                iso(item.expires_at),
                item.status,
                item.supplier,
            ]
        )
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=food-inventory-records.csv"
        },
    )
