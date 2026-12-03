from datetime import datetime, timedelta, timezone


def test_food_category_and_item_lifecycle(client, owner_headers):
    category = client.post(
        "/api/food-categories",
        headers=owner_headers,
        json={
            "name": "Test chilled dairy",
            "name_sw": "Maziwa baridi",
            "default_shelf_life_days": 7,
        },
    )
    assert category.status_code == 201, category.text
    category_id = category.json()["id"]

    expires = datetime.now(timezone.utc) + timedelta(days=2)
    item = client.post(
        "/api/food-items",
        headers=owner_headers,
        json={
            "name": "Test yogurt batch",
            "category_id": category_id,
            "quantity": 24,
            "unit": "piece",
            "batch_code": "TEST-BATCH-1",
            "expires_at": expires.isoformat(),
            "supplier": "Test Supplier",
        },
    )
    assert item.status_code == 201, item.text
    body = item.json()
    assert body["days_to_expiry"] in (1, 2)
    assert body["category_name"] == "Test chilled dairy"

    update = client.patch(
        f"/api/food-items/{body['id']}",
        headers=owner_headers,
        json={"quantity": 20, "status": "consumed"},
    )
    assert update.status_code == 200
    assert update.json()["quantity"] == 20
    assert update.json()["status"] == "consumed"

    listed = client.get("/api/food-items", headers=owner_headers)
    assert listed.status_code == 200
    assert any(row["id"] == body["id"] for row in listed.json())

    export = client.get("/api/food-items/export.csv", headers=owner_headers)
    assert export.status_code == 200
    assert "text/csv" in export.headers["content-type"]


def test_expired_food_is_flagged(client, owner_headers):
    stored = datetime.now(timezone.utc) - timedelta(days=5)
    expires = datetime.now(timezone.utc) - timedelta(days=1)
    item = client.post(
        "/api/food-items",
        headers=owner_headers,
        json={
            "name": "Test expired item",
            "quantity": 1,
            "unit": "kg",
            "stored_at": stored.isoformat(),
            "expires_at": expires.isoformat(),
        },
    )
    assert item.status_code == 201
    assert item.json()["days_to_expiry"] < 0
    alerts = client.get("/api/food-items?expiring_days=3", headers=owner_headers)
    assert alerts.status_code == 200


def test_inspection_completion_scores_and_creates_action(client, inspector_headers):
    scheduled = datetime.now(timezone.utc) + timedelta(days=1)
    created = client.post(
        "/api/inspections",
        headers=inspector_headers,
        json={
            "scheduled_for": scheduled.isoformat(),
            "checklist": [
                {"question": "Cold room within range", "answer": "na"},
                {"question": "Records complete", "answer": "na"},
            ],
        },
    )
    assert created.status_code == 201, created.text
    inspection_id = created.json()["id"]

    completed = client.post(
        f"/api/inspections/{inspection_id}/complete",
        headers=inspector_headers,
        json={
            "checklist": [
                {"question": "Cold room within range", "answer": "pass"},
                {
                    "question": "Records complete",
                    "answer": "fail",
                    "note": "Two days missing",
                },
            ],
            "findings": "Records were incomplete.",
            "recommendations": "Retrain staff on log completion.",
        },
    )
    assert completed.status_code == 200, completed.text
    body = completed.json()
    assert body["status"] == "completed"
    assert body["score"] == 50.0

    actions = client.get(
        f"/api/corrective-actions?inspection_id={inspection_id}",
        headers=inspector_headers,
    )
    assert actions.status_code == 200
    assert len(actions.json()) == 1
    assert "failed inspection" in actions.json()[0]["title"].lower()

    readonly = client.patch(
        f"/api/inspections/{inspection_id}",
        headers=inspector_headers,
        json={"findings": "Changed after completion"},
    )
    assert readonly.status_code == 409


def test_corrective_action_progresses(client, inspector_headers):
    actions = client.get("/api/corrective-actions", headers=inspector_headers).json()
    assert actions
    action_id = actions[0]["id"]
    response = client.patch(
        f"/api/corrective-actions/{action_id}",
        headers=inspector_headers,
        json={"status": "completed", "verification_notes": "Evidence reviewed."},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "completed"
