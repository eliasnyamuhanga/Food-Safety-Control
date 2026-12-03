# API examples

Base URL: `http://127.0.0.1:8015`. Interactive schema: `/docs` (Swagger) and
`/redoc`. All JSON except CSV downloads.

The examples below use `jq` to extract tokens and IDs; install it with
`sudo apt-get install -y jq` or copy values manually.

---

## 1. Log in

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8015/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@majimaji.co.tz","password":"FoodSafe2026!"}' \
  | jq -r '.access_token')

AUTH="Authorization: Bearer $TOKEN"
```

Check the current user:

```bash
curl -s http://127.0.0.1:8015/api/auth/me -H "$AUTH" | jq
```

## 2. Register a new business

```bash
curl -s -X POST http://127.0.0.1:8015/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{
    "organization_name": "Kilimanjaro Kitchen",
    "organization_type": "restaurant",
    "full_name": "Asha Juma",
    "email": "asha@kilimanjaro-kitchen.co.tz",
    "password": "StrongPass123",
    "region": "Kilimanjaro"
  }' | jq
```

## 3. Dashboard and devices

```bash
curl -s http://127.0.0.1:8015/api/dashboard/summary -H "$AUTH" | jq '.kpis'
curl -s http://127.0.0.1:8015/api/devices -H "$AUTH" | jq
```

Register a device (the key is returned once):

```bash
curl -s -X POST http://127.0.0.1:8015/api/devices \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{
    "device_code": "CHILLER-01",
    "name": "Main chiller probe",
    "alert_min_c": -2,
    "alert_max_c": 5,
    "reading_interval_seconds": 60,
    "offline_after_minutes": 15
  }' | jq
```

Rotate a key if it leaks:

```bash
curl -s -X POST http://127.0.0.1:8015/api/devices/1/rotate-key -H "$AUTH" | jq
```

## 4. Submit telemetry (device authentication)

```bash
curl -s -X POST http://127.0.0.1:8015/api/ingest/reading \
  -H 'Content-Type: application/json' \
  -H 'X-Device-Key: demo-device-key-change-me' \
  -H 'X-Device-Code: FRIDGE-001' \
  -d '{
    "device_code": "FRIDGE-001",
    "sensor_code": "temp-1",
    "temperature_c": 8.5,
    "firmware_version": "2.0.0"
  }' | jq
```

Batch flush (used by the offline firmware buffer):

```bash
curl -s -X POST http://127.0.0.1:8015/api/ingest/batch \
  -H 'Content-Type: application/json' \
  -H 'X-Device-Key: demo-device-key-change-me' \
  -H 'X-Device-Code: FRIDGE-001' \
  -d '{"readings":[
    {"device_code":"FRIDGE-001","temperature_c":4.1,"recorded_at":"2026-12-03T08:00:00Z"},
    {"device_code":"FRIDGE-001","temperature_c":4.3,"recorded_at":"2026-12-03T08:01:00Z"}
  ]}' | jq
```

Device heartbeat:

```bash
curl -s http://127.0.0.1:8015/api/ingest/device/status \
  -H 'X-Device-Key: demo-device-key-change-me' \
  -H 'X-Device-Code: FRIDGE-001' | jq
```

## 5. Readings, alerts and actions

```bash
curl -s "http://127.0.0.1:8015/api/readings?hours=24&limit=100" -H "$AUTH" | jq
curl -s "http://127.0.0.1:8015/api/alerts?status=open" -H "$AUTH" | jq
curl -s http://127.0.0.1:8015/api/alerts/stats -H "$AUTH" | jq
```

Acknowledge and resolve:

```bash
curl -s -X POST http://127.0.0.1:8015/api/alerts/1/acknowledge \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"note":"Checked door seal; monitor for 30 minutes."}' | jq

curl -s -X POST http://127.0.0.1:8015/api/alerts/1/resolve \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"resolution_notes":"Temperature returned to range; door seal adjusted."}' | jq
```

Create a corrective action manually:

```bash
curl -s -X POST http://127.0.0.1:8015/api/corrective-actions \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{
    "title": "Replace chiller door gasket",
    "description": "Gasket is torn and causing warm spots. Replace and verify.",
    "priority": "high",
    "due_at": "2026-12-10T12:00:00Z"
  }' | jq
```

## 6. Food inventory

```bash
curl -s http://127.0.0.1:8015/api/food-categories -H "$AUTH" | jq
curl -s "http://127.0.0.1:8015/api/food-items?expiring_days=3" -H "$AUTH" | jq

curl -s -X POST http://127.0.0.1:8015/api/food-items \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{
    "name": "Fresh milk 500ml",
    "category_id": 3,
    "quantity": 24,
    "unit": "piece",
    "batch_code": "MILK-2026-12",
    "expires_at": "2026-12-08T00:00:00Z",
    "supplier": "Tanzania Dairies"
  }' | jq
```

CSV export:

```bash
curl -s -OJ http://127.0.0.1:8015/api/food-items/export.csv -H "$AUTH"
```

## 7. Inspections

```bash
curl -s -X POST http://127.0.0.1:8015/api/inspections \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{
    "scheduled_for": "2026-12-05T09:00:00Z",
    "checklist": [
      {"question": "Cold storage within range", "answer": "na"},
      {"question": "Expiry records complete", "answer": "na"}
    ]
  }' | jq
```

Complete with findings (a failed item auto-creates a corrective action):

```bash
curl -s -X POST http://127.0.0.1:8015/api/inspections/1/complete \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{
    "checklist": [
      {"question":"Cold storage within range","answer":"pass"},
      {"question":"Expiry records complete","answer":"fail","note":"Two days missing"}
    ],
    "findings":"Expiry log gaps observed.",
    "recommendations":"Retrain staff and review daily checks."
  }' | jq
```

## 8. Analytics

```bash
curl -s "http://127.0.0.1:8015/api/analytics/overview?days=7" -H "$AUTH" | jq
curl -s "http://127.0.0.1:8015/api/analytics/device-risk?hours=168" -H "$AUTH" | jq
curl -s http://127.0.0.1:8015/api/analytics/model-info -H "$AUTH" | jq
curl -s -OJ "http://127.0.0.1:8015/api/analytics/export/risk.csv?hours=168" -H "$AUTH"
```

The `disclaimer` field is part of the contract. Risk indicators are not proof of
food safety.

## 9. Administration

Super Administrator only:

```bash
curl -s http://127.0.0.1:8015/api/organizations -H "$AUTH" | jq

curl -s -X POST http://127.0.0.1:8015/api/users \
  -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{
    "full_name": "New Inspector",
    "email": "inspector2@example.co.tz",
    "password": "StrongPass123",
    "role_slug": "food_safety_inspector",
    "organization_id": 1
  }' | jq
```

Audit trail and CSV:

```bash
curl -s "http://127.0.0.1:8015/api/audit-logs?limit=50" -H "$AUTH" | jq
curl -s -OJ http://127.0.0.1:8015/api/audit-logs/export.csv -H "$AUTH"
```

## 10. Health and public data

```bash
curl -s http://127.0.0.1:8015/api/health | jq
curl -s http://127.0.0.1:8015/api/public/stats | jq
curl -s http://127.0.0.1:8015/api/public/education | jq '.topics[0]'
```

## Common status codes

| Code | Meaning |
| --- | --- |
| `200` | Success |
| `201` | Created |
| `400` | Invalid reference or business rule |
| `401` | Missing/invalid token or device key |
| `403` | Role or tenant boundary denied |
| `404` | Record not found |
| `409` | Duplicate/invalid state transition |
| `422` | Validation error (details include field paths) |
| `429` | Rate limit exceeded |
