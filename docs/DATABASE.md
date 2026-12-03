# Database Design — PostgreSQL 16

All tables use integer surrogate primary keys, timezone-aware timestamps and explicit foreign keys. Organization-scoped tables carry `organization_id` for tenant isolation and composite indexes for common dashboard queries. The initial schema is generated as Alembic migration `0001_initial`.

## Entity relationship overview

```
organizations 1─* users *─1 roles
      │ 1
      ├─* storage_locations 1─* devices 1─* sensors
      │        │                  │ 1
      │        │                  └─* temperature_readings
      │        ├─* food_items *─1 food_categories
      │        └─* inspections
      ├─* alerts ─* corrective_actions
      ├─* inspections ─* corrective_actions
      ├─* notifications
      └─* audit_logs
```

`alerts` optionally reference a device. `corrective_actions` optionally reference an alert and/or an inspection. `users` may have no organization only for a platform operator, but the seeded super administrator belongs to the demo organization for convenient scoping.

## Tables

### `roles`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| slug | varchar(40) | unique, not null |
| name | varchar(80) | not null |
| description | varchar(255) | |
| created_at | timestamptz | not null |

Seed slugs: `super_admin`, `business_owner`, `food_safety_inspector`, `staff`, `public_user`.

### `organizations`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| name | varchar(160) | not null |
| slug | varchar(160) | unique, not null |
| organization_type | varchar(40) | not null |
| email | varchar(160) | |
| phone | varchar(40) | |
| country | varchar(80) | not null default Tanzania |
| region | varchar(80) | |
| district | varchar(80) | |
| address | varchar(255) | |
| timezone | varchar(64) | not null default Africa/Dar_es_Salaam |
| settings | jsonb/json | not null default {} |
| is_active | boolean | not null default true |
| created_at / updated_at | timestamptz | not null |

Index: `slug`.

### `users`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, nullable, indexed |
| role_id | integer | FK roles, not null, indexed |
| email | varchar(255) | unique, not null, lowercased by API |
| full_name | varchar(160) | not null |
| phone | varchar(40) | |
| password_hash | varchar(255) | not null, never serialized |
| is_active | boolean | not null default true |
| last_login_at | timestamptz | |
| created_at / updated_at | timestamptz | not null |

### `storage_locations`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, not null, indexed |
| name | varchar(160) | not null |
| location_type | varchar(40) | not null (cold_room, refrigerator, freezer, dry_store, display, transport, other) |
| address | varchar(255) | |
| region | varchar(80) | |
| description | text | |
| is_active | boolean | not null default true |
| created_at / updated_at | timestamptz | not null |

Unique: `(organization_id, name)`. Index: `organization_id`.

### `devices`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, not null, indexed |
| location_id | integer | FK storage_locations, nullable, indexed |
| device_code | varchar(80) | unique, not null, indexed |
| name | varchar(160) | not null |
| model | varchar(80) | not null default ESP32 |
| firmware_version | varchar(40) | |
| api_key_hash | varchar(64) | not null (SHA-256 hex) |
| status | varchar(30) | not null (online/offline/never_connected) |
| is_active | boolean | not null default true |
| alert_min_c | double | nullable |
| alert_max_c | double | not null default 5.0 |
| reading_interval_seconds | integer | not null default 60 |
| offline_after_minutes | integer | not null default 15 |
| last_seen_at | timestamptz | indexed |
| created_at / updated_at | timestamptz | not null |

Checks: `alert_min_c < alert_max_c` when both are present; interval ≥ 10; offline threshold ≥ 2.
Indexes: unique `device_code`, `(organization_id, status)`.

### `sensors`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| device_id | integer | FK devices on delete cascade, not null, indexed |
| sensor_code | varchar(80) | not null |
| sensor_type | varchar(30) | not null default temperature |
| label | varchar(120) | not null |
| unit | varchar(10) | not null default °C |
| status | varchar(30) | not null (active/disconnected) |
| last_value | double | |
| last_seen_at | timestamptz | |
| created_at | timestamptz | not null |

Unique: `(device_id, sensor_code)`.

### `temperature_readings`
| Column | Type | Constraints |
|---|---|---|
| id | biginteger | PK |
| organization_id | integer | FK organizations, not null, indexed |
| device_id | integer | FK devices on delete cascade, not null, indexed |
| sensor_id | integer | FK sensors, nullable, indexed |
| temperature_c | double | not null, check −55…125 |
| recorded_at | timestamptz | not null, indexed |
| received_at | timestamptz | not null |
| is_anomaly | boolean | not null default false |
| source | varchar(30) | not null default sensor |
| notes | varchar(255) | |

Unique: `(device_id, recorded_at)` gives idempotent ingestion.
Composite indexes: `(device_id, recorded_at)`, `(organization_id, recorded_at)`.

