from typing import Optional

from fastapi import APIRouter, Cookie, HTTPException, Request, Response, status
from pydantic import BaseModel

from backend.auth import (
    SESSION_COOKIE_NAME,
    SESSION_MAX_AGE_SECONDS,
    create_session_token,
    is_auth_enabled,
    is_https_request,
    verify_password,
    verify_session_token,
)

router = APIRouter(prefix="/auth", tags=["auth"])


class LoginRequest(BaseModel):
    password: str


@router.get("/status")
def auth_status(
    groseri_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
):
    enabled = is_auth_enabled()
    authenticated = (not enabled) or verify_session_token(groseri_session)
    return {
        "auth_enabled": enabled,
        "authenticated": authenticated,
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response):
    if is_auth_enabled() and not verify_password(payload.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect passcode",
        )

    token = create_session_token()
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=SESSION_MAX_AGE_SECONDS,
        httponly=True,
        samesite="lax",
        secure=is_https_request(request),
        path="/",
    )
    return {"authenticated": True}


@router.post("/logout")
def logout(request: Request, response: Response):
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        httponly=True,
        samesite="lax",
        secure=is_https_request(request),
        path="/",
    )
    return {"authenticated": False}
