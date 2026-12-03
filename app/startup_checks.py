"""Production configuration checks that run at application startup."""

from __future__ import annotations

from app.config import Settings

_PLACEHOLDER_SECRETS = {
    "",
    "change-this-development-secret-key-before-production",
    "change-this-to-a-long-random-secret",
}
_PLACEHOLDER_DEVICE_KEYS = {
    "",
    "demo-device-key-change-me",
    "change-this-demo-device-key",
}


def production_warnings(settings: Settings) -> list[str]:
    """Return actionable warnings about unsafe production configuration."""
    if not settings.is_production:
        return []

    warnings: list[str] = []

    if settings.secret_key in _PLACEHOLDER_SECRETS or len(settings.secret_key) < 32:
        warnings.append(
            "SECRET_KEY is a placeholder or shorter than 32 characters. "
            "Generate one with: openssl rand -hex 48"
        )
    if settings.seed_demo_data:
        warnings.append(
            "SEED_DEMO_DATA is enabled in production. Set it to false and remove "
            "seeded demo accounts before a real pilot."
        )
    if settings.auto_create_tables:
        warnings.append(
            "AUTO_CREATE_TABLES is enabled in production. Use Alembic migrations "
            "(alembic upgrade head) instead."
        )
    if (
        settings.device_bootstrap_key in _PLACEHOLDER_DEVICE_KEYS
        or len(settings.device_bootstrap_key) < 24
    ):
        warnings.append(
            "DEVICE_BOOTSTRAP_KEY is a placeholder or shorter than 24 characters. "
            "Rotate demo device keys and register real devices with unique keys."
        )
    if any(origin == "*" for origin in settings.cors_origin_list):
        warnings.append(
            "CORS_ORIGINS contains '*'. List the exact HTTPS origin(s) that serve the app."
        )

    return warnings
