from datetime import UTC, datetime
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.auth.models import AuthSession
from app.config import settings
from app.db import get_db
from app.users.models import UserBase

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    session: Annotated[Session, Depends(get_db)],
) -> UserBase:
    unauthorized = HTTPException(
        status_code=401,
        detail="Требуется действительный токен",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if credentials is None:
        raise unauthorized

    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret.get_secret_value(),
            algorithms=["HS256"],
            options={"require": ["sub", "exp"]},
        )
        user_id = int(payload["sub"])

    except (jwt.InvalidTokenError, ValueError, TypeError) as exp:
        raise unauthorized from exp

    # Tokens issued before the migration remain valid until their original expiry.
    if "sid" in payload:
        current = session.get(AuthSession, payload["sid"])
        if current is None or current.user_id != user_id or current.expires_at <= datetime.now(UTC):
            raise unauthorized

    user = session.get(UserBase, user_id)

    if user is None:
        raise unauthorized

    return user
