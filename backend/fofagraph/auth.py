from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from typing import Any, Dict, Optional

from fastapi import Cookie, Header, HTTPException, Request

from .config import settings
from .database import db

SESSION_COOKIE_NAME = "fofagraph_session"


def hash_password(password: str) -> str:
    """Hash a plaintext password using stdlib scrypt with a random 16-byte salt."""
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
    return f"scrypt${base64.b64encode(salt).decode('ascii')}${base64.b64encode(dk).decode('ascii')}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored scrypt hash in constant time."""
    try:
        scheme, salt_b64, dk_b64 = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(dk_b64)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=len(expected))
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def ensure_bootstrap_admin() -> None:
    """If FOFAGRAPH_ADMIN_PASSWORD is provided via env and no users exist yet, create the admin user."""
    if db.count_users() == 0 and settings.admin_password:
        db.create_user(
            username=settings.admin_username,
            password_hash=hash_password(settings.admin_password),
            role="admin",
        )


def issue_session(user_id: str) -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    expires_at = db.create_session(token, user_id, ttl_days=settings.session_ttl_days)
    return token, expires_at


def extract_token(
    authorization: Optional[str] = None,
    cookie_token: Optional[str] = None,
) -> Optional[str]:
    if authorization:
        parts = authorization.strip().split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer":
            return parts[1].strip()
    if cookie_token:
        return cookie_token.strip()
    return None


async def require_auth(
    request: Request,
    authorization: Optional[str] = Header(default=None),
    fofagraph_session: Optional[str] = Cookie(default=None),
) -> Dict[str, Any]:
    token = extract_token(authorization, fofagraph_session)
    if not token:
        raise HTTPException(status_code=401, detail="请先登录账户")
    user = db.get_session_user(token)
    if not user:
        raise HTTPException(status_code=401, detail="登录已失效，请重新登录")
    request.state.auth_token = token
    return user
