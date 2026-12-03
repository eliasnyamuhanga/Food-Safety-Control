"""Client address resolution that can be proxy-aware without trusting spoofed headers."""

from __future__ import annotations

from fastapi import Request

from app.config import settings


def client_ip(request: Request) -> str | None:
    """Return the caller address, honoring X-Forwarded-For only when configured.

    ``TRUST_PROXY_HEADERS`` must be enabled only when a trusted reverse proxy
    overwrites the header. Otherwise a direct client could forge it to bypass
    per-IP rate limits or pollute audit logs.
    """
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None
