import uuid

from app.config import settings


def test_security_headers_on_api_and_spa(client):
    for path in ("/api/health", "/"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["x-frame-options"] == "DENY"
        assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"
        assert "frame-ancestors 'none'" in response.headers["content-security-policy"]

    api_response = client.get("/api/health")
    assert api_response.headers["cache-control"] == "no-store"


def test_unknown_api_path_is_json_not_spa(client):
    response = client.get("/api/does-not-exist")
    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")


def test_general_rate_limit_returns_429(client, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_per_minute", 2)
    client_ip = f"203.0.113.{uuid.uuid4().int % 200 + 1}"
    headers = {"X-Forwarded-For": client_ip}

    first = client.get("/api/version", headers=headers)
    second = client.get("/api/version", headers=headers)
    third = client.get("/api/version", headers=headers)

    assert first.status_code == 200
    assert second.status_code == 200
    assert third.status_code == 429
    assert "retry-after" in {key.lower() for key in third.headers}
    assert third.json()["retry_after_seconds"] >= 1


def test_auth_rate_limit_is_separate_and_stricter(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_rate_limit_per_minute", 1)
    client_ip = f"198.51.100.{uuid.uuid4().int % 200 + 1}"
    headers = {"X-Forwarded-For": client_ip}
    payload = {"email": "nobody@example.com", "password": "wrong-password"}

    first = client.post("/api/auth/login", headers=headers, json=payload)
    second = client.post("/api/auth/login", headers=headers, json=payload)

    assert first.status_code == 401
    assert second.status_code == 429
