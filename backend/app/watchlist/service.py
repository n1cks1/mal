from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.catalog.schema import AnimeDetails
from app.catalog import refresh, service as catalog
from app.watchlist.models import WatchCategory, WatchEntryBase
from app.watchlist.schemas import CategoryCreate, EntryCreate, EntryUpdate, WatchStatus


def list_entries(
    session: Session, user_id: int, status: WatchStatus | None = None,
    category_id: int | None = None, global_category_id: int | None = None,
):
    query = select(WatchEntryBase).where(WatchEntryBase.user_id == user_id)
    if status is not None:
        query = query.where(WatchEntryBase.status == status)
    if category_id is not None:
        query = query.where(WatchEntryBase.category_id == category_id)
    if global_category_id is not None:
        query = query.where(WatchEntryBase.collections.any(WatchCategory.id == global_category_id))
    return list(session.scalars(query.order_by(WatchEntryBase.id)))


def _entry(session: Session, user_id: int, entry_id: int, *, lock=True) -> WatchEntryBase:
    query = (
        select(WatchEntryBase)
        .where(WatchEntryBase.user_id == user_id, WatchEntryBase.id == entry_id)
    )
    if lock:
        query = query.with_for_update(of=WatchEntryBase)
    entry = session.scalar(query, execution_options={"populate_existing": True})
    if entry is None:
        raise HTTPException(404, "Запись не найдена")
    return entry


def _episode_limit(anime):
    if anime.episodes_released is None and anime.airing_status != "ongoing":
        return anime.episodes_total
    return anime.episodes_released


def _validate_progress(watched: int, anime):
    limit = _episode_limit(anime)
    if limit is None and anime.airing_status == "ongoing" and watched:
        raise HTTPException(422, "Число вышедших серий неизвестно. Обновите данные аниме.")
    if limit is not None and watched > limit:
        raise HTTPException(422, f"Доступно эпизодов: {limit}")


def _resolve_progress(
    anime, payload: EntryCreate | EntryUpdate, entry: WatchEntryBase | None = None,
) -> tuple[WatchStatus, int, int | None]:
    previous = entry.status if entry else None
    status = payload.status or previous
    previous_count = entry.episodes_watched if entry else 0
    watched = payload.episodes_watched
    repeats = entry.rewatch_number if entry else None

    if status == WatchStatus.planned and entry and previous != status:
        watched = 0
    elif status == WatchStatus.rewatching and previous != status and watched is None:
        watched = 0
    elif status == WatchStatus.completed and previous != status:
        if anime.airing_status == "released" and anime.episodes_total is not None:
            watched = anime.episodes_total
        if previous == WatchStatus.rewatching:
            if repeats == 2147483647:
                raise HTTPException(422, "Достигнут предел числа повторных просмотров")
            repeats = (repeats or 0) + 1

    if watched is None:
        watched = previous_count
    elif watched != previous_count or not entry:
        _validate_progress(watched, anime)
        if status == WatchStatus.completed and previous == status and watched < previous_count:
            status = WatchStatus.watching
        elif status in (WatchStatus.planned, WatchStatus.watching) and watched > previous_count:
            if anime.airing_status == "released" and watched == anime.episodes_total:
                status = WatchStatus.completed
            else:
                status = WatchStatus.watching

    if status == WatchStatus.rewatching:
        repeats = payload.rewatch_number if payload.rewatch_number is not None else repeats or 0
    elif payload.rewatch_number is not None:
        raise HTTPException(422, "Число повторов можно изменить только в статусе «Пересматриваю»")
    return status, watched, repeats


def _check_categories(session, user_id, payload):
    collection_ids = set(payload.global_category_ids)
    if isinstance(payload, EntryUpdate):
        collection_id = payload.add_global_category_id or payload.remove_global_category_id
        if collection_id:
            collection_ids.add(collection_id)
    ids = collection_ids.copy()
    if payload.category_id:
        ids.add(payload.category_id)
    categories = {key: _category(session, user_id, key) for key in sorted(ids)}
    collections = [categories[key] for key in sorted(collection_ids)]
    if any(item.status is not None for item in collections):
        raise HTTPException(422, "Выберите подборку")
    category = categories.get(payload.category_id)
    if category and category.status is None:
        raise HTTPException(422, "Выберите категорию внутри статуса")
    return category, collections


def add_entry(session: Session, user_id: int, payload: EntryCreate, details: AnimeDetails):
    category, collections = _check_categories(session, user_id, payload)
    anime = catalog.get_or_create_anime(session, details)
    status, watched, repeats = _resolve_progress(anime, payload)
    if category and category.status != status:
        raise HTTPException(422, "Категория относится к другому статусу")
    statement = (
        insert(WatchEntryBase)
        .values(
            user_id=user_id,
            anime_id=anime.id,
            status=status,
            category_id=category.id if category else None,
            episodes_watched=watched,
            rewatch_number=repeats,
        )
        .on_conflict_do_nothing(constraint="unique_user_anime")
        .returning(WatchEntryBase.id)
    )
    entry_id = session.scalar(statement)
    if entry_id is None:
        raise HTTPException(409, "Аниме уже есть в списке")
    entry = session.get(WatchEntryBase, entry_id)
    entry.collections = collections
    session.commit()
    return entry


