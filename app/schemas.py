from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)


class Schema(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)


# ---------------------------------------------------------------- authentication
class LoginIn(Schema):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RegisterIn(Schema):
    organization_name: str = Field(min_length=2, max_length=160)
    organization_type: str = Field(default="restaurant", max_length=40)
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=40)
    region: str | None = Field(default=None, max_length=80)
    district: str | None = Field(default=None, max_length=80)
    country: str = Field(default="Tanzania", max_length=80)

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError(
                "Password must contain at least one letter and one number."
            )
        return value


class RoleOut(Schema):
    id: int
    slug: str
    name: str


class OrganizationMini(Schema):
    id: int
    name: str
    organization_type: str


class UserOut(Schema):
    id: int
    email: EmailStr
    full_name: str
    phone: str | None
    is_active: bool
    organization_id: int | None
    organization: OrganizationMini | None = None
    role: RoleOut
    last_login_at: datetime | None
    created_at: datetime


class TokenOut(Schema):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class ChangePasswordIn(Schema):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError(
                "Password must contain at least one letter and one number."
            )
        return value


class ProfileUpdate(Schema):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    phone: str | None = Field(default=None, max_length=40)


# ---------------------------------------------------------------- organizations
class OrganizationOut(Schema):
    id: int
    name: str
    slug: str
    organization_type: str
    email: str | None
    phone: str | None
    country: str
    region: str | None
    district: str | None
    address: str | None
    timezone: str
    settings: dict[str, Any]
    is_active: bool
    created_at: datetime
    user_count: int = 0
    device_count: int = 0


class OrganizationCreate(Schema):
    name: str = Field(min_length=2, max_length=160)
    organization_type: str = "restaurant"
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)
    region: str | None = None
    district: str | None = None
    address: str | None = None
    country: str = "Tanzania"
    timezone: str = "Africa/Dar_es_Salaam"


class OrganizationUpdate(Schema):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    organization_type: str | None = None
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)
    region: str | None = None
    district: str | None = None
    address: str | None = None
    country: str | None = None
    timezone: str | None = None
    settings: dict[str, Any] | None = None
    is_active: bool | None = None


# ---------------------------------------------------------------- users
class UserCreate(Schema):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=8, max_length=128)
    role_slug: Literal["business_owner", "food_safety_inspector", "staff"]
    phone: str | None = Field(default=None, max_length=40)
    organization_id: int | None = None

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError(
                "Password must contain at least one letter and one number."
            )
        return value


class UserUpdate(Schema):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    phone: str | None = Field(default=None, max_length=40)
    role_slug: Literal["business_owner", "food_safety_inspector", "staff"] | None = None
    is_active: bool | None = None


class PasswordResetIn(Schema):
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError(
                "Password must contain at least one letter and one number."
            )
        return value


# ---------------------------------------------------------------- locations
class LocationCreate(Schema):
    name: str = Field(min_length=2, max_length=160)
    location_type: str = Field(default="other", max_length=40)
    address: str | None = Field(default=None, max_length=255)
    region: str | None = Field(default=None, max_length=80)
    description: str | None = None
    organization_id: int | None = None


class LocationUpdate(Schema):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    location_type: str | None = None
    address: str | None = None
    region: str | None = None
    description: str | None = None
    is_active: bool | None = None


class LocationOut(Schema):
    id: int
    organization_id: int
    name: str
    location_type: str
    address: str | None
    region: str | None
    description: str | None
    is_active: bool
    device_count: int = 0
    food_count: int = 0
    created_at: datetime


