from datetime import datetime, timedelta, timezone


def _create_device(client, headers, code: str, **overrides) -> dict:
    payload = {
        "device_code": code,
        "name": f"Test device {code}",
        "alert_max_c": 5,
        "alert_min_c": -5,
        "reading_interval_seconds": 60,
        **overrides,
    }
    response = client.post("/api/devices", headers=headers, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_device_registration_returns_key_once(client, owner_headers):
    created = _create_device(client, owner_headers, "TEST-DEV-1")
    assert created["device_key"]
    assert created["device"]["device_code"] == "TEST-DEV-1"
    assert created["device"]["sensors"][0]["sensor_code"] == "temp-1"


def test_duplicate_device_code_rejected(client, owner_headers):
    response = client.post(
        "/api/devices",
        headers=owner_headers,
        json={"device_code": "TEST-DEV-1", "name": "Duplicate"},
    )
    assert response.status_code == 409


def test_telemetry_ingest_idempotency_and_alert(client, owner_headers):
    created = _create_device(client, owner_headers, "TEST-DEV-2", alert_max_c=4)
    key = created["device_key"]
    recorded = (datetime.now(timezone.utc) - timedelta(minutes=1)).replace(
        microsecond=0
    )

    first = client.post(
        "/api/ingest/reading",
        headers={"X-Device-Key": key},
        json={
            "device_code": "TEST-DEV-2",
            "temperature_c": 10.5,
            "recorded_at": recorded.isoformat(),
            "firmware_version": "test-1.0",
        },
    )
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["accepted"] is True
    assert body["alert_created"] is True

    duplicate = client.post(
        "/api/ingest/reading",
        headers={"X-Device-Key": key},
        json={
            "device_code": "TEST-DEV-2",
            "temperature_c": 10.5,
            "recorded_at": recorded.isoformat(),
        },
    )
    assert duplicate.status_code == 200
    assert duplicate.json()["accepted"] is False
    assert duplicate.json()["duplicate"] is True

    bad_key = client.post(
        "/api/ingest/reading",
        headers={"X-Device-Key": "wrong-key"},
        json={"device_code": "TEST-DEV-2", "temperature_c": 2},
    )
    assert bad_key.status_code == 401

    readings = client.get(
        f"/api/devices/{created['device']['id']}/readings", headers=owner_headers
    )
    assert readings.status_code == 200
    assert any(row["temperature_c"] == 10.5 for row in readings.json())

    alerts = client.get("/api/alerts?severity=critical", headers=owner_headers)
    assert alerts.status_code == 200
    assert any(alert["device_id"] == created["device"]["id"] for alert in alerts.json())


def test_alert_acknowledge_and_resolve(client, owner_headers):
    alerts = client.get("/api/alerts", headers=owner_headers).json()
    assert alerts
    alert_id = alerts[0]["id"]
    acknowledged = client.post(
        f"/api/alerts/{alert_id}/acknowledge",
        headers=owner_headers,
        json={"note": "Checked cold room, door was left open."},
    )
    assert acknowledged.status_code == 200
    assert acknowledged.json()["status"] == "acknowledged"

    resolved = client.post(
        f"/api/alerts/{alert_id}/resolve",
        headers=owner_headers,
        json={"resolution_notes": "Door closed, temperature returned to range."},
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved"

    again = client.post(
        f"/api/alerts/{alert_id}/resolve",
        headers=owner_headers,
        json={"resolution_notes": "Duplicate resolve attempt."},
    )
    assert again.status_code == 409


def test_batch_ingest(client, owner_headers):
    created = _create_device(client, owner_headers, "TEST-DEV-3")
    key = created["device_key"]
    now = datetime.now(timezone.utc)
    readings = [
        {
            "device_code": "TEST-DEV-3",
            "temperature_c": 3.1 + index * 0.1,
            "recorded_at": (now - timedelta(minutes=10 - index))
            .replace(microsecond=0)
            .isoformat(),
        }
        for index in range(3)
    ]
    response = client.post(
        "/api/ingest/batch",
        headers={"X-Device-Key": key},
        json={"readings": readings},
    )
    assert response.status_code == 200, response.text
    assert response.json()["accepted"] == 3


def test_device_key_rotation_invalidates_old_key(client, owner_headers):
    created = _create_device(client, owner_headers, "TEST-DEV-4")
    old_key = created["device_key"]
    rotated = client.post(
        f"/api/devices/{created['device']['id']}/rotate-key", headers=owner_headers
    )
    assert rotated.status_code == 200
    new_key = rotated.json()["device_key"]
    assert new_key != old_key

    body = {"device_code": "TEST-DEV-4", "temperature_c": 2}
    assert (
        client.post(
            "/api/ingest/reading", headers={"X-Device-Key": old_key}, json=body
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/ingest/reading", headers={"X-Device-Key": new_key}, json=body
        ).status_code
        == 200
    )