def update_entry(session: Session, user_id: int, entry_id: int, payload: EntryUpdate):
    changes = payload.model_dump(exclude_unset=True)
    watched = payload.episodes_watched
    if watched:
        current = _entry(session, user_id, entry_id, lock=False)
        anime = current.anime
        limit = _episode_limit(anime)
        if (
            anime.source == catalog.SOURCE
            and watched > current.episodes_watched
            and (limit is None or watched > limit)
            and catalog.needs_refresh(anime)
        ):
            external_id = anime.external_id
            session.rollback()
            summary = refresh.check_episode(external_id)
            _validate_progress(watched, summary)
    category, collections = _check_categories(session, user_id, payload)
    entry = _entry(session, user_id, entry_id)
    status, watched, repeats = _resolve_progress(entry.anime, payload, entry)
    if category and category.status != status:
        raise HTTPException(422, "Категория относится к другому статусу")
    if status != entry.status:
        entry.category_id = None
    entry.status = status
    entry.episodes_watched = watched
    entry.rewatch_number = repeats
    if "category_id" in changes:
        entry.category_id = category.id if category else None
    if "global_category_ids" in changes:
        entry.collections = collections
    elif payload.remove_global_category_id and collections[0] in entry.collections:
        entry.collections.remove(collections[0])
    elif payload.add_global_category_id and collections[0] not in entry.collections:
        entry.collections.append(collections[0])
    session.commit()
    session.refresh(entry)
    return entry


def delete_entry(session: Session, user_id: int, entry_id: int):
    session.delete(_entry(session, user_id, entry_id))
    session.commit()


def list_categories(session: Session, user_id: int, status: WatchStatus | None):
    query = select(WatchCategory).where(WatchCategory.user_id == user_id)
    if status is not None:
        query = query.where(WatchCategory.status == status)
    return list(session.scalars(query.order_by(WatchCategory.id)))


def create_category(session: Session, user_id: int, payload: CategoryCreate):
    statement = (
        insert(WatchCategory)
        .values(user_id=user_id, status=payload.status, name=payload.name)
        .on_conflict_do_nothing()
        .returning(WatchCategory.id)
    )
    category_id = session.scalar(statement)
    if category_id is None:
        raise HTTPException(409, "Категория уже существует")
    session.commit()
    return session.get(WatchCategory, category_id)


def _category(session: Session, user_id: int, category_id: int):
    category = session.scalar(
        select(WatchCategory)
        .where(WatchCategory.user_id == user_id, WatchCategory.id == category_id)
        .with_for_update()
    )
    if category is None:
        raise HTTPException(404, "Категория не найдена")
    return category


def rename_category(session: Session, user_id: int, category_id: int, name: str):
    category = _category(session, user_id, category_id)
    category.name = name
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if getattr(exc.orig, "sqlstate", None) == "23505":
            raise HTTPException(409, "Категория уже существует") from exc
        raise
    session.refresh(category)
    return category


def delete_category(session: Session, user_id: int, category_id: int):
    session.delete(_category(session, user_id, category_id))
    session.commit()


def refresh_anime(session: Session, user_id: int, entry_id: int):
    entry = _entry(session, user_id, entry_id, lock=False)
    if entry.anime.source != catalog.SOURCE:
        raise HTTPException(422, "Сначала привяжите аниме к Shikimori")
    details = catalog.get_anime_details(entry.anime.external_id)
    catalog.get_or_create_anime(session, details)
    session.commit()
    return _entry(session, user_id, entry_id, lock=False)


def link_anime(session: Session, user_id: int, entry_id: int, anime_url: str):
    entry = _entry(session, user_id, entry_id, lock=False)
    if entry.anime.source == catalog.SOURCE:
        raise HTTPException(409, "Аниме уже привязано к Shikimori")
    details = catalog.get_anime_details(anime_url)
    anime = catalog.get_or_create_anime(session, details)
    entry = _entry(session, user_id, entry_id)
    if entry.anime.source == catalog.SOURCE:
        raise HTTPException(409, "Аниме уже привязано к Shikimori")
    _validate_progress(entry.episodes_watched, anime)
    entry.anime = anime
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if getattr(exc.orig, "sqlstate", None) == "23505":
            raise HTTPException(409, "Аниме уже есть в списке") from exc
        raise
    session.refresh(entry)
    return entry
