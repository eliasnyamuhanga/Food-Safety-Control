def test_analytics_overview_shape(client, owner_headers):
    response = client.get("/api/analytics/overview?days=7", headers=owner_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    for key in [
        "overall_risk_score",
        "overall_risk_level",
        "risk_summary",
        "device_risks",
        "trend",
        "failure_patterns",
        "recent_anomalies",
        "recommendations",
        "model",
        "disclaimer",
    ]:
        assert key in body
    assert body["overall_risk_level"] in {"low", "medium", "high", "critical"}
    assert (
        "does not" in body["disclaimer"].lower() or "not" in body["disclaimer"].lower()
    )


def test_risk_export_csv(client, owner_headers):
    response = client.get("/api/analytics/export/risk.csv", headers=owner_headers)
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    assert "risk_score" in response.text.splitlines()[0]


def test_dashboard_summary_shape(client, owner_headers):
    response = client.get("/api/dashboard/summary", headers=owner_headers)
    assert response.status_code == 200
    body = response.json()
    for key in [
        "kpis",
        "device_status",
        "devices",
        "recent_alerts",
        "temperature_trend",
        "expiring_food",
        "upcoming_inspections",
        "recent_activity",
    ]:
        assert key in body


def test_audit_log_and_export(client, owner_headers):
    response = client.get("/api/audit-logs?limit=50", headers=owner_headers)
    assert response.status_code == 200
    assert response.json()
    assert "user_name" in response.json()[0]

    export = client.get("/api/audit-logs/export.csv", headers=owner_headers)
    assert export.status_code == 200
    assert "text/csv" in export.headers["content-type"]
    assert export.text.splitlines()[0].startswith("id,created_at")


def test_notifications(client, owner_headers):
    listing = client.get("/api/notifications", headers=owner_headers)
    assert listing.status_code == 200
    count = client.get("/api/notifications/unread-count", headers=owner_headers)
    assert count.status_code == 200
    assert "unread" in count.json()
    read_all = client.post("/api/notifications/read-all", headers=owner_headers)
    assert read_all.status_code == 200


def test_audit_requires_admin(client, staff_headers):
    assert client.get("/api/audit-logs", headers=staff_headers).status_code == 403
