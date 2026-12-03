# Food Safety Control

A production-structured food-safety monitoring platform for restaurants, hotels,
cafeterias, food vendors and public-health pilots. It combines authenticated
temperature telemetry, food inventory and expiry tracking, inspections,
corrective actions, explainable risk indicators, notifications, audit logs and
bilingual public education.

> **Safety limitation (read first).** This platform measures storage
> temperature and records human workflows. It **cannot detect bacteria, toxins,
> chemicals, spoilage or pathogens**, and it does **not** certify food as safe.
> Temperature readings are decision support only. Follow approved food-safety
> procedures and local regulations, and have thresholds reviewed by a qualified
> food-safety professional.

---

## What is included

| Area | Capability |
| --- | --- |
| Monitoring | ESP32/DS18B20 telemetry, idempotent ingestion, per-device keys, offline buffering firmware |
| Dashboard | Role-scoped KPIs, device health, live trend, expiring food, upcoming inspections |
| Alerts | Threshold, anomaly, stale-device, expiry and inspection alerts; acknowledge and resolve |
| Food safety | Inventory, batches, categories, expiry countdown, inspections with scored checklists |
| Corrective actions | Auto-created from failed inspections; priority, assignment, verification |
| AI analytics | Explainable risk score from temperature exceedance, trends, anomalies, staleness, alert history |
| Administration | Organizations, users, RBAC, device key rotation, audit trail, CSV exports |
| Public | Food-safety education in English and Kiswahili, pilot metrics |
| Operations | Docker Compose, Alembic migrations, health checks, tests, security headers, rate limiting |

### Roles

| Role | Scope |
| --- | --- |
| Super Administrator | All organizations, users, devices and platform reporting |
| Business Owner | Own organization's devices, people, food records and reports |
| Food Safety Inspector | Inspections, findings, corrective actions, risk review |
| Staff Member | Monitor devices, view alerts, record assigned actions |
| Public User | Public education and pilot metrics only |

---

## Technology

- **Backend:** Python 3.14, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic
- **Database:** PostgreSQL 16 (SQLite is supported for local tests)
- **Frontend:** React 18, Vite 5, Tailwind CSS 3, Lucide React, Recharts
- **AI/analytics:** NumPy, Pandas, scikit-learn (lazy-loaded)
- **Firmware:** ESP32, DS18B20, Arduino C++ (HTTP/HTTPS, NVS offline buffer)
- **Deployment:** multi-stage Docker image, Docker Compose, production port **8015**

---

## Repository layout

```text
Food_Safety_Control_Standalone/
├── app/
│   ├── main.py                 # FastAPI app, middleware, SPA serving
│   ├── config.py               # Environment settings
│   ├── database.py             # Engine/session
│   ├── models.py               # SQLAlchemy schema (source of truth)
│   ├── schemas.py              # Pydantic contracts
│   ├── security.py             # JWT, bcrypt, device key hashing
│   ├── deps.py                 # Auth and tenant scoping
│   ├── middleware.py           # Rate limiting, headers, body-size guard
│   ├── seed.py                 # Roles + optional demo data
│   ├── routers/                # REST endpoints by domain
│   └── services/               # Telemetry, alerts, AI, audit, serializers
├── frontend/
│   ├── src/pages/              # Landing, auth, dashboard, monitoring, food, ...
│   ├── src/components/         # Shell, charts, forms, modals, guards
│   ├── src/lib/i18n.jsx        # English/Kiswahili strings
│   └── vite.config.js          # Dev server on 5175, proxy to 8015
├── firmware/esp32_ds18b20/     # Secure, buffering ESP32 firmware
├── migrations/                 # Alembic environment + initial migration
├── tests/                      # Pytest suite
├── docs/                       # Architecture, database, API, security, deployment
├── start.sh                    # One-command local launcher (SQLite + demo data)
├── Makefile                    # Short commands for start/test/build/docker
├── Dockerfile
├── docker-compose.yml
├── alembic.ini
├── requirements.txt
└── .env.example
```

---

## Quick start (no Docker, port 8015)

The fastest way to try the complete app on a laptop. It creates a Python
virtualenv, installs dependencies if needed, builds the React app, uses a local
SQLite database, seeds demo data and starts everything on one port.

**Requirements:** Python 3.12+ (3.14 tested) and Node.js 20+ (Node is only
needed for the first frontend build). No PostgreSQL or Docker required.

```bash
./start.sh
```

Open <http://127.0.0.1:8015> and sign in with
`owner@majimaji.co.tz` / `FoodSafe2026!`.

Useful launcher options:

```bash
./start.sh --reset     # recreate the local demo database
./start.sh --reload    # auto-reload while editing the API
./start.sh --build     # force a fresh frontend build
./start.sh --no-build  # start without building the frontend
./start.sh --port 9000 # use another port
```

`make start`, `make test`, `make build` and `make docker-up` provide the same
workflows as short commands. See `make help`.

**This path is for evaluation only.** It uses SQLite and seeded demo accounts.
For a real pilot, use the Docker/PostgreSQL deployment below and disable demo
data.

---

## Quick start (Docker, port 8015)

```bash
cp .env.example .env
# Edit .env: set POSTGRES_PASSWORD, DATABASE_URL password and SECRET_KEY.
openssl rand -hex 48        # paste into SECRET_KEY

docker compose up --build -d
docker compose ps
```

Open:

- Application: <http://127.0.0.1:8015>
- API docs: <http://127.0.0.1:8015/docs>
- Health: <http://127.0.0.1:8015/api/health>

The app container listens on internal port **8000**; Compose publishes **8015**.
PostgreSQL is **not** published to the host.

Apply migrations in an existing deployment:

```bash
docker compose exec app alembic upgrade head
```

Stop or reset:

