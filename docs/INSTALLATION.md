# Installation (Ubuntu / Linux)

Three supported paths:

1. **One-command local launcher** — SQLite + demo data, ideal for a quick evaluation.
2. **Docker Compose (recommended for pilots)** — PostgreSQL + API + built SPA in one command.
3. **Native development** — Python virtualenv and Vite dev server.

The production URL is always **port 8015**. The container listens internally on
port 8000. PostgreSQL is not published to the host.

---

## 1. Prerequisites

### Docker path

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg git
# Install Docker Engine + Compose plugin following docs.docker.com.
docker --version
docker compose version
```

### Native path

```bash
sudo apt-get update
sudo apt-get install -y python3 python3-venv python3-pip nodejs npm postgresql-client
python3 --version     # project targets Python 3.14 (3.12+ may work)
node --version        # 20+ recommended (22 tested)
npm --version
```

If your distribution ships an older Node, install Node 22 with `nvm` or the
NodeSource repository.

---

## 2. One-command local evaluation (no Docker)

For the quickest complete-app trial on a laptop:

```bash
cd Food_Safety_Control_Standalone
./start.sh
```

Open <http://127.0.0.1:8015> and use `owner@majimaji.co.tz` /
`FoodSafe2026!`. The launcher creates `.venv`, installs dependencies if needed,
builds the SPA, uses SQLite at `foodsafety.db`, seeds demo data and starts the
API + UI on one port.

```bash
./start.sh --reset      # recreate the local demo database
./start.sh --reload     # auto-reload while editing
./start.sh --port 9000  # another port
SEED_DEMO_DATA=false ./start.sh
```

This path is for evaluation. Use Docker/PostgreSQL with `SEED_DEMO_DATA=false`
for a multi-user pilot.

---

## 3. Docker installation

```bash
cd Food_Safety_Control_Standalone
cp .env.example .env
```

Edit `.env`:

```dotenv
APP_PORT=8015
ENVIRONMENT=production
POSTGRES_DB=foodsafety
POSTGRES_USER=foodsafety
POSTGRES_PASSWORD=<strong-random-password>
DATABASE_URL=postgresql+psycopg://foodsafety:<strong-random-password>@db:5432/foodsafety
SECRET_KEY=<openssl rand -hex 48>
SEED_DEMO_DATA=false
DEMO_PASSWORD=<strong-demo-only-password>
DEVICE_BOOTSTRAP_KEY=<strong-demo-device-key>
AUTO_CREATE_TABLES=false
CORS_ORIGINS=https://foodsafe.example.co.tz
```

Generate secrets:

```bash
openssl rand -hex 48   # SECRET_KEY
openssl rand -hex 32   # POSTGRES_PASSWORD
```

Start:

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f app
```

Verify:

```bash
curl -fsS http://127.0.0.1:8015/api/health | python3 -m json.tool
```

Open <http://127.0.0.1:8015>. The first start applies Alembic migrations and
bootstraps roles. Demo data is seeded only when `SEED_DEMO_DATA=true`.

### Useful commands

```bash
docker compose exec app alembic current
docker compose exec app alembic upgrade head
docker compose exec db pg_dump -U foodsafety foodsafety > backup.sql
docker compose down
docker compose down -v      # destructive: removes the database volume
```

---

## 4. Native development installation

### 4.1 Python environment

```bash
cd Food_Safety_Control_Standalone
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt -r requirements-dev.txt
```

### 4.2 Database

**Option A — PostgreSQL on the host**

```bash
sudo -u postgres psql <<'SQL'
CREATE USER foodsafety WITH PASSWORD 'local-development-password';
CREATE DATABASE foodsafety OWNER foodsafety;
SQL
```

Set in `.env`:

```dotenv
DATABASE_URL=postgresql+psycopg://foodsafety:local-development-password@127.0.0.1:5432/foodsafety
AUTO_CREATE_TABLES=false
```

Apply migrations:

