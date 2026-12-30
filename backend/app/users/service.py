from typing import BinaryIO

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.auth.models import AuthSession
from app.auth.service import password_hasher
from app.users.avatar import remove_avatar, save_avatar
from app.users.models import UserBase


def delete_account(
    session: Session,
    user: UserBase,
    password: str,
) -> bool:
    session.refresh(user, with_for_update=True)

    valid_password = password_hasher.verify(password, user.hash_password)
    if not valid_password:
        return False

    avatar_path = user.avatar_path

    session.delete(user)
    session.commit()

    remove_avatar(avatar_path)

    return True


# Сохраняет новое отображаемое имя и возвращает обновлённого пользователя.
def update_display_name(
    session: Session,
    user: UserBase,
    display_name: str,
) -> UserBase:
    user.display_name = display_name
    session.commit()
    session.refresh(user)

    return user


def update_avatar(
    session: Session,
    user: UserBase,
    file: BinaryIO,
) -> UserBase:
    new_avatar = save_avatar(file)

    try:
        session.refresh(user, with_for_update=True)
        old_avatar = user.avatar_path

        user.avatar_path = new_avatar
        session.commit()

    except Exception:
        session.rollback()
        remove_avatar(new_avatar)
        raise

    remove_avatar(old_avatar)
    session.refresh(user)

    return user


def delete_avatar(session: Session, user: UserBase) -> None:
    session.refresh(user, with_for_update=True)
    old_avatar = user.avatar_path
    user.avatar_path = None
    session.commit()
    remove_avatar(old_avatar)


def change_password(session: Session, user: UserBase, current: str, new: str) -> bool:
    session.refresh(user, with_for_update=True)
    if not password_hasher.verify(current, user.hash_password):
        return False
    user.hash_password = password_hasher.hash(new)
    session.execute(delete(AuthSession).where(AuthSession.user_id == user.id))
    session.commit()
    return True
