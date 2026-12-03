# Production deployment

This guide covers a single-host deployment behind HTTPS. For a supervised pilot
the minimum viable topology is:

```text
Internet/LAN ── HTTPS ── reverse proxy (Caddy/Nginx) ── FastAPI :8000 ── PostgreSQL
                                                          └── built React SPA
```

The public host port is **8015** when using the bundled Compose file. The app
container listens on **8000**; PostgreSQL is not published to the host.

> Temperature monitoring is decision support only. It cannot detect pathogens,
> toxins, chemicals or spoilage and does not certify food as safe.

---

## 1. Server baseline

- Ubuntu 22.04/24.04 LTS (or equivalent), 2 vCPU, 2 GB RAM minimum.
- Docker Engine 24+ with the Compose plugin.
- A DNS name that resolves to the server (for TLS).
- Outbound access for image pulls and OS security updates.
- Firewall allowing only `22`, `80` and `443` from untrusted networks.

```bash
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl gnupg ufw
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Do **not** expose port `8015` directly to the internet. Terminate TLS at a
reverse proxy and proxy to `127.0.0.1:8015`.

---

## 2. Configure secrets

```bash
cp .env.example .env
chmod 600 .env
```

Generate strong values:

```bash
openssl rand -hex 48   # SECRET_KEY
openssl rand -hex 32   # POSTGRES_PASSWORD
```

Set at minimum:

```dotenv
APP_PORT=8015
ENVIRONMENT=production
POSTGRES_DB=foodsafety
POSTGRES_USER=foodsafety
POSTGRES_PASSWORD=<strong-random-password>
DATABASE_URL=postgresql+psycopg://foodsafety:<strong-random-password>@db:5432/foodsafety
SECRET_KEY=<48-byte-random-hex>
ACCESS_TOKEN_EXPIRE_MINUTES=480
SEED_DEMO_DATA=false
DEMO_PASSWORD=<strong-demo-only-password>
DEVICE_BOOTSTRAP_KEY=<strong-random-device-key>
AUTO_CREATE_TABLES=false
CORS_ORIGINS=https://foodsafe.example.co.tz
TRUST_PROXY_HEADERS=true
LOG_LEVEL=INFO
```

Set `TRUST_PROXY_HEADERS=true` only when a trusted reverse proxy overwrites
`X-Forwarded-For` and `X-Forwarded-Proto`. Leave it `false` if clients can reach
port 8015 directly, otherwise they could spoof source addresses.

Rules:

- Never commit `.env`; it is ignored by Git.
- Disable demo seeding for real deployments.
- Use a unique device key per physical device. The bootstrap key is only for the
  seeded demo devices.
- Rotate `SECRET_KEY` only with a planned session invalidation (all JWTs become
  invalid).

---

## 3. Build and start

```bash
docker compose build
docker compose up -d
docker compose ps
```

The entrypoint runs `alembic upgrade head` before starting Uvicorn. Confirm:

```bash
docker compose logs --tail=80 app
docker compose exec app alembic current
curl -fsS http://127.0.0.1:8015/api/health | python3 -m json.tool
```

### Database not reachable yet

`depends_on: condition: service_healthy` waits for PostgreSQL. If the app still
starts before the database is ready, restart it:

```bash
docker compose restart app
```

---

## 4. HTTPS reverse proxy

### Caddy (automatic certificates)

```caddyfile
foodsafe.example.co.tz {
    encode zstd gzip
    reverse_proxy 127.0.0.1:8015
    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
    }
}
```

### Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name foodsafe.example.co.tz;

    ssl_certificate     /etc/letsencrypt/live/foodsafe.example.co.tz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/foodsafe.example.co.tz/privkey.pem;

    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:8015;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}

server {
    listen 80;
    server_name foodsafe.example.co.tz;
    return 301 https://$host$request_uri;
}
```

The app trusts `X-Forwarded-For`/`X-Forwarded-Proto` for rate limiting and
security headers. Only a trusted reverse proxy should be able to reach the app
port.

---

## 5. Database operations

### Migrations

```bash
docker compose exec app alembic current
docker compose exec app alembic upgrade head
```

### Backup (nightly cron example)

```bash
mkdir -p /var/backups/foodsafety
docker compose exec -T db pg_dump -U foodsafety -Fc foodsafety \
  > /var/backups/foodsafety/foodsafety-$(date +%F).dump
find /var/backups/foodsafety -name '*.dump' -mtime +14 -delete
```

Restore into a clean database:

```bash
docker compose stop app
docker compose exec -T db dropdb -U foodsafety --if-exists foodsafety
docker compose exec -T db createdb -U foodsafety foodsafety
docker compose exec -T db pg_restore -U foodsafety -d foodsafety < backup.dump
docker compose start app
```

### Volume lifecycle

```bash
docker compose down       # keep data
docker compose down -v    # DESTROYS the database volume
```

---

## 6. Upgrades

```bash
git pull                 # or copy the new release
docker compose build
docker compose up -d
docker compose logs -f app
```

Alembic runs automatically. For zero-downtime or multi-replica deployments,
run `alembic upgrade head` as a separate job before rolling app instances.

---

## 7. Monitoring and logs

```bash
docker compose ps
docker compose logs -f --tail=200 app
docker stats
curl -fsS http://127.0.0.1:8015/api/health
```

Health endpoint returns `status`, `version`, database connectivity and a UTC
timestamp. Configure an uptime monitor against `/api/health` through the HTTPS
host.

The in-memory rate limiter is per process. If you run multiple API workers or
replicas, move rate limiting to Redis or the reverse proxy/API gateway.

---

## 8. Scaling notes

- Run a single app container for a pilot. The in-memory limiter and scheduler-free
  design assume one primary instance.
- For multiple workers, set `--workers N` and add shared rate limiting.
- PostgreSQL can be moved to a managed service; update `DATABASE_URL`.
- Static assets are served by FastAPI. A CDN can front `/assets` if needed.
- Use NTP on the host and devices so timestamps reconcile correctly.

---

## 9. Rollback

```bash
docker compose down
git checkout <previous-release>
docker compose up --build -d
# If the schema changed and the previous release is incompatible:
# restore the database backup taken before the upgrade.
```

Keep the pre-upgrade database dump until the new release has been verified.

---

## 10. Deployment checklist

- [ ] `.env` is `chmod 600` and contains no demo secrets.
- [ ] `SEED_DEMO_DATA=false` in production.
- [ ] PostgreSQL is not published to the host.
- [ ] HTTPS is enforced; HSTS is present.
- [ ] `CORS_ORIGINS` contains only the real origin.
- [ ] Health check passes and is monitored.
- [ ] Backups run and a restore has been tested.
- [ ] Device keys are unique and rotated after any leak.
- [ ] Logs are shipped/retained according to policy.
- [ ] Staff are trained on the temperature-only limitation.
