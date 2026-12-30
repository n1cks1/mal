from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.auth import sessions
from app.auth.schemas import LoginRequest, RefreshRequest, RegisterRequest, TokenResponse, UserResponse
from app.auth.service import auth_user, create_user
from app.db import get_db

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", status_code=201)
def register(
    payload: RegisterRequest, session: Annotated[Session, Depends(get_db)]
) -> UserResponse:
    user_id = create_user(
        session=session,
        username=payload.username,
        password=payload.password.get_secret_value(),
        display_name=payload.display_name,
    )

    if user_id is None:
        raise HTTPException(status_code=409, detail="Имя пользователя уже занято")

    return UserResponse(id=user_id, username=payload.username)


@router.post("/login")
def login(
    payload: LoginRequest, request: Request, response: Response,
    session: Annotated[Session, Depends(get_db)],
) -> TokenResponse:
    user = auth_user(
        session=session,
        username=payload.username,
        password=payload.password.get_secret_value(),
    )

    if user is None:
        raise HTTPException(status_code=401, detail="Логин или пароль неверный")

    if payload.expected_user_id is not None and payload.expected_user_id != user.id:
        raise HTTPException(403, "Войдите в тот же аккаунт, чтобы продолжить редактирование")
    return sessions.start(session, user.id, request, response)


@router.post("/refresh")
def refresh(
    payload: RefreshRequest, request: Request, response: Response,
    session: Annotated[Session, Depends(get_db)],
) -> TokenResponse:
    return sessions.renew(session, request, response, payload.user_id, payload.active)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, session: Annotated[Session, Depends(get_db)]) -> None:
    sessions.logout(session, request, response)
