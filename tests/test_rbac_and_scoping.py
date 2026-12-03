def test_staff_cannot_manage_devices(client, staff_headers):
    response = client.post(
        "/api/devices",
        headers=staff_headers,
        json={"device_code": "STAFF-NO", "name": "Staff attempt"},
    )
    assert response.status_code == 403


def test_staff_cannot_list_users(client, staff_headers):
    assert client.get("/api/users", headers=staff_headers).status_code == 403


def test_owner_can_list_team_but_not_other_org_users(client, owner_headers):
    response = client.get("/api/users", headers=owner_headers)
    assert response.status_code == 200
    assert response.json()
    assert all(
        user["organization_id"] == response.json()[0]["organization_id"]
        for user in response.json()
    )


def test_cross_organization_device_access_denied(
    client, owner_headers, other_owner_headers
):
    devices = client.get("/api/devices", headers=owner_headers).json()
    assert devices, "seed data should include devices"
    response = client.get(
        f"/api/devices/{devices[0]['id']}", headers=other_owner_headers
    )
    assert response.status_code == 403


def test_only_super_admin_manages_organizations(
    client, owner_headers, superadmin_headers
):
    assert (
        client.post(
            "/api/organizations",
            headers=owner_headers,
            json={"name": "Not Allowed Ltd"},
        ).status_code
        == 403
    )
    created = client.post(
        "/api/organizations",
        headers=superadmin_headers,
        json={"name": "Super Created Ltd", "organization_type": "hotel"},
    )
    assert created.status_code == 201
    assert created.json()["slug"] == "super-created-ltd"
