import hashlib
import hmac
import os
import time
from typing import Optional

from fastapi import Cookie, HTTPException, Request, status

SESSION_COOKIE_NAME = "groseri_session"
SESSION_MAX_AGE_SECONDS = 365 * 24 * 60 * 60  # 1 year


def get_app_password() -> str:
    return os.getenv("APP_PASSWORD", "").strip()


def is_auth_enabled() -> bool:
    return bool(get_app_password())


def _get_signing_key() -> bytes:
    secret = os.getenv("AUTH_SECRET", "").strip()
    if secret:
        return secret.encode("utf-8")
    # Derive a stable key from APP_PASSWORD so changing the password invalidates old cookies
    return hashlib.sha256(f"groseri-kart-auth:{get_app_password()}".encode("utf-8")).digest()


def create_session_token(max_age: int = SESSION_MAX_AGE_SECONDS) -> str:
    expiry = int(time.time()) + max_age
    payload = str(expiry).encode("utf-8")
    sig = hmac.new(_get_signing_key(), payload, hashlib.sha256).hexdigest()
    return f"{expiry}.{sig}"


def verify_session_token(token: Optional[str]) -> bool:
    if not token or "." not in token:
        return False
    expiry_str, sig = token.split(".", 1)
    try:
        expiry = int(expiry_str)
    except ValueError:
        return False

    if expiry < int(time.time()):
        return False

    expected_sig = hmac.new(
        _get_signing_key(), expiry_str.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(sig, expected_sig)


def verify_password(candidate: str) -> bool:
    configured = get_app_password()
    if not configured:
        return True
    return hmac.compare_digest(candidate.encode("utf-8"), configured.encode("utf-8"))


def is_https_request(request: Request) -> bool:
    forwarded_proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower()
    return forwarded_proto == "https" or request.url.scheme == "https"


def require_auth(
    groseri_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> None:
    if not is_auth_enabled():
        return
    if not verify_session_token(groseri_session):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
