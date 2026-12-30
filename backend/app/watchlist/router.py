from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.catalog import refresh
from app.catalog.service import get_anime_details
from app.db import get_db
from app.users.models import UserBase
from app.watchlist import service
from app.watchlist.schemas import (
    CategoryCreate, CategoryName, CategoryResponse, EntryCreate, EntryResponse,
    EntryUpdate, WatchStatus,
)

router = APIRouter(prefix="/watchlist", tags=["watchlist"])
Database = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[UserBase, Depends(get_current_user)]


@router.get("")
def get_watchlist(
    session: Database,
    user: CurrentUser,
    status: WatchStatus | None = None,
    category_id: Annotated[int | None, Query(gt=0)] = None,
    global_category_id: Annotated[int | None, Query(gt=0)] = None,
) -> list[EntryResponse]:
    return service.list_entries(session, user.id, status, category_id, global_category_id)


@router.post("/sync")
def sync_watchlist(session: Database, user: CurrentUser, status: WatchStatus = WatchStatus.watching) -> int:
    return refresh.schedule(session, user.id, status)


@router.get("/sync")
def sync_pending(session: Database, user: CurrentUser) -> int:
    return refresh.schedule(session, user.id)


@router.post("", status_code=201)
def add_entry(payload: EntryCreate, session: Database, user: CurrentUser) -> EntryResponse:
    details = get_anime_details(payload.anime_url)
    return service.add_entry(session, user.id, payload, details)


@router.get("/categories")
def get_categories(
    session: Database, user: CurrentUser, status: WatchStatus | None = None
) -> list[CategoryResponse]:
    return service.list_categories(session, user.id, status)


@router.post("/categories", status_code=201)
def create_category(
    payload: CategoryCreate, session: Database, user: CurrentUser
) -> CategoryResponse:
    return service.create_category(session, user.id, payload)


@router.patch("/categories/{category_id}")
def rename_category(
    category_id: int, payload: CategoryName, session: Database, user: CurrentUser
) -> CategoryResponse:
    return service.rename_category(session, user.id, category_id, payload.name)


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(category_id: int, session: Database, user: CurrentUser) -> None:
    service.delete_category(session, user.id, category_id)


@router.patch("/{entry_id}")
def update_entry(
    entry_id: int, payload: EntryUpdate, session: Database, user: CurrentUser
) -> EntryResponse:
    return service.update_entry(session, user.id, entry_id, payload)


@router.delete("/{entry_id}", status_code=204)
def delete_entry(entry_id: int, session: Database, user: CurrentUser) -> None:
    service.delete_entry(session, user.id, entry_id)


@router.put("/{entry_id}/anime/{anime_url}")
def link_anime(
    entry_id: int, anime_url: Annotated[str, Path(pattern=r"^[1-9][0-9]{0,9}$")],
    session: Database, user: CurrentUser,
) -> EntryResponse:
    return service.link_anime(session, user.id, entry_id, anime_url)


@router.post("/{entry_id}/refresh")
def refresh_anime(entry_id: int, session: Database, user: CurrentUser) -> EntryResponse:
    return service.refresh_anime(session, user.id, entry_id)