# ---------------------------------------------------------------- devices
class DeviceCreate(Schema):
    device_code: str = Field(min_length=2, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")
    name: str = Field(min_length=2, max_length=160)
    location_id: int | None = None
    model: str = Field(default="ESP32", max_length=80)
    firmware_version: str | None = Field(default=None, max_length=40)
    alert_min_c: float | None = Field(default=None, ge=-55, le=120)
    alert_max_c: float = Field(default=5, ge=-55, le=125)
    reading_interval_seconds: int = Field(default=60, ge=10, le=3600)
    offline_after_minutes: int = Field(default=15, ge=2, le=1440)
    organization_id: int | None = None

    @field_validator("device_code")
    @classmethod
    def upper_device_code(cls, value: str) -> str:
        return value.upper()

    @model_validator(mode="after")
    def thresholds(self) -> DeviceCreate:
        if self.alert_min_c is not None and self.alert_min_c >= self.alert_max_c:
            raise ValueError("Minimum alert temperature must be below maximum.")
        return self


class DeviceUpdate(Schema):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    location_id: int | None = None
    model: str | None = None
    firmware_version: str | None = None
    alert_min_c: float | None = Field(default=None, ge=-55, le=120)
    alert_max_c: float | None = Field(default=None, ge=-55, le=125)
    reading_interval_seconds: int | None = Field(default=None, ge=10, le=3600)
    offline_after_minutes: int | None = Field(default=None, ge=2, le=1440)
    is_active: bool | None = None


# ---------------------------------------------------------------- telemetry
class ReadingIngest(Schema):
    device_code: str = Field(min_length=2, max_length=80)
    sensor_code: str = Field(default="temp-1", min_length=1, max_length=80)
    temperature_c: float = Field(ge=-55, le=125)
    recorded_at: datetime | None = None
    firmware_version: str | None = Field(default=None, max_length=40)
    source: str = Field(default="sensor", max_length=30)


class ReadingBatchIn(Schema):
    readings: list[ReadingIngest] = Field(min_length=1, max_length=200)


class ReadingOut(Schema):
    id: int
    device_id: int
    device_code: str | None = None
    device_name: str | None = None
    sensor_id: int | None
    temperature_c: float
    recorded_at: datetime
    received_at: datetime
    is_anomaly: bool
    source: str


# ---------------------------------------------------------------- food
class FoodCategoryCreate(Schema):
    name: str = Field(min_length=2, max_length=120)
    name_sw: str | None = Field(default=None, max_length=120)
    description: str | None = None
    min_safe_temp_c: float | None = Field(default=None, ge=-55, le=125)
    max_safe_temp_c: float | None = Field(default=None, ge=-55, le=125)
    default_shelf_life_days: int | None = Field(default=None, ge=1, le=3650)


class FoodCategoryOut(Schema):
    id: int
    organization_id: int | None
    name: str
    name_sw: str | None
    description: str | None
    min_safe_temp_c: float | None
    max_safe_temp_c: float | None
    default_shelf_life_days: int | None


class FoodItemCreate(Schema):
    name: str = Field(min_length=2, max_length=160)
    category_id: int | None = None
    location_id: int | None = None
    batch_code: str | None = Field(default=None, max_length=80)
    quantity: float = Field(default=1, ge=0, le=1_000_000)
    unit: str = Field(default="kg", min_length=1, max_length=30)
    stored_at: datetime | None = None
    expires_at: datetime
    supplier: str | None = Field(default=None, max_length=160)
    status: Literal["stored", "consumed", "discarded", "expired"] = "stored"
    notes: str | None = None
    organization_id: int | None = None

    @model_validator(mode="after")
    def expiry_after_storage(self) -> FoodItemCreate:
        if self.stored_at and self.expires_at < self.stored_at:
            raise ValueError("Expiry date must be after the storage date.")
        return self


class FoodItemUpdate(Schema):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    category_id: int | None = None
    location_id: int | None = None
    batch_code: str | None = None
    quantity: float | None = Field(default=None, ge=0, le=1_000_000)
    unit: str | None = Field(default=None, min_length=1, max_length=30)
    stored_at: datetime | None = None
    expires_at: datetime | None = None
    supplier: str | None = None
    status: Literal["stored", "consumed", "discarded", "expired"] | None = None
    notes: str | None = None


class FoodItemOut(Schema):
    id: int
    organization_id: int
    name: str
    category_id: int | None
    category_name: str | None = None
    category_name_sw: str | None = None
    location_id: int | None
    location_name: str | None = None
    batch_code: str | None
    quantity: float
    unit: str
    stored_at: datetime
    expires_at: datetime
    supplier: str | None
    status: str
    notes: str | None
    days_to_expiry: int | None = None
    created_at: datetime


# ---------------------------------------------------------------- inspections
class ChecklistItem(Schema):
    question: str = Field(min_length=2, max_length=300)
    answer: Literal["pass", "fail", "na"] = "pass"
    note: str | None = Field(default=None, max_length=500)


class InspectionCreate(Schema):
    location_id: int | None = None
    scheduled_for: datetime
    inspector_id: int | None = None
    checklist: list[ChecklistItem] = Field(default_factory=list)
    findings: str | None = None
    recommendations: str | None = None
    organization_id: int | None = None


class InspectionUpdate(Schema):
    location_id: int | None = None
    scheduled_for: datetime | None = None
    inspector_id: int | None = None
    status: Literal["scheduled", "in_progress", "completed"] | None = None
    checklist: list[ChecklistItem] | None = None
    findings: str | None = None
    recommendations: str | None = None


class InspectionComplete(Schema):
    checklist: list[ChecklistItem] = Field(min_length=1)
    findings: str | None = None
    recommendations: str | None = None


class InspectionOut(Schema):
    id: int
    organization_id: int
    location_id: int | None
    location_name: str | None = None
    inspector_id: int | None
    inspector_name: str | None = None
    scheduled_for: datetime
    completed_at: datetime | None
    status: str
    score: float | None
    checklist: list[dict[str, Any]]
    findings: str | None
    recommendations: str | None
    created_at: datetime


# ---------------------------------------------------------------- alerts / actions
class AlertAcknowledge(Schema):
    note: str | None = Field(default=None, max_length=1000)


class AlertResolve(Schema):
    resolution_notes: str = Field(min_length=2, max_length=2000)


class CorrectiveActionCreate(Schema):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=2, max_length=4000)
    priority: Literal["low", "medium", "high", "critical"] = "medium"
    alert_id: int | None = None
    inspection_id: int | None = None
    assigned_to: int | None = None
    due_at: datetime | None = None
    organization_id: int | None = None


