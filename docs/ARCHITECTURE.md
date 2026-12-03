# FOOD SAFETY CONTROL — System Architecture

> Smart food monitoring, risk detection and prevention platform for Tanzania and Africa.
>
> **Safety boundary:** the platform monitors equipment and storage conditions. It does not detect bacteria, toxins, chemical contamination or spoilage, and it never certifies food as safe or unsafe. Every alert and AI risk indicator requires human verification using approved food-safety procedures.

## 1. Architecture at a glance

```
                           ┌──────────────────────────────────────────────┐
                           │              Browser / PWA UI                │
                           │ React 18 · Vite · Tailwind · Recharts        │
                           │ English / Kiswahili · mobile-first           │
                           └───────────────────────┬──────────────────────┘
                                                   │ HTTPS / JSON / JWT
                                                   ▼
┌──────────────┐   HTTPS + device key   ┌──────────────────────────────────┐
│ ESP32 +      │───────────────────────▶│          FastAPI API             │
│ DS18B20      │  POST /api/ingest/...  │ JWT auth · RBAC · validation     │
│ sensors      │◀───────────────────────│ rate limits · audit logs         │
└──────────────┘      JSON responses    │                                  │
                                        │  ┌────────────┐  ┌─────────────┐ │
                                        │  │ Alert svc  │  │ AI risk svc │ │
                                        │  │ stale/temp │  │ NumPy/Pandas│ │
                                        │  └────────────┘  │ scikit-learn│ │
                                        │                  └─────────────┘ │
                                        └───────────────┬──────────────────┘
                                                        │ SQLAlchemy
                                                        ▼
                                        ┌──────────────────────────────────┐
                                        │     PostgreSQL 16 (private)      │
                                        │ normalized schema · indexes      │
                                        │ constraints · audit history      │
                                        └──────────────────────────────────┘
```

The application is a **single deployable service** in production: FastAPI serves the compiled React SPA, the REST API and the API documentation. PostgreSQL is only reachable on the private Compose network. A development workflow runs Vite separately on port **5175** and proxies to the API on port **8015**.

### Why this shape

- **Simple to operate** for a Tanzanian pilot: one application container, one database container.
- **Independently scalable later:** the API, workers and database can be split without changing the frontend contract.
- **Low-bandwidth friendly:** compact JSON, polling intervals, no web fonts or external image CDNs, responsive screens.
- **Auditable:** every privileged mutation is recorded in `audit_logs`; alerts preserve acknowledgement and resolution history.

## 2. Runtime components

| Layer | Technology | Responsibility |
|---|---|---|
| Presentation | React 18, Vite, Tailwind CSS, Lucide React, Recharts | Landing page, dashboards, forms, charts, bilingual UX |
| API | Python 3.14, FastAPI, Pydantic v2 | REST endpoints, validation, OpenAPI docs |
| Auth | JWT (HS256), bcrypt, role checks | Authentication, RBAC, scoped data access |
| Domain services | SQLAlchemy 2, service modules | Alerts, AI risk scoring, audit, notifications |
| Database | PostgreSQL 16 | Durable relational data, history and constraints |
| IoT edge | ESP32, DS18B20, OneWire, DallasTemperature | Temperature sampling and authenticated HTTP delivery |
| Analytics | NumPy, Pandas, scikit-learn | Anomaly detection, exposure indicators, explainable risk scoring |
| Deployment | Docker / Podman Compose, Ubuntu Linux | Reproducible local and cloud deployment |

## 3. Request flows

### 3.1 Sensor reading ingestion

1. ESP32 reads a DS18B20 probe and computes a timestamped measurement.
2. It sends `POST /api/ingest/reading` with `X-Device-Key` and `X-Device-Code` (key may also be carried in the JSON body for compatibility).
3. The API hashes the presented key and compares it with the device's stored SHA-256 hash. Bootstrap keys are accepted only when explicitly enabled.
4. Pydantic validates ranges (`-55…125 °C`) and timestamps.
5. The reading is inserted idempotently (device + recorded timestamp is unique).
6. Sensor and device `last_seen_at`/status are updated.
7. The alert service checks high/low thresholds, stale heartbeat logic, and recent statistical anomalies. Alerts are deduplicated within a configurable cooldown window.
8. In-app notifications are fanned out to organization users. Email adapter logging is included; SMS/WhatsApp adapters are clearly marked future work.
9. An audit record is written for the device event.
10. Response returns `accepted`, `alert_created`, the reading ID and a human-readable status.

### 3.2 Operator acknowledgement and corrective action

1. A staff member opens **Alerts**, acknowledges the alert and optionally adds a corrective action.
2. The API checks organization scope and role permission.
3. Status moves `open → acknowledged → resolved`; `acknowledged_by`, `resolved_by`, notes and timestamps are stored.
4. Corrective actions track owner, priority, due date, completion and verification.
5. All transitions are written to the audit log.

### 3.3 Risk analysis

1. `/api/analytics/overview` fetches historical readings scoped to the organization.
2. Per-device metrics are calculated: threshold exceedance, estimated degree-hours, positive trend, stale status, statistical anomalies and recurring alert frequency.
3. scikit-learn Isolation Forest is used when enough observations exist; a z-score fallback handles small datasets.
4. A transparent weighted score (0–100) and factor contributions are returned.
5. The UI labels the result as a **risk indicator**, never a food-safety verdict. Recommendations prompt physical checks, calibration and SOP review.

## 4. Role-based access control

