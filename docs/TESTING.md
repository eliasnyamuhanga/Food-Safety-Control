# Testing

## Automated suite

```bash
source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
pytest -q
```

The suite uses an isolated SQLite database (`/tmp/foodsafety_pytest.db`) with
demo seed data. It never touches `.env` data or PostgreSQL.

Current coverage (37 tests):

| File | What it proves |
| --- | --- |
| `tests/test_public_and_auth.py` | Health, public endpoints, login failure/success, `/me`, registration, duplicate email |
| `tests/test_rbac_and_scoping.py` | Staff restrictions, owner team scoping, cross-organization denial, super-admin-only organizations |
| `tests/test_telemetry_and_alerts.py` | Device registration/key-once, duplicate code, idempotent ingest, bad key, threshold alerts, acknowledge/resolve, batch ingest, key rotation |
| `tests/test_food_and_inspections.py` | Categories/items, expiry countdown, consumed status, CSV export, expired stock, scored inspection, auto corrective action, read-only completed inspections |
| `tests/test_analytics_audit.py` | Analytics contract, risk CSV, dashboard contract, audit list/export, notifications, audit RBAC |
| `tests/test_security_controls.py` | Security headers/CSP, API 404 does not leak SPA, general and auth rate limiting |
| `tests/test_startup_checks.py` | Production warnings for placeholder secrets, demo data, auto-create tables, demo device keys and wildcard CORS |

## Manual smoke test

The easiest setup is `./start.sh` from the repository root. The equivalent
manual commands are:

```bash
# Terminal 1
export DATABASE_URL=sqlite:///./foodsafety.db
export AUTO_CREATE_TABLES=true
export SEED_DEMO_DATA=true
uvicorn app.main:app --host 127.0.0.1 --port 8015

# Terminal 2
curl -fsS http://127.0.0.1:8015/api/health | python3 -m json.tool
TOKEN=$(curl -s -X POST http://127.0.0.1:8015/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"superadmin@foodsafe.co.tz","password":"FoodSafe2026!"}' | jq -r .access_token)
curl -fsS http://127.0.0.1:8015/api/dashboard/summary -H "Authorization: Bearer $TOKEN" | jq '.kpis'
curl -fsS http://127.0.0.1:8015/ | head -5        # SPA index
curl -fsS http://127.0.0.1:8015/docs | head -5   # Swagger
```

## Frontend build check

```bash
cd frontend
npm ci
npm run build
```

The build must produce `frontend/dist/index.html` and hashed assets with no
Tailwind/PostCSS errors.

## Linting

```bash
ruff check app tests
ruff format --check app tests
```

## Database migration check

```bash
rm -f /tmp/migration-check.db
DATABASE_URL=sqlite:////tmp/migration-check.db AUTO_CREATE_TABLES=false \
  alembic upgrade head
DATABASE_URL=sqlite:////tmp/migration-check.db AUTO_CREATE_TABLES=false \
  alembic downgrade base
```

For PostgreSQL, run the same commands against a disposable database.

## Docker health check

```bash
docker compose up --build -d
sleep 20
docker compose ps
curl -fsS http://127.0.0.1:8015/api/health
docker compose exec app alembic current
```

`app` and `db` should both be `healthy`.

## What is not tested automatically

- Real DS18B20 hardware accuracy, wiring or calibration.
- ESP32 firmware compilation (use Arduino IDE/PlatformIO in CI).
- HTTPS termination and external firewall configuration.
- Email/SMS/WhatsApp delivery (in-app notifications and logging adapters are used).
- Browser visual regression and accessibility audits.

Add these before a supervised production pilot.