class CorrectiveActionUpdate(Schema):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, min_length=2, max_length=4000)
    priority: Literal["low", "medium", "high", "critical"] | None = None
    assigned_to: int | None = None
    status: Literal["open", "in_progress", "completed", "verified"] | None = None
    due_at: datetime | None = None
    verification_notes: str | None = None


class CorrectiveActionOut(Schema):
    id: int
    organization_id: int
    alert_id: int | None
    inspection_id: int | None
    assigned_to: int | None
    assignee_name: str | None = None
    title: str
    description: str
    priority: str
    status: str
    due_at: datetime | None
    completed_at: datetime | None
    verification_notes: str | None
    created_at: datetime
    updated_at: datetime


class AlertOut(Schema):
    id: int
    organization_id: int
    device_id: int | None
    device_name: str | None = None
    device_code: str | None = None
    alert_type: str
    severity: str
    title: str
    message: str
    status: str
    acknowledged_by: int | None
    acknowledged_at: datetime | None
    resolved_by: int | None
    resolved_at: datetime | None
    resolution_notes: str | None
    extra_data: dict[str, Any]
    created_at: datetime
    corrective_action_count: int = 0


class NotificationOut(Schema):
    id: int
    organization_id: int
    alert_id: int | None
    channel: str
    title: str
    message: str
    is_read: bool
    created_at: datetime
    read_at: datetime | None


class AuditLogOut(Schema):
    id: int
    organization_id: int | None
    user_id: int | None
    user_name: str | None = None
    action: str
    entity_type: str
    entity_id: str | None
    details: dict[str, Any]
    ip_address: str | None
    created_at: datetime


class MessageOut(Schema):
    message: str
    detail: str | None = None
