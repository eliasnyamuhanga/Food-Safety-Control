from tests.conftest import DEMO_PASSWORD


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] in {"ok", "healthy"}


def test_public_endpoints_are_open(client):
    stats = client.get("/api/public/stats")
    assert stats.status_code == 200
    assert "organizations" in stats.json()
    education = client.get("/api/public/education")
    assert education.status_code == 200
    payload = education.json()
    assert payload["topics"]
    assert payload["roles"]
    assert "disclaimer" in payload


def test_login_failure_and_success(client):
    bad = client.post(
        "/api/auth/login",
        json={"email": "owner@majimaji.co.tz", "password": "wrong-pass"},
    )
    assert bad.status_code == 401
    good = client.post(
        "/api/auth/login",
        json={"email": "owner@majimaji.co.tz", "password": DEMO_PASSWORD},
    )
    assert good.status_code == 200
    body = good.json()
    assert body["access_token"]
    assert body["user"]["role"]["slug"] == "business_owner"


def test_me_requires_token(client, owner_headers):
    assert client.get("/api/auth/me").status_code == 401
    response = client.get("/api/auth/me", headers=owner_headers)
    assert response.status_code == 200
    assert response.json()["email"] == "owner@majimaji.co.tz"


def test_register_creates_organization(client):
    response = client.post(
        "/api/auth/register",
        json={
            "organization_name": "Test Kitchen Ltd",
            "organization_type": "restaurant",
            "full_name": "Test Owner",
            "email": "test.owner@example.com",
            "password": "StrongPass123",
            "region": "Dar es Salaam",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["user"]["role"]["slug"] == "business_owner"
    assert body["user"]["organization"]["name"] == "Test Kitchen Ltd"


def test_duplicate_registration_rejected(client):
    response = client.post(
        "/api/auth/register",
        json={
            "organization_name": "Test Kitchen Ltd",
            "full_name": "Test Owner",
            "email": "test.owner@example.com",
            "password": "StrongPass123",
        },
    )
    assert response.status_code == 409
