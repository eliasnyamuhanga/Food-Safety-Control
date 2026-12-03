import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app import __version__
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.middleware import RateLimitMiddleware, SecurityHeadersMiddleware
from app.routers import (
    actions,
    alerts,
    analytics,
    audit,
    auth,
    dashboard,
    devices,
    food,
    ingest,
    inspections,
    locations,
    notifications,
    organizations,
    public,
    readings,
    users,
)
from app.seed import initialize_database
from app.startup_checks import production_warnings

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("foodsafety")

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.auto_create_tables:
        Base.metadata.create_all(engine)
    with SessionLocal() as db:
        initialize_database(db)
    for warning in production_warnings(settings):
        logger.warning("SECURITY: %s", warning)
    logger.info("Food Safety Control API %s started", __version__)
    yield


app = FastAPI(
    title="Food Safety Control API",
    description=(
        "Smart food monitoring, risk detection and prevention platform. "
        "Temperature telemetry does not detect pathogens, toxins, chemicals or spoilage "
        "and does not certify food as safe. Use approved food-safety procedures."
    ),
    version=__version__,
    lifespan=lifespan,
    contact={"name": "Food Safety Control", "email": "support@foodsafe.co.tz"},
    license_info={"name": "Proprietary pilot license"},
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_tags=[
        {
            "name": "Authentication",
            "description": "Registration, login and account security.",
        },
        {"name": "Dashboard", "description": "Role-scoped operational overview."},
        {"name": "Devices", "description": "Device and sensor management."},
        {
            "name": "IoT ingestion",
            "description": "Authenticated device telemetry endpoints.",
        },
        {
            "name": "Temperature readings",
            "description": "Historical readings and CSV exports.",
        },
        {"name": "Alerts", "description": "Alert lifecycle and acknowledgement."},
        {
            "name": "Corrective actions",
            "description": "Preventive and corrective workflows.",
        },
        {
            "name": "Food management",
            "description": "Food categories, inventory and expiry tracking.",
        },
        {"name": "Inspections", "description": "Scheduled inspections and findings."},
        {
            "name": "AI analytics",
            "description": "Explainable risk indicators and reports.",
        },
        {"name": "Users", "description": "Role-based user administration."},
        {"name": "Organizations", "description": "Tenant administration."},
        {"name": "Audit", "description": "Immutable operational audit trail."},
        {"name": "Notifications", "description": "In-app notifications."},
        {
            "name": "Public",
            "description": "Public food-safety education and pilot metrics.",
        },
    ],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-Device-Key",
        "X-Device-Code",
        "X-Requested-With",
    ],
    expose_headers=["Content-Disposition"],
)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(SecurityHeadersMiddleware)


@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    logger.warning("Database integrity error on %s: %s", request.url.path, exc)
    return JSONResponse(
        status_code=409,
        content={
            "detail": "The request conflicts with an existing record. Check unique fields and try again."
        },
    )


@app.get("/api/health", tags=["System"])
def health():
    with SessionLocal() as db:
        db.execute(text("SELECT 1"))
    return {
        "status": "healthy",
        "project": settings.project_name,
        "version": __version__,
        "environment": settings.environment,
        "database": "connected",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/version", tags=["System"])
def version():
    return {"version": __version__, "project": settings.project_name}


app.include_router(auth.router, prefix=settings.api_prefix)
app.include_router(organizations.router, prefix=settings.api_prefix)
app.include_router(users.router, prefix=settings.api_prefix)
app.include_router(locations.router, prefix=settings.api_prefix)
app.include_router(devices.router, prefix=settings.api_prefix)
app.include_router(ingest.router, prefix=settings.api_prefix)
app.include_router(readings.router, prefix=settings.api_prefix)
app.include_router(alerts.router, prefix=settings.api_prefix)
app.include_router(actions.router, prefix=settings.api_prefix)
app.include_router(food.router, prefix=settings.api_prefix)
app.include_router(inspections.router, prefix=settings.api_prefix)
app.include_router(analytics.router, prefix=settings.api_prefix)
app.include_router(dashboard.router, prefix=settings.api_prefix)
app.include_router(audit.router, prefix=settings.api_prefix)
app.include_router(notifications.router, prefix=settings.api_prefix)
app.include_router(public.router, prefix=settings.api_prefix)

if (FRONTEND_DIST / "assets").exists():
    from fastapi.staticfiles import StaticFiles

    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def spa_fallback(full_path: str):
    if full_path.startswith("api"):
        raise HTTPException(status_code=404, detail="API endpoint not found.")
    if full_path:
        candidate = (FRONTEND_DIST / full_path).resolve()
        if FRONTEND_DIST in candidate.parents and candidate.is_file():
            return FileResponse(candidate)
    index = FRONTEND_DIST / "index.html"
    if index.exists():
        return FileResponse(index)
    return JSONResponse(
        {
            "message": "Food Safety Control API is running.",
            "docs": "/docs",
            "health": "/api/health",
            "note": "Build the React frontend with `cd frontend && npm run build` to serve the UI.",
        }
    )