| Capability | Super Administrator | Business Owner | Food Safety Inspector | Staff | Public |
|---|:---:|:---:|:---:|:---:|:---:|
| Platform organizations | full | own | – | – | – |
| Users & roles | full | own org | – | – | – |
| Devices & sensors | full | own org | view | view | – |
| Temperature monitoring | full | own org | own org | own org | – |
| Alerts acknowledge/resolve | full | own org | own org | own org | – |
| Food inventory | full | own org | view | view | – |
| Inspections | full | own org | own org | view | – |
| Corrective actions | full | own org | own org | assigned/own org | – |
| AI analytics & reports | full | own org | own org | view | – |
| Audit logs | full | own org | – | – | – |
| Food-safety education | ✓ | ✓ | ✓ | ✓ | ✓ |

Roles are stored in the `roles` table with stable slugs. Authorization is enforced server-side; the frontend only hides unavailable controls.

## 5. Data model summary

Detailed columns and relationships are in [DATABASE.md](DATABASE.md). Fourteen normalized domain tables plus a roles lookup:

- **Tenancy:** `organizations`, `users`, `roles`
- **Assets:** `storage_locations`, `devices`, `sensors`
- **Telemetry:** `temperature_readings`
- **Food operations:** `food_categories`, `food_items`, `inspections`, `corrective_actions`
- **Safety workflow:** `alerts`, `notifications`, `audit_logs`

Relationship highlights:

- An organization owns users, locations, devices, food, inspections, alerts and audit logs.
- A storage location contains devices and food items.
- A device has many sensors and many readings.
- Readings are immutable; correction is handled by adding a new reading and an audit note.
- Alerts can spawn corrective actions; inspections can spawn corrective actions.
- Foreign keys use restrictive/soft-delete strategies so historical evidence is not silently destroyed.

## 6. Deployment topology

### Local / pilot

```
Ubuntu host
  ├── port 8015 ── foodsafety-app container (FastAPI + built SPA)
  └── private ──── foodsafety-db container (PostgreSQL, no host port)
```

Port **8015** is deliberately dedicated to this project. PostgreSQL is not published to the host, avoiding conflicts with an existing local PostgreSQL on 5432.

### Cloud

- TLS terminated by a reverse proxy (Caddy, Nginx or cloud load balancer).
- Application container(s) behind the proxy; `/api/health` used for health checks.
- Managed PostgreSQL with daily backups and restricted security groups.
- Secrets injected by the platform secret manager, never baked into images.
- Background job scheduler recommended for stale-device and expiry scans in multi-instance deployments.
- Centralized logs/metrics (Loki/Grafana, CloudWatch or equivalent) and alerting on API health.

## 7. Security design

- JWT access tokens signed with a server-only secret; short-lived compared with sessions, configurable expiry.
- bcrypt password hashing with per-password salts; password never returned by any endpoint.
- Per-device SHA-256 API-key hashes; generated key shown once at registration/rotation.
- Strict Pydantic validation and query bounds on list endpoints.
- Organization scoping in every data query, plus role guards on every mutation.
- In-memory sliding-window rate limiting for auth, ingestion and general API traffic. For horizontal scaling, replace with Redis-backed limiting (documented).
- Security headers on all responses; CORS is allow-listed.
- Audit logs capture actor, action, entity, organization, IP and structured details.
- Secrets only in environment variables; `.env` is excluded from version control and ZIP source distribution.
- HTTPS mandatory in production; firmware supports TLS in the production configuration.
- The demo seed can be disabled with `SEED_DEMO_DATA=false`; bootstrap credentials must be rotated.

### Known security boundaries

- Temperature devices authenticate with a shared secret per device, not hardware attestation. Physical tamper protection, secure provisioning and certificate-based identity are required before high-assurance deployment.
- In-memory rate limiting is per-process. A multi-worker deployment needs Redis or gateway-level limiting.
- Email delivery currently uses the logging adapter; production requires a transactional email provider.
- The AI module is decision support only. It has not been clinically or regulatorily validated.

## 8. AI design and guardrails

**Inputs:** time-series temperature, device heartbeat, threshold configuration and historical alert frequency.

**Methods:**
- Rolling statistical anomaly detection (median/MAD and z-score) for small series.
- Isolation Forest for longer series (minimum sample threshold).
- Threshold-exceedance duration and approximate degree-hours.
- Linear trend indicator over the recent window.
- Recurring-alert frequency as an equipment-reliability signal.

**Outputs:** score 0–100, categorical level, factor contributions, recommended investigation steps, and a clear disclaimer. **The model does not classify food as safe or unsafe and does not detect pathogens, toxins or spoilage.** Thresholds and responses must be reviewed by a qualified food-safety professional and aligned with local regulation and the site's approved SOP.

## 9. Scalability path

1. **Pilot:** single API container, PostgreSQL, polling dashboard.
2. **Growth:** Redis for rate limits/caching, Celery/ARQ workers for alerts and reports, TimescaleDB extension for readings, object storage for inspection evidence.
3. **Multi-country:** row-level tenancy already present; add data-residency configuration, localization packs, SMS/WhatsApp channels and regulator read-only portals.
4. **Edge resilience:** firmware offline ring buffer; gateway MQTT support; signed firmware updates.

## 10. Phase delivery map

| Phase | Delivered in this repository |
|---|---|
| 1 Foundation | Architecture, PostgreSQL models, Alembic migration, JWT auth, RBAC, React shell, landing, dashboard |
| 2 IoT monitoring | ESP32 firmware, ingestion API, device keys, live charts, stale/threshold alerts, demo simulator |
| 3 Food management | Locations, categories, food inventory, expiry tracking, inspections, corrective actions |
| 4 AI & analytics | Risk scoring, anomaly detection, failure patterns, CSV exports, model documentation |
| 5 Deployment | Docker/Podman, health checks, backups guidance, Ubuntu installation, tests, security and pilot checklists |