### `food_categories`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, nullable (null means platform-wide) |
| name | varchar(120) | not null |
| name_sw | varchar(120) | |
| description | text | |
| min_safe_temp_c / max_safe_temp_c | double | nullable, advisory storage band |
| default_shelf_life_days | integer | nullable |
| created_at | timestamptz | not null |

Unique: `(organization_id, name)` not enforced on null org rows; API prevents duplicates.

### `food_items`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, not null, indexed |
| category_id | integer | FK food_categories, nullable |
| location_id | integer | FK storage_locations, nullable, indexed |
| name | varchar(160) | not null |
| batch_code | varchar(80) | |
| quantity | double | not null, check ≥ 0 |
| unit | varchar(30) | not null |
| stored_at | timestamptz | not null |
| expires_at | timestamptz | not null, indexed |
| supplier | varchar(160) | |
| status | varchar(30) | not null (stored/consumed/discarded/expired) |
| notes | text | |
| created_by | integer | FK users, nullable |
| created_at / updated_at | timestamptz | not null |

Indexes: `(organization_id, status)`, `(organization_id, expires_at)`.

### `inspections`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, not null, indexed |
| location_id | integer | FK storage_locations, nullable |
| inspector_id | integer | FK users, nullable |
| scheduled_for | timestamptz | not null |
| completed_at | timestamptz | |
| status | varchar(30) | not null (scheduled/in_progress/completed) |
| score | double | nullable, 0…100 |
| checklist | jsonb/json | not null default [] |
| findings | text | |
| recommendations | text | |
| created_at / updated_at | timestamptz | not null |

Index: `(organization_id, status, scheduled_for)`.

### `alerts`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, not null, indexed |
| device_id | integer | FK devices, nullable, indexed |
| alert_type | varchar(40) | not null (temperature_high, temperature_low, device_stale, device_offline, anomaly, food_expiry, inspection_overdue) |
| severity | varchar(20) | not null (info/warning/critical) |
| title | varchar(200) | not null |
| message | text | not null |
| status | varchar(20) | not null (open/acknowledged/resolved) |
| acknowledged_by | integer | FK users, nullable |
| acknowledged_at | timestamptz | |
| resolved_by | integer | FK users, nullable |
| resolved_at | timestamptz | |
| resolution_notes | text | |
| extra_data | jsonb/json | not null default {} |
| created_at | timestamptz | not null |

Indexes: `(organization_id, status, created_at)`, `(device_id, created_at)`.

### `corrective_actions`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, not null, indexed |
| alert_id | integer | FK alerts, nullable |
| inspection_id | integer | FK inspections, nullable |
| assigned_to | integer | FK users, nullable |
| title | varchar(200) | not null |
| description | text | not null |
| priority | varchar(20) | not null (low/medium/high/critical) |
| status | varchar(30) | not null (open/in_progress/completed/verified) |
| due_at | timestamptz | |
| completed_at | timestamptz | |
| verification_notes | text | |
| created_by | integer | FK users, nullable |
| created_at / updated_at | timestamptz | not null |

Index: `(organization_id, status)`.

### `notifications`
| Column | Type | Constraints |
|---|---|---|
| id | integer | PK |
| organization_id | integer | FK organizations, not null, indexed |
| user_id | integer | FK users, not null, indexed |
| alert_id | integer | FK alerts, nullable |
| channel | varchar(20) | not null default in_app |
| title | varchar(200) | not null |
| message | text | not null |
| is_read | boolean | not null default false |
| created_at | timestamptz | not null |
| read_at | timestamptz | |

Index: `(user_id, is_read, created_at)`.

### `audit_logs`
| Column | Type | Constraints |
|---|---|---|
| id | biginteger | PK |
| organization_id | integer | FK organizations, nullable, indexed |
| user_id | integer | FK users, nullable |
| action | varchar(80) | not null |
| entity_type | varchar(80) | not null |
| entity_id | varchar(80) | |
| details | jsonb/json | not null default {} |
| ip_address | varchar(64) | |
| created_at | timestamptz | not null |

Indexes: `(organization_id, created_at)`, `(user_id, created_at)`.

## Data-quality rules

- Temperature readings are immutable. A correction is a new reading plus a documented audit entry.
- Device threshold check requires `min < max`; defaults come from the organization settings.
- Food expiry is a **date/record-keeping indicator**, not proof of spoilage. Staff must follow site SOP and regulatory guidance.
- Deletes are avoided for operational evidence: users, locations, devices and food items support deactivation/status transitions.
- All timestamps are stored in UTC; the UI localizes using the browser. Organization timezone is retained for reporting.
- Audit logs and alert history are retained for at least the locally required period; configure retention/backups per deployment.
