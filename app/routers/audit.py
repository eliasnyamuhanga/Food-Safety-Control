import csv
import io
import json

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app.constants import ADMIN_ROLES
from app.deps import CurrentUser, DbSession, resolve_organization_id
from app.models import AuditLog
from app.schemas import AuditLogOut
from app.services.serializers import audit_payload, iso

router = APIRouter(prefix="/audit-logs", tags=["Audit"])


@router.get("", response_model=list[AuditLogOut])
def list_audit_logs(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    action: str | None = None,
    limit: int = 200,
):
    if user.role.slug not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="You cannot view audit logs.")
    scope = resolve_organization_id(user, organization_id)
    limit = max(1, min(limit, 1000))
    query = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if scope is not None:
        query = query.where(AuditLog.organization_id == scope)
    if action:
        query = query.where(AuditLog.action == action)
    rows = db.scalars(query).all()
    return [audit_payload(row) for row in rows]


@router.get("/export.csv")
def export_audit_logs(
    user: CurrentUser,
    db: DbSession,
    organization_id: int | None = None,
    action: str | None = None,
    limit: int = 5000,
):
    if user.role.slug not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="You cannot export audit logs.")
    scope = resolve_organization_id(user, organization_id)
    limit = max(1, min(limit, 20000))
    query = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if scope is not None:
        query = query.where(AuditLog.organization_id == scope)
    if action:
        query = query.where(AuditLog.action == action)
    rows = db.scalars(query).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "id",
            "created_at",
            "user",
            "action",
            "entity_type",
            "entity_id",
            "ip_address",
            "details",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                row.id,
                iso(row.created_at),
                row.user.full_name if row.user else "System",
                row.action,
                row.entity_type,
                row.entity_id,
                row.ip_address,
                json.dumps(row.details or {}, ensure_ascii=False),
            ]
        )
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=food-safety-audit-log.csv"
        },
    )
