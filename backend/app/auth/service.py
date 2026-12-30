from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import settings
from app.users.models import UserBase

password_hasher = PasswordHash.recommended()
DUMMY_PASSWORD_HASH = password_hasher.hash("dummy-password")


def create_user(
    session: Session, username: str, password: str, display_name: str
) -> int | None:
    statement = (
        insert(UserBase)
        .values(
            username=username,
            hash_password=password_hasher.hash(password),
            display_name=display_name,
        )
        .on_conflict_do_nothing(index_elements=["username"])
        .returning(UserBase.id)
    )

    user_id = session.scalar(statement)
    session.commit()
    return user_id


def auth_user(session: Session, username: str, password: str) -> UserBase | None:
    user = session.scalar(select(UserBase).where(UserBase.username == username))
    password_hash = user.hash_password if user is not None else DUMMY_PASSWORD_HASH
    password_matches = password_hasher.verify(password, password_hash)

    if user is None or not password_matches:
        return None

    return user


def create_access_token(user_id: int, session_id: int) -> str:
    expires_at = datetime.now(UTC) + timedelta(minutes=30)
    return jwt.encode(
        {"sub": str(user_id), "sid": session_id, "exp": expires_at},
        settings.jwt_secret.get_secret_value(),
        algorithm="HS256",
    )