```bash
docker compose down            # keep data
docker compose down -v         # delete database volume
```

---

## Demo accounts

Demo data is seeded when `SEED_DEMO_DATA=true`. The password is
`DEMO_PASSWORD` from `.env` (default `FoodSafe2026!`). Change it before any real
pilot.

| Email | Role |
| --- | --- |
| `superadmin@foodsafe.co.tz` | Super Administrator |
| `owner@majimaji.co.tz` | Business Owner, Majimaji Restaurant & Hotel |
| `inspector@foodsafe.co.tz` | Food Safety Inspector |
| `staff@majimaji.co.tz` | Staff Member |
| `owner@mlimani.ac.tz` | Business Owner, Mlimani University Cafeteria |

Demo devices: `FRIDGE-001`, `FREEZER-001`, `FRIDGE-002`, `DRY-001`, `CAFE-001`.
All demo devices authenticate with `DEVICE_BOOTSTRAP_KEY`
(default `demo-device-key-change-me`). **Register real devices and use their
one-time keys instead.**

---

## Local development

### Backend

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt

# Option A: PostgreSQL (set DATABASE_URL in .env)
alembic upgrade head

# Option B: SQLite for a quick local run
export DATABASE_URL=sqlite:///./foodsafety.db
export AUTO_CREATE_TABLES=true
export SEED_DEMO_DATA=true

uvicorn app.main:app --host 127.0.0.1 --port 8015 --reload
```

### Frontend

```bash
cd frontend
npm ci
npm run dev        # http://127.0.0.1:5175, proxies /api to port 8015
```

### Production-like single service

```bash
cd frontend && npm run build && cd ..
uvicorn app.main:app --host 0.0.0.0 --port 8015
```

FastAPI serves `frontend/dist` with SPA fallback. API routes remain under `/api`.

---

## Device onboarding and telemetry

1. Sign in as Business Owner or Super Administrator.
2. Open **Devices → Register device**.
3. Copy the device key shown **once**. Only its SHA-256 hash is stored.
4. Configure the firmware constants (`SERVER_BASE_URL`, `DEVICE_CODE`,
   `DEVICE_KEY`, Wi-Fi credentials).
5. Flash the ESP32. It sends one authenticated reading per minute and buffers up
   to 120 readings in NVS when offline.

Test without hardware:

```bash
curl -X POST http://127.0.0.1:8015/api/ingest/reading \
  -H 'Content-Type: application/json' \
  -H 'X-Device-Key: demo-device-key-change-me' \
  -H 'X-Device-Code: FRIDGE-001' \
  -d '{"device_code":"FRIDGE-001","temperature_c":8.5,"sensor_code":"temp-1"}'
```

The same `device_code` + `recorded_at` is stored only once, so retries are safe.
A temperature above the device maximum creates a threshold alert. Alerts are
indicators, not proof that food is unsafe.

See [`docs/API_EXAMPLES.md`](docs/API_EXAMPLES.md) for the full workflow.

---

## Tests and quality checks

```bash
source .venv/bin/activate
pytest -q
ruff check app tests
cd frontend && npm run build

# or, with the Makefile:
make check
make build
```

The test suite covers authentication, RBAC, tenant isolation, telemetry
idempotency, alerts, food inventory, inspections, corrective actions, analytics,
exports and notifications. It uses an isolated SQLite database.

See [`docs/TESTING.md`](docs/TESTING.md).

---

## Configuration

Key environment variables (full list in `.env.example`):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLAlchemy URL; PostgreSQL in production |
| `SECRET_KEY` | JWT signing secret; use 48+ random bytes |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime (default 480) |
| `SEED_DEMO_DATA` | Seed demo orgs/users/devices (disable in production) |
| `DEMO_PASSWORD` | Password for seeded demo accounts |
| `DEVICE_BOOTSTRAP_KEY` | Key for seeded demo devices only |
| `AUTO_CREATE_TABLES` | Create tables automatically (dev/test only) |
| `CORS_ORIGINS` | Comma-separated allowed origins |
| `RATE_LIMIT_PER_MINUTE` | General per-IP request limit |
| `AUTH_RATE_LIMIT_PER_MINUTE` | Login/register per-IP limit |
| `TRUST_PROXY_HEADERS` | Honor `X-Forwarded-*` only behind a trusted proxy |
| `DEFAULT_ALERT_MAX_C` | Default device maximum temperature |
| `DEFAULT_OFFLINE_MINUTES` | Minutes before a device is considered stale |

When `ENVIRONMENT=production`, the API logs a `SECURITY:` warning at startup if
it detects placeholder secrets, demo seeding, `AUTO_CREATE_TABLES=true`, a
placeholder device bootstrap key or wildcard CORS. Check `docker compose logs app`
after deployment and resolve every warning.

Never expose `SECRET_KEY`, `DEVICE_BOOTSTRAP_KEY`, database passwords or device
keys in frontend code. The frontend contains no secrets.

---

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — system design and consent boundaries
- [`docs/DATABASE.md`](docs/DATABASE.md) — schema and relationships
- [`docs/API_EXAMPLES.md`](docs/API_EXAMPLES.md) — end-to-end curl workflows
- [`docs/INSTALLATION.md`](docs/INSTALLATION.md) — Ubuntu local and Docker setup
- [`docs/TESTING.md`](docs/TESTING.md) — test strategy and commands
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — production deployment, HTTPS, backups
- [`docs/SECURITY.md`](docs/SECURITY.md) — threat model and hardening checklist
- [`docs/PILOT_CHECKLIST.md`](docs/PILOT_CHECKLIST.md) — pre-pilot verification

---

## License and disclaimer

Proprietary pilot software. Monitoring equipment and software records do not
replace laboratory testing, regulatory inspection, trained judgement or approved
food-safety management systems.
