from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select

from app.deps import CurrentUser, DbSession
from app.models import Notification
from app.schemas import MessageOut, NotificationOut
from app.services.serializers import iso

router = APIRouter(prefix="/notifications", tags=["Notifications"])


def _payload(notification: Notification) -> dict:
    return {
        "id": notification.id,
        "organization_id": notification.organization_id,
        "alert_id": notification.alert_id,
        "channel": notification.channel,
        "title": notification.title,
        "message": notification.message,
        "is_read": notification.is_read,
        "created_at": iso(notification.created_at),
        "read_at": iso(notification.read_at),
    }


@router.get("", response_model=list[NotificationOut])
def list_notifications(
    user: CurrentUser,
    db: DbSession,
    unread_only: bool = Query(default=False),
    limit: int = 50,
):
    limit = max(1, min(limit, 200))
    query = (
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    )
    if unread_only:
        query = query.where(Notification.is_read.is_(False))
    return [_payload(row) for row in db.scalars(query).all()]


@router.get("/unread-count")
def unread_count(user: CurrentUser, db: DbSession):
    count = db.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == user.id,
            Notification.is_read.is_(False),
        )
    )
    return {"unread": int(count or 0)}


@router.post("/{notification_id}/read", response_model=NotificationOut)
def mark_read(notification_id: int, user: CurrentUser, db: DbSession):
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != user.id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    if not notification.is_read:
        notification.is_read = True
        notification.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notification)
    return _payload(notification)


@router.post("/read-all", response_model=MessageOut)
def mark_all_read(user: CurrentUser, db: DbSession):
    notifications = db.scalars(
        select(Notification).where(
            Notification.user_id == user.id,
            Notification.is_read.is_(False),
        )
    ).all()
    now = datetime.now(timezone.utc)
    for notification in notifications:
        notification.is_read = True
        notification.read_at = now
    db.commit()
    return {"message": f"{len(notifications)} notification(s) marked as read."}
