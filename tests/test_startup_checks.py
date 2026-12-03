from app.config import Settings
from app.startup_checks import production_warnings


def _settings(**overrides) -> Settings:
    values = {
        "environment": "production",
        "secret_key": "a" * 64,
        "seed_demo_data": False,
        "auto_create_tables": False,
        "device_bootstrap_key": "b" * 32,
        "cors_origins": "https://foodsafe.example.co.tz",
    }
    values.update(overrides)
    return Settings(**values)


def test_production_configuration_is_clean_when_hardened():
    assert production_warnings(_settings()) == []


def test_production_warns_about_unsafe_defaults():
    warnings = production_warnings(
        _settings(
            secret_key="change-this-to-a-long-random-secret",
            seed_demo_data=True,
            auto_create_tables=True,
            device_bootstrap_key="demo-device-key-change-me",
            cors_origins="*",
        )
    )

    assert len(warnings) == 5
    assert any("SECRET_KEY" in warning for warning in warnings)
    assert any("SEED_DEMO_DATA" in warning for warning in warnings)
    assert any("AUTO_CREATE_TABLES" in warning for warning in warnings)
    assert any("DEVICE_BOOTSTRAP_KEY" in warning for warning in warnings)
    assert any("CORS_ORIGINS" in warning for warning in warnings)


def test_development_environment_has_no_production_warnings():
    assert (
        production_warnings(_settings(environment="development", seed_demo_data=True))
        == []
    )
