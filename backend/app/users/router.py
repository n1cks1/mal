from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.db import get_db
from app.users import service
from app.users.avatar import InvalidAvatarError
from app.users.models import UserBase
from app.users.schema import (
    ChangePasswordRequest,
    DeleteAccountRequest,
    FavoriteListPreference,
    UpdateProfileRequest,
    UserProfileResponse,
)
from app.users.service import update_avatar, update_display_name

router = APIRouter(prefix="/users", tags=["users"])


@router.delete("/me")
def delete_account(
    payload: DeleteAccountRequest,
    session: Annotated[Session, Depends(get_db)],
    current_user: Annotated[UserBase, Depends(get_current_user)],
) -> Response:
    deleted = service.delete_account(
        session=session, user=current_user, password=payload.password.get_secret_value()
    )

    if not deleted:
        raise HTTPException(status_code=403, detail="Неверный пароль")

    return Response(status_code=204)


@router.get("/me")
def get_profile(
    current_user: Annotated[UserBase, Depends(get_current_user)],
) -> UserProfileResponse:
    return UserProfileResponse.model_validate(current_user)


@router.put("/me/favorite-list")
def update_favorite_list(
    payload: FavoriteListPreference,
    session: Annotated[Session, Depends(get_db)],
    current_user: Annotated[UserBase, Depends(get_current_user)],
) -> FavoriteListPreference:
    session.refresh(current_user, with_for_update=True)
    current_user.favorite_list = payload.favorite_list
    session.commit()
    return payload


# PATCH /users/me обновляет имя текущего пользователя и возвращает профиль.
@router.patch("/me")
def update_profile(
    payload: UpdateProfileRequest,
    session: Annotated[Session, Depends(get_db)],
    current_user: Annotated[UserBase, Depends(get_current_user)],
) -> UserProfileResponse:
    user = update_display_name(
        session=session,
        user=current_user,
        display_name=payload.display_name,
    )

    return UserProfileResponse.model_validate(user)


@router.put("/me/avatar")
def upload_avatar(
    file: Annotated[UploadFile, File()],
    session: Annotated[Session, Depends(get_db)],
    current_user: Annotated[UserBase, Depends(get_current_user)],
) -> UserProfileResponse:
    try:
        user = update_avatar(
            session=session,
            user=current_user,
            file=file.file,
        )
    except InvalidAvatarError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return UserProfileResponse.model_validate(user)


@router.delete("/me/avatar", status_code=204)
def delete_avatar(
    session: Annotated[Session, Depends(get_db)],
    current_user: Annotated[UserBase, Depends(get_current_user)],
) -> None:
    service.delete_avatar(session, current_user)


@router.put("/me/password", status_code=204)
def change_password(
    payload: ChangePasswordRequest,
    session: Annotated[Session, Depends(get_db)],
    current_user: Annotated[UserBase, Depends(get_current_user)],
) -> None:
    changed = service.change_password(
        session,
        current_user,
        payload.current_password.get_secret_value(),
        payload.new_password.get_secret_value(),
    )
    if not changed:
        raise HTTPException(403, "Неверный пароль")
