from datetime import datetime, timedelta, timezone

from fastapi import APIRouter
from sqlalchemy import func, select

from app.constants import EDUCATION_TOPICS, ROLE_DEFINITIONS
from app.deps import DbSession
from app.models import Alert, Device, Organization, TemperatureReading

router = APIRouter(prefix="/public", tags=["Public"])


@router.get("/stats")
def public_stats(db: DbSession):
    now = datetime.now(timezone.utc)
    organizations = int(
        db.scalar(
            select(func.count(Organization.id)).where(Organization.is_active.is_(True))
        )
        or 0
    )
    devices = int(
        db.scalar(select(func.count(Device.id)).where(Device.is_active.is_(True))) or 0
    )
    readings = int(
        db.scalar(
            select(func.count(TemperatureReading.id)).where(
                TemperatureReading.recorded_at >= now - timedelta(hours=24)
            )
        )
        or 0
    )
    resolved_alerts = int(
        db.scalar(select(func.count(Alert.id)).where(Alert.status == "resolved")) or 0
    )
    return {
        "organizations": organizations,
        "monitored_devices": devices,
        "readings_last_24h": readings,
        "alerts_resolved": resolved_alerts,
        "countries": 1,
        "disclaimer": (
            "Pilot platform metrics. Monitoring equipment does not prove that food is safe. "
            "Always follow approved food-safety procedures."
        ),
        "generated_at": now.isoformat(),
    }


@router.get("/education")
def public_education():
    return {
        "topics": EDUCATION_TOPICS,
        "roles": [
            {
                "slug": slug,
                "name": definition["name"],
                "description": definition["description"],
            }
            for slug, definition in ROLE_DEFINITIONS.items()
            if slug != "public_user"
        ],
        "disclaimer": (
            "This education content supports, but does not replace, official training, "
            "regulatory requirements and expert food-safety advice."
        ),
    }
