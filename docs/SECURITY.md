# Security

This document describes the security model, implemented controls and the
hardening checklist for a real deployment. It is written for a single-host
pilot; adapt it for your threat model before handling production data.

> The platform records temperature and human workflows. It does not detect
> pathogens, toxins, chemicals or spoilage and does not certify food as safe.

---

## 1. Assets to protect

| Asset | Why it matters |
| --- | --- |
| User credentials and JWT signing key | Account takeover, forged sessions |
| Device keys | Forged telemetry, false records |
| Organization data | Commercial and personal data isolation |
| Temperature/food/inspection records | Food-safety decisions and audit evidence |
| Audit logs | Non-repudiation and investigations |
| Database backups | Full data disclosure if leaked |

---

## 2. Authentication

- Passwords are hashed with **bcrypt** (cost factor set by the `bcrypt` library).
- Login returns a signed **JWT (HS256)** with `sub`, role and expiry claims.
- Tokens expire after `ACCESS_TOKEN_EXPIRE_MINUTES` (default 480 minutes).
- The frontend stores the token in browser storage and sends it as
  `Authorization: Bearer <token>`.
- Missing, expired or malformed tokens receive `401`.
- Registration creates a `business_owner` account inside a new organization.

Recommendations for production:

- Shorten token lifetime (for example 60–120 minutes) and add refresh tokens if
  users need long sessions.
- Put the app behind HTTPS only; tokens are bearer credentials.
- Consider SSO/OIDC for enterprise deployments.
- Add MFA for super administrators and business owners.

---

## 3. Authorization and tenant isolation

Role-based access control uses five roles:

| Role | Effective scope |
| --- | --- |
| `super_admin` | Platform-wide organizations, users, devices and reporting |
| `business_owner` | Own organization; manage team, devices, food, reports |
| `food_safety_inspector` | Assigned inspections, findings, corrective actions |
| `staff` | Read monitoring, acknowledge alerts, update assigned actions |
| `public_user` | Public pages only; no tenant data |

Tenant scoping is enforced in the API, not only in the UI. Every tenant-scoped
lookup resolves the caller's organization and rejects cross-organization IDs
with `403`. Do not replace these checks with client-side filters.

When adding endpoints:

1. Depend on `CurrentUser`.
2. Resolve the organization scope with `resolve_organization_id`/
   `require_organization_id`.
3. Verify every foreign key belongs to that organization.
4. Record an audit entry for state changes.

---

## 4. Device authentication

- Each device has a random key. Only its **SHA-256 hash** is stored.
- Devices send `X-Device-Key` (and optionally `X-Device-Code`) to
  `/api/ingest/reading` and `/api/ingest/batch`.
- A device key is returned **once** at registration. Rotate it if leaked.
- Ingestion is idempotent on `(device_id, recorded_at)`, so retries do not
  duplicate readings.
- Batch ingestion has a bounded size to limit abuse.
- The seeded `DEVICE_BOOTSTRAP_KEY` exists only for demo hardware. Never use it
  for real devices.

Recommendations:

- Use HTTPS with certificate validation on the ESP32 (`USE_HTTPS=true` and a
  pinned CA).
- Store device keys in NVS/secure storage, not in public source control.
- Rotate keys on a schedule and after staff turnover.
- Treat telemetry as untrusted input; server-side validation and thresholds are
  authoritative.

---

## 5. Transport and browser security

- Production must terminate TLS at a reverse proxy. The app sets HSTS when
  `ENVIRONMENT=production`.
- Security headers are applied to every response:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy` disables camera/microphone/geolocation
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Content-Security-Policy` restricts scripts/styles/images/connections to
    self (inline styles allowed for Tailwind runtime needs)
  - `Cache-Control: no-store` on API responses
- CORS is restricted to `CORS_ORIGINS`. Set exactly the production origin.
- `X-Forwarded-For` is honored only when `TRUST_PROXY_HEADERS=true`; enable it
  only behind a trusted proxy that overwrites the header. Otherwise clients
  could spoof source addresses to bypass per-IP limits or pollute audit logs.
- API request bodies are capped at 2 MB.
- The SPA contains no secrets, database credentials or device keys.

---

## 6. Abuse controls

- In-memory per-IP rate limiting:
  - `/api/auth/login` and `/api/auth/register`: `AUTH_RATE_LIMIT_PER_MINUTE`
  - other `/api` paths: `RATE_LIMIT_PER_MINUTE`
  - returns `429` with `Retry-After`