```bash
alembic upgrade head
```

**Option B — SQLite for a quick run (tests/development only)**

```dotenv
DATABASE_URL=sqlite:///./foodsafety.db
AUTO_CREATE_TABLES=true
```

SQLite is fine for evaluation. Use PostgreSQL for any multi-user pilot.

### 4.3 Run the API

```bash
source .venv/bin/activate
uvicorn app.main:app --host 127.0.0.1 --port 8015 --reload
```

- API docs: <http://127.0.0.1:8015/docs>
- Health: <http://127.0.0.1:8015/api/health>

### 4.4 Run the frontend dev server

```bash
cd frontend
npm ci
npm run dev
```

Open <http://127.0.0.1:5175>. Vite proxies `/api` to `http://127.0.0.1:8015`.

### 4.5 Build the SPA for single-service serving

```bash
cd frontend
npm run build
cd ..
uvicorn app.main:app --host 0.0.0.0 --port 8015
```

FastAPI serves `frontend/dist` and falls back to `index.html` for client routes.

---

## 5. Alembic migrations

```bash
alembic current
alembic upgrade head
alembic downgrade -1
alembic revision --autogenerate -m "describe change"
```

The first migration (`migrations/versions/*_initial_schema.py`) creates every
table, index and constraint. Production should run `alembic upgrade head`, never
`AUTO_CREATE_TABLES=true`.

---

## 6. Environment reference

| Variable | Default | Notes |
| --- | --- | --- |
| `APP_PORT` | `8015` | Host port used by Compose |
| `ENVIRONMENT` | `development` | Set `production` in deployments |
| `DATABASE_URL` | SQLite | PostgreSQL in production |
| `SECRET_KEY` | dev placeholder | **Must change** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | JWT lifetime |
| `JWT_ALGORITHM` | `HS256` | Keep HS256 unless you add key rotation |
| `POSTGRES_DB/USER/PASSWORD` | demo | Used by the database container |
| `SEED_DEMO_DATA` | `true` | Disable for real deployments |
| `DEMO_PASSWORD` | demo | Demo accounts only |
| `DEVICE_BOOTSTRAP_KEY` | demo | Seeded demo devices only |
| `AUTO_CREATE_TABLES` | `true` | Dev/test only |
| `CORS_ORIGINS` | localhost | Comma-separated origins |
| `DEFAULT_ALERT_MAX_C` | `5` | Default new-device maximum |
| `DEFAULT_OFFLINE_MINUTES` | `15` | Stale-device threshold |
| `ALERT_DEDUPE_MINUTES` | `15` | Duplicate-alert suppression |
| `RATE_LIMIT_PER_MINUTE` | `360` | General per-IP limit |
| `AUTH_RATE_LIMIT_PER_MINUTE` | `20` | Auth per-IP limit |
| `TRUST_PROXY_HEADERS` | `false` | Honor `X-Forwarded-*` only behind a trusted proxy |
| `LOG_LEVEL` | `INFO` | DEBUG/INFO/WARNING/ERROR |

---

## 7. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Port 8015 already in use | `sudo ss -ltnp 'sport = :8015'` and stop the other service |
| `password authentication failed` | `POSTGRES_PASSWORD` and the password inside `DATABASE_URL` must match |
| `relation does not exist` | Run `docker compose exec app alembic upgrade head` |
| Frontend shows API errors | Check `CORS_ORIGINS`; verify `curl /api/health` |
| Device gets 401 | Key was rotated or copied incorrectly; rotate and reflash |
| 429 responses | Raise rate limits or investigate abusive traffic |
| Demo data missing | Set `SEED_DEMO_DATA=true` once, restart, then disable |
| `npm ci` fails offline | Run `npm install` with network access, or copy `node_modules` from CI cache |

For production hardening, HTTPS and backups, continue with
[`DEPLOYMENT.md`](DEPLOYMENT.md) and [`SECURITY.md`](SECURITY.md).
