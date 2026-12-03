from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables / .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    project_name: str = "Food Safety Control"
    environment: str = "development"
    api_prefix: str = "/api"
    database_url: str = "sqlite:///./foodsafety.db"
    secret_key: str = "change-this-development-secret-key-before-production"
    access_token_expire_minutes: int = 480
    jwt_algorithm: str = "HS256"

    cors_origins: str = "http://localhost:5175,http://127.0.0.1:5175,http://localhost:8015,http://127.0.0.1:8015"
    auto_create_tables: bool = True
    seed_demo_data: bool = True
    demo_password: str = "FoodSafe2026!"
    device_bootstrap_key: str = "demo-device-key-change-me"
    require_device_bootstrap: bool = True
    rate_limit_per_minute: int = 360
    auth_rate_limit_per_minute: int = 20
    trust_proxy_headers: bool = False
    alert_dedupe_minutes: int = 15
    default_alert_max_c: float = 5.0
    default_offline_minutes: int = 15
    log_level: str = "INFO"

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip() for origin in self.cors_origins.split(",") if origin.strip()
        ]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