- JSON validation via Pydantic rejects malformed and out-of-range input.
- Batch ingestion is size-bounded.
- Device status/heartbeat and ingestion are authenticated.

For multi-process or multi-host deployments, move rate limiting to Redis or the
reverse proxy. The bundled limiter is per process and resets on restart.

---

## 7. Audit logging

State-changing actions write an audit record containing actor, action, entity,
organization, IP address, user agent and timestamp. Owners and super
administrators can view and export audit logs as CSV.

Protect audit logs:

- Restrict database access.
- Ship logs to append-only/remote storage for a real pilot.
- Back up audit data with the database.
- Never store passwords, tokens or raw device keys in audit details.

---

## 8. Secrets management

| Secret | Where it lives | Rotation |
| --- | --- | --- |
| `SECRET_KEY` | Environment / `.env` | On suspected compromise; invalidates sessions |
| `POSTGRES_PASSWORD` | Environment / DB | Planned rotation with coordinated restart |
| Device keys | Hashed in DB; plaintext shown once | Per device, on leak/schedule |
| `DEVICE_BOOTSTRAP_KEY` | Environment | Demo only; disable in production |
| `DEMO_PASSWORD` | Environment | Demo only; disable in production |

Never place secrets in:

- Frontend source or built assets
- Git history, screenshots, tickets or chat
- Firmware committed to a public repository
- Audit log details or error responses

Use a secrets manager (Vault, cloud secret store, Docker secrets) for larger
deployments.

---

## 9. Database security

- PostgreSQL is not published to the host in the bundled Compose file.
- Use a dedicated database user that owns only the application database.
- Keep `AUTO_CREATE_TABLES=false`; use Alembic migrations.
- Encrypt backups at rest and restrict who can read them.
- Test restores, not just backups.
- Apply PostgreSQL security updates and monitor failed logins.
- Consider TLS for database connections when the database is remote.

---

## 10. Infrastructure hardening

- Firewall: expose only 80/443 (and SSH from trusted networks).
- Keep the host, Docker Engine and images patched.
- Run containers as the non-root `app` user (the image does this).
- `no-new-privileges` is enabled in Compose.
- Set log rotation limits (bundled Compose does).
- Use host NTP so JWT expiry and telemetry timestamps are consistent.
- Disable unused host services; restrict SSH keys and sudo.
- Monitor `/api/health`, disk space, database size and container restarts.

---

## 11. Privacy and data protection

- Collect only data needed for food-safety operations.
- Limit public endpoints to aggregate metrics and education content.
- Do not publish organization-level or personal data publicly.
- Define retention periods for readings, alerts, inspections and audit logs.
- Provide a process for data-subject requests where applicable law requires it.
- Restrict exports (CSV) to authorized roles and monitor bulk downloads.

---

## 12. Known limitations

- Email/SMS/WhatsApp delivery is not implemented by default; in-app
  notifications are used. Add a provider with delivery logging if required.
- The rate limiter is in-memory and per process.
- There is no built-in MFA, password reset email flow or SSO.
- The AI risk score is an explainable **indicator** based on temperature,
  trends, anomalies, staleness and alert history. It is not a microbiological
  test and must not be presented as one.
- Firmware TLS certificate pinning must be configured per deployment.

---

## 13. Incident response (minimum)

1. Contain: rotate `SECRET_KEY`, database password and affected device keys;
   revoke sessions; isolate the host if compromised.
2. Assess: review audit logs, ingestion history, access logs and database
   changes.
3. Notify: follow organizational and legal notification requirements.
4. Recover: restore from a verified backup, redeploy a clean image and monitor.
5. Learn: document root cause and add a regression test/control.

---

## 14. Security checklist

- [ ] HTTPS enforced, HTTP redirects to HTTPS.
- [ ] `SECRET_KEY` and database password are strong and unique.
- [ ] `SEED_DEMO_DATA=false`; demo accounts removed or disabled.
- [ ] `CORS_ORIGINS` contains only the production origin.
- [ ] PostgreSQL port is not reachable from untrusted networks.
- [ ] Device keys are unique, stored securely and rotated after leaks.
- [ ] Backups are encrypted, tested and access-controlled.
- [ ] Audit logs are retained and monitored.
- [ ] Dependencies and container images are patched.
- [ ] Staff are trained that readings do not prove food safety.
