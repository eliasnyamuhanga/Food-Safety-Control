"""Lightweight security and rate-limit middleware.

The in-memory limiter is appropriate for a single pilot instance. Use Redis or
API-gateway limits when running multiple API processes.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings
from app.services.request_info import client_ip


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app):
        super().__init__(app)
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._last_cleanup = time.monotonic()

    def _limit_for(self, path: str) -> int:
        if path.startswith("/api/auth/login") or path.startswith("/api/auth/register"):
            return settings.auth_rate_limit_per_minute
        return settings.rate_limit_per_minute

    async def dispatch(self, request: Request, call_next):
        if request.url.path.startswith("/api"):
            caller = client_ip(request) or "unknown"
            bucket = f"{caller}:{'auth' if '/auth/' in request.url.path else 'api'}"
            limit = self._limit_for(request.url.path)
            now = time.monotonic()
            with self._lock:
                queue = self._events[bucket]
                while queue and now - queue[0] > 60:
                    queue.popleft()
                if len(queue) >= limit:
                    retry_after = max(1, int(60 - (now - queue[0])))
                    return JSONResponse(
                        status_code=429,
                        content={
                            "detail": "Too many requests. Please wait and try again.",
                            "retry_after_seconds": retry_after,
                        },
                        headers={"Retry-After": str(retry_after)},
                    )
                queue.append(now)
                if now - self._last_cleanup > 300:
                    stale = [key for key, values in self._events.items() if not values]
                    for key in stale:
                        del self._events[key]
                    self._last_cleanup = now
        return await call_next(request)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                too_large = int(content_length) > 2_000_000
            except ValueError:
                too_large = False
            if too_large:
                return JSONResponse(
                    status_code=413, content={"detail": "Request body is too large."}
                )
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = (
            "camera=(), microphone=(), geolocation=()"
        )
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; font-src 'self' data:; connect-src 'self'; "
            "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
        )
        if request.url.path.startswith("/api"):
            response.headers["Cache-Control"] = "no-store"
        if settings.is_production:
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        return response
