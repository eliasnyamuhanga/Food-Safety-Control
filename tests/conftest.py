import os
import tempfile

import pytest

TEST_DB = os.path.join(tempfile.gettempdir(), "foodsafety_pytest.db")
if os.path.exists(TEST_DB):
    os.remove(TEST_DB)

os.environ.update(
    {
        "DATABASE_URL": f"sqlite:///{TEST_DB}",
        "ENVIRONMENT": "test",
        "AUTO_CREATE_TABLES": "true",
        "SEED_DEMO_DATA": "true",
        "DEMO_PASSWORD": "FoodSafe2026!",
        "DEVICE_BOOTSTRAP_KEY": "demo-device-key-change-me",
        "RATE_LIMIT_PER_MINUTE": "100000",
        "AUTH_RATE_LIMIT_PER_MINUTE": "100000",
        "TRUST_PROXY_HEADERS": "true",
        "SECRET_KEY": "test-secret-key-only-not-for-production",
    }
)

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

DEMO_PASSWORD = "FoodSafe2026!"


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


def login(client: TestClient, email: str, password: str = DEMO_PASSWORD) -> dict:
    response = client.post(
        "/api/auth/login", json={"email": email, "password": password}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture(scope="session")
def superadmin_headers(client):
    return login(client, "superadmin@foodsafe.co.tz")


@pytest.fixture(scope="session")
def owner_headers(client):
    return login(client, "owner@majimaji.co.tz")


@pytest.fixture(scope="session")
def inspector_headers(client):
    return login(client, "inspector@foodsafe.co.tz")


@pytest.fixture(scope="session")
def staff_headers(client):
    return login(client, "staff@majimaji.co.tz")


@pytest.fixture(scope="session")
def other_owner_headers(client):
    return login(client, "owner@mlimani.ac.tz")
