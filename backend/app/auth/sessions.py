from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe

from fastapi import HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.auth.models import AuthSession
from app.auth.schemas import TokenResponse
from app.auth.service import create_access_token

COOKIE = "mal_refresh"
COOKIE_PATH = "/api/auth"
LIFETIME = timedelta(days=30)


def _digest(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def _secure(request: Request) -> bool:
    return request.url.scheme == "https" or request.headers.get("origin", "").startswith("https://")


def _issue(db: Session, current: AuthSession, request: Request, response: Response) -> TokenResponse:
    token = token_urlsafe(32)
    current.token_hash = _digest(token)
    db.flush()
    access = create_access_token(current.user_id, current.id)
    expires_at = current.expires_at.astimezone(UTC)
    response.headers["Cache-Control"] = "no-store"
    response.set_cookie(
        COOKIE, token, expires=expires_at, path=COOKIE_PATH, httponly=True,
        secure=_secure(request), samesite="strict",
    )
    db.commit()
    return TokenResponse(access_token=access)


def start(db: Session, user_id: int, request: Request, response: Response) -> TokenResponse:
    now = datetime.now(UTC)
    db.execute(delete(AuthSession).where(AuthSession.expires_at <= now))
    revoke(db, request)
    current = AuthSession(user_id=user_id, expires_at=now + LIFETIME)
    db.add(current)
    return _issue(db, current, request, response)


def renew(
    db: Session, request: Request, response: Response, user_id: int, active: bool,
) -> TokenResponse:
    token = request.cookies.get(COOKIE)
    if not token:
        raise HTTPException(401, "Сессия истекла")
    current = db.scalar(
        select(AuthSession)
        .where(AuthSession.token_hash == _digest(token), AuthSession.user_id == user_id)
        .with_for_update()
    )
    now = datetime.now(UTC)
    if current is None or current.expires_at <= now:
        raise HTTPException(401, "Сессия истекла")
    # Background requests may rotate credentials, but never move the inactivity deadline.
    if active:
        current.expires_at = now + LIFETIME
    return _issue(db, current, request, response)


def revoke(db: Session, request: Request):
    token = request.cookies.get(COOKIE)
    if token:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == _digest(token)))


def logout(db: Session, request: Request, response: Response):
    revoke(db, request)
    db.commit()
    response.delete_cookie(
        COOKIE, path=COOKIE_PATH, httponly=True, secure=_secure(request), samesite="strict",
    )
