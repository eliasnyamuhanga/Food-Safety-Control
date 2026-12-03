def test_owner_can_reset_team_password(client, owner_headers, staff_headers):
    created = client.post(
        "/api/users",
        headers=owner_headers,
        json={
            "full_name": "Password Reset Target",
            "email": "password.reset.target@example.com",
            "password": "InitialPass123",
            "role_slug": "staff",
        },
    )
    assert created.status_code == 201, created.text
    user_id = created.json()["id"]

    forbidden = client.post(
        f"/api/users/{user_id}/reset-password",
        headers=staff_headers,
        json={"new_password": "BlockedPass123"},
    )
    assert forbidden.status_code == 403

    reset = client.post(
        f"/api/users/{user_id}/reset-password",
        headers=owner_headers,
        json={"new_password": "UpdatedPass123"},
    )
    assert reset.status_code == 200, reset.text

    login = client.post(
        "/api/auth/login",
        json={
            "email": "password.reset.target@example.com",
            "password": "UpdatedPass123",
        },
    )
    assert login.status_code == 200

    client.delete(f"/api/users/{user_id}", headers=owner_headers)


def test_admin_cannot_reset_own_password_via_admin_endpoint(client, owner_headers):
    me = client.get("/api/auth/me", headers=owner_headers).json()
    response = client.post(
        f"/api/users/{me['id']}/reset-password",
        headers=owner_headers,
        json={"new_password": "SelfReset123"},
    )
    assert response.status_code == 400


def test_storage_location_workflow(client, owner_headers, staff_headers):
    payload = {
        "name": "Test Cold Room",
        "location_type": "cold_room",
        "region": "Dar es Salaam",
        "description": "Created by the automated test suite.",
    }
    created = client.post("/api/locations", headers=owner_headers, json=payload)
    assert created.status_code == 201, created.text
    location = created.json()
    assert location["name"] == "Test Cold Room"
    assert location["device_count"] == 0

    duplicate = client.post("/api/locations", headers=owner_headers, json=payload)
    assert duplicate.status_code == 409

    forbidden = client.post("/api/locations", headers=staff_headers, json=payload)
    assert forbidden.status_code == 403

    updated = client.patch(
        f"/api/locations/{location['id']}",
        headers=owner_headers,
        json={"name": "Test Warm Room"},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Test Warm Room"

    listed = client.get("/api/locations", headers=owner_headers)
    assert listed.status_code == 200
    assert any(row["id"] == location["id"] for row in listed.json())

    removed = client.delete(f"/api/locations/{location['id']}", headers=owner_headers)
    assert removed.status_code == 200
