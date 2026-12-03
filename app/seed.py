"""Idempotent role bootstrap and optional demo data."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.constants import (
    DEFAULT_FOOD_CATEGORIES,
    ROLE_BUSINESS_OWNER,
    ROLE_DEFINITIONS,
    ROLE_INSPECTOR,
    ROLE_STAFF,
    ROLE_SUPER_ADMIN,
)
from app.models import (
    Alert,
    AuditLog,
    CorrectiveAction,
    Device,
    FoodCategory,
    FoodItem,
    Inspection,
    Notification,
    Organization,
    Role,
    Sensor,
    StorageLocation,
    TemperatureReading,
    User,
)
from app.security import hash_device_key, hash_password

logger = logging.getLogger("foodsafety.seed")


def ensure_roles(db: Session) -> dict[str, Role]:
    roles: dict[str, Role] = {}
    for slug, definition in ROLE_DEFINITIONS.items():
        role = db.scalar(select(Role).where(Role.slug == slug))
        if role is None:
            role = Role(
                slug=slug,
                name=definition["name"],
                description=definition["description"],
            )
            db.add(role)
            db.flush()
        roles[slug] = role
    db.commit()
    return roles


def _password() -> str:
    return settings.demo_password


def seed_demo_data(db: Session) -> None:
    if not settings.seed_demo_data:
        logger.info("Demo seed disabled")
        return
    if db.scalar(select(func.count(User.id))):
        logger.info("Seed skipped: users already exist")
        return

    roles = ensure_roles(db)
    now = datetime.now(timezone.utc)
    common_password = hash_password(_password())

    org = Organization(
        name="Majimaji Restaurant & Hotel",
        slug="majimaji-restaurant",
        organization_type="restaurant",
        email="operations@majimaji.co.tz",
        phone="+255 712 000 111",
        country="Tanzania",
        region="Dar es Salaam",
        district="Kinondoni",
        address="Msasani Peninsula, Dar es Salaam",
        settings={
            "language": "en",
            "default_alert_max_c": 5.0,
            "default_offline_minutes": 15,
            "email_alerts": True,
            "sms_alerts": False,
            "whatsapp_alerts": False,
            "safety_contact": "Food Safety Lead",
        },
    )
    second_org = Organization(
        name="Mlimani University Cafeteria",
        slug="mlimani-cafeteria",
        organization_type="university_cafeteria",
        email="cafeteria@mlimani.ac.tz",
        phone="+255 713 222 333",
        country="Tanzania",
        region="Dar es Salaam",
        district="Ubungo",
        address="Mlimani Campus",
        settings={"language": "sw", "default_alert_max_c": 5.0, "email_alerts": True},
    )
    db.add_all([org, second_org])
    db.flush()

    users = [
        User(
            organization_id=org.id,
            role_id=roles[ROLE_SUPER_ADMIN].id,
            email="superadmin@foodsafe.co.tz",
            full_name="Amina Mwinyi",
            phone="+255 700 100 100",
            password_hash=common_password,
        ),
        User(
            organization_id=org.id,
            role_id=roles[ROLE_BUSINESS_OWNER].id,
            email="owner@majimaji.co.tz",
            full_name="Joseph Mwakalinga",
            phone="+255 712 000 111",
            password_hash=common_password,
        ),
        User(
            organization_id=org.id,
            role_id=roles[ROLE_INSPECTOR].id,
            email="inspector@foodsafe.co.tz",
            full_name="Dr. Neema Mushi",
            phone="+255 754 300 300",
            password_hash=common_password,
        ),
        User(
            organization_id=org.id,
            role_id=roles[ROLE_STAFF].id,
            email="staff@majimaji.co.tz",
            full_name="Baraka John",
            phone="+255 768 400 400",
            password_hash=common_password,
        ),
        User(
            organization_id=second_org.id,
            role_id=roles[ROLE_BUSINESS_OWNER].id,
            email="owner@mlimani.ac.tz",
            full_name="Grace Mushi",
            phone="+255 715 555 555",
            password_hash=common_password,
        ),
    ]
    db.add_all(users)
    db.flush()
    owner, inspector, staff = users[1], users[2], users[3]

    locations = [
        StorageLocation(
            organization_id=org.id,
            name="Main Cold Room",
            location_type="cold_room",
            address="Ground floor, main kitchen",
            region="Dar es Salaam",
            description="Primary chilled storage for ready-to-eat and raw products.",
        ),
        StorageLocation(
            organization_id=org.id,
            name="Kitchen Fridge",
            location_type="refrigerator",
            address="Main kitchen line",
            region="Dar es Salaam",
            description="Daily-service refrigerator.",
        ),
        StorageLocation(
            organization_id=org.id,
            name="Freezer Room",
            location_type="freezer",
            address="Service corridor",
            region="Dar es Salaam",
            description="Frozen storage.",
        ),
        StorageLocation(
            organization_id=org.id,
            name="Dry Store",
            location_type="dry_store",
            address="Store room 2",
            region="Dar es Salaam",
            description="Shelf-stable goods.",
        ),
        StorageLocation(
            organization_id=second_org.id,
            name="Cafeteria Display Fridge",
            location_type="display",
            address="Servery",
            region="Dar es Salaam",
            description="Chilled display unit.",
        ),
    ]
    db.add_all(locations)
    db.flush()

    categories = []
    for definition in DEFAULT_FOOD_CATEGORIES:
        category = FoodCategory(organization_id=None, **definition)
        db.add(category)
        categories.append(category)
    db.flush()

    demo_key_hash = hash_device_key(settings.device_bootstrap_key)
    devices = [
        Device(
            organization_id=org.id,
            location_id=locations[0].id,
            device_code="FRIDGE-001",
            name="Cold Room Probe A",
            model="ESP32 + DS18B20",
            firmware_version="1.2.0",
            api_key_hash=demo_key_hash,
            status="online",
            alert_min_c=0,
            alert_max_c=5,
            reading_interval_seconds=60,
            offline_after_minutes=15,
            last_seen_at=now - timedelta(minutes=2),
        ),
        Device(
            organization_id=org.id,
            location_id=locations[2].id,
            device_code="FREEZER-001",
            name="Freezer Room Probe",
            model="ESP32 + DS18B20",
            firmware_version="1.2.0",
            api_key_hash=demo_key_hash,
            status="online",
            alert_min_c=-30,
            alert_max_c=-15,
            reading_interval_seconds=60,
            offline_after_minutes=15,
            last_seen_at=now - timedelta(minutes=3),
        ),
        Device(
            organization_id=org.id,
            location_id=locations[1].id,
            device_code="FRIDGE-002",
            name="Kitchen Fridge Probe",
            model="ESP32 + DS18B20",
            firmware_version="1.1.2",
            api_key_hash=demo_key_hash,
            status="offline",
            alert_min_c=0,
            alert_max_c=5,
            reading_interval_seconds=60,
            offline_after_minutes=15,
            last_seen_at=now - timedelta(minutes=95),
        ),
        Device(
            organization_id=org.id,
            location_id=locations[3].id,
            device_code="DRY-001",
            name="Dry Store Sensor",
            model="ESP32 + DHT22",
            firmware_version="1.0.4",
            api_key_hash=demo_key_hash,
            status="online",
            alert_min_c=10,
            alert_max_c=30,
            reading_interval_seconds=300,
            offline_after_minutes=30,
            last_seen_at=now - timedelta(minutes=7),
        ),
        Device(
            organization_id=second_org.id,
            location_id=locations[4].id,
            device_code="CAFE-001",
            name="Cafeteria Display Probe",
            model="ESP32 + DS18B20",
            firmware_version="1.2.0",
            api_key_hash=demo_key_hash,
            status="online",
            alert_min_c=0,
            alert_max_c=5,
            reading_interval_seconds=120,
            offline_after_minutes=20,
            last_seen_at=now - timedelta(minutes=4),
        ),
    ]
    db.add_all(devices)
    db.flush()

    for device in devices:
        db.add(
            Sensor(
                device_id=device.id,
                sensor_code="temp-1",
                sensor_type="temperature",
                label="Primary probe",
                unit="°C",
                status="active",
                last_value=None,
                last_seen_at=device.last_seen_at,
            )
        )

    # Seven days of hourly telemetry with a deliberate excursion for risk demos.
    for device in devices:
        sensor = db.scalar(select(Sensor).where(Sensor.device_id == device.id))
        duration_hours = 167 if device.device_code != "FRIDGE-002" else 94
        for hour in range(duration_hours, -1, -1):
            recorded = (now - timedelta(hours=hour)).replace(
                minute=0, second=0, microsecond=0
            )
            if device.device_code == "FRIDGE-001":
                value = 3.8 + (0.35 if 8 <= recorded.hour <= 18 else 0.0)
                if 27 <= hour <= 29:
                    value = 8.6 + (hour % 2) * 0.4
            elif device.device_code == "FREEZER-001":
                value = -18.2 + (recorded.hour % 3) * 0.15
            elif device.device_code == "FRIDGE-002":
                value = 4.4 + (0.2 if recorded.hour in (12, 13) else 0.0)
            elif device.device_code == "DRY-001":
                value = 23.5 + (recorded.hour - 12) * 0.18
            else:
                value = 3.9 + (0.2 if recorded.hour in (11, 12, 13) else 0.0)
            reading = TemperatureReading(
                organization_id=device.organization_id,
                device_id=device.id,
                sensor_id=sensor.id if sensor else None,
                temperature_c=round(value, 2),
                recorded_at=recorded,
                received_at=recorded + timedelta(seconds=7),
                source="seed-demo",
                is_anomaly=(device.device_code == "FRIDGE-001" and 27 <= hour <= 29),
            )
            db.add(reading)
            if hour == 0:
                if sensor:
                    sensor.last_value = round(value, 2)
                    sensor.last_seen_at = recorded

    food_data = [
        (categories[0], locations[0], "Beef stew", "BS-2401", 8, "kg", 2, 1, "stored"),
        (
            categories[1],
            locations[0],
            "Chicken breast",
            "CH-2402",
            12,
            "kg",
            1,
            3,
            "stored",
        ),
        (
            categories[2],
            locations[0],
            "Fresh milk",
            "ML-2403",
            20,
            "litre",
            4,
            0,
            "stored",
        ),
        (categories[4], locations[0], "Tomatoes", "TM-2404", 15, "kg", 3, 2, "stored"),
        (
            categories[5],
            locations[2],
            "Frozen peas",
            "FP-2405",
            10,
            "kg",
            20,
            45,
            "stored",
        ),
        (
            categories[3],
            locations[0],
            "Fresh tilapia",
            "FS-2406",
            6,
            "kg",
            1,
            -1,
            "stored",
        ),
        (categories[7], locations[3], "Rice", "RC-2407", 50, "kg", 30, 180, "stored"),
        (
            categories[2],
            locations[0],
            "Yoghurt",
            "YG-2408",
            5,
            "litre",
            2,
            5,
            "consumed",
        ),
    ]
    food_items = []
    for (
        category,
        location,
        name,
        batch,
        qty,
        unit,
        stored_days_ago,
        expires_in_days,
        status,
    ) in food_data:
        item = FoodItem(
            organization_id=org.id,
            category_id=category.id,
            location_id=location.id,
            name=name,
            batch_code=batch,
            quantity=qty,
            unit=unit,
            stored_at=now - timedelta(days=stored_days_ago),
            expires_at=now + timedelta(days=expires_in_days),
            supplier="Verified supplier — demo",
            status=status,
            created_by=owner.id,
            notes="Demo record. Verify against the site SOP.",
        )
        db.add(item)
        food_items.append(item)
    db.flush()

    inspections = [
        Inspection(
            organization_id=org.id,
            location_id=locations[0].id,
            inspector_id=inspector.id,
            scheduled_for=now - timedelta(days=2),
            completed_at=now - timedelta(days=2, hours=1),
            status="completed",
            score=88,
            checklist=[
                {
                    "question": "Cold room temperature records available",
                    "answer": "pass",
                    "note": "",
                },
                {
                    "question": "Raw and ready-to-eat food separated",
                    "answer": "pass",
                    "note": "",
                },
                {
                    "question": "Door seals intact",
                    "answer": "fail",
                    "note": "Minor wear observed",
                },
                {
                    "question": "Handwashing station stocked",
                    "answer": "pass",
                    "note": "",
                },
            ],
            findings="Minor door-seal wear. No temperature excursion at the time of inspection.",
            recommendations="Replace the door seal and re-check within 7 days.",
        ),
        Inspection(
            organization_id=org.id,
            location_id=locations[1].id,
            inspector_id=inspector.id,
            scheduled_for=now + timedelta(days=3),
            status="scheduled",
            checklist=[],
            findings=None,
            recommendations=None,
        ),
        Inspection(
            organization_id=org.id,
            location_id=locations[3].id,
            inspector_id=inspector.id,
            scheduled_for=now - timedelta(days=6),
            completed_at=now - timedelta(days=6),
            status="completed",
            score=95,
            checklist=[
                {
                    "question": "Dry store clean and pest-free",
                    "answer": "pass",
                    "note": "",
                },
                {
                    "question": "Products labelled and rotated",
                    "answer": "pass",
                    "note": "",
                },
            ],
            findings="Good storage practice observed.",
            recommendations="Maintain monthly pest-control checks.",
        ),
    ]
    db.add_all(inspections)
    db.flush()

    alerts = [
        Alert(
            organization_id=org.id,
            device_id=devices[0].id,
            alert_type="temperature_high",
            severity="critical",
            title="Cold Room Probe A above safe configured range",
            message="Temperature reached 9.4 °C, above the configured 5.0 °C maximum. Verify with a calibrated thermometer and follow the approved SOP.",
            status="open",
            extra_data={"temperature_c": 9.4, "threshold_c": 5.0, "demo": True},
            created_at=now - timedelta(hours=2),
        ),
        Alert(
            organization_id=org.id,
            device_id=devices[2].id,
            alert_type="device_stale",
            severity="warning",
            title="No recent readings from Kitchen Fridge Probe",
            message="The device has not reported for more than 90 minutes. Check power, Wi-Fi and sensor connection.",
            status="acknowledged",
            acknowledged_by=staff.id,
            acknowledged_at=now - timedelta(minutes=40),
            extra_data={"demo": True},
            created_at=now - timedelta(minutes=90),
        ),
        Alert(
            organization_id=org.id,
            alert_type="food_expiry",
            severity="warning",
            title="Food record review: Chicken breast",
            message="Chicken breast expires in 1 day. Follow your stock rotation and disposal SOP.",
            status="open",
            extra_data={"food_item_id": food_items[1].id, "demo": True},
            created_at=now - timedelta(hours=8),
        ),
        Alert(
            organization_id=org.id,
            device_id=devices[1].id,
            alert_type="temperature_high",
            severity="warning",
            title="Freezer temperature briefly above target",
            message="A brief freezer excursion was recorded. Review the trend and inspect the door seal.",
            status="resolved",
            acknowledged_by=owner.id,
            acknowledged_at=now - timedelta(days=1),
            resolved_by=owner.id,
            resolved_at=now - timedelta(hours=20),
            resolution_notes="Door left open during stock delivery. Staff retrained and door alarm checked.",
            extra_data={"demo": True},
            created_at=now - timedelta(days=1, hours=2),
        ),
    ]
    db.add_all(alerts)
    db.flush()

    action = CorrectiveAction(
        organization_id=org.id,
        alert_id=alerts[0].id,
        assigned_to=staff.id,
        title="Verify cold-room product and repair door seal",
        description="Check product core temperature with a calibrated probe, move affected stock per SOP, and arrange door-seal maintenance.",
        priority="critical",
        status="in_progress",
        due_at=now + timedelta(hours=4),
        created_by=owner.id,
    )
    db.add(action)

    for alert in alerts:
        for user in (owner, inspector, staff):
            db.add(
                Notification(
                    organization_id=org.id,
                    user_id=user.id,
                    alert_id=alert.id,
                    channel="in_app",
                    title=alert.title,
                    message=alert.message,
                    is_read=alert.status == "resolved",
                )
            )

    db.add_all(
        [
            AuditLog(
                organization_id=org.id,
                user_id=owner.id,
                action="demo.seed",
                entity_type="organization",
                entity_id=str(org.id),
                details={"message": "Demonstration workspace created"},
            ),
            AuditLog(
                organization_id=org.id,
                user_id=inspector.id,
                action="inspection.completed",
                entity_type="inspection",
                entity_id=str(inspections[0].id),
                details={"score": 88},
            ),
            AuditLog(
                organization_id=org.id,
                user_id=staff.id,
                action="alert.acknowledged",
                entity_type="alert",
                entity_id=str(alerts[1].id),
                details={},
            ),
        ]
    )
    db.commit()
    logger.info(
        "Demo data seeded. Demo users: superadmin@foodsafe.co.tz, owner@majimaji.co.tz"
    )


def initialize_database(db: Session) -> None:
    ensure_roles(db)
    seed_demo_data(db)
