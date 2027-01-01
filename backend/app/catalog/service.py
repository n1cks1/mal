from datetime import UTC, datetime, timedelta
import re
from urllib.parse import urljoin

from fastapi import HTTPException
from sqlalchemy import func, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.catalog.models import AnimeBase
from app.catalog.schema import AnimeDetails, AnimeSearchResult, RelatedWork
from app.integrations import shikimori

SOURCE = "shikimori"


def parse_summary(raw: dict) -> AnimeSearchResult:
    anime_id = raw["id"]
    if type(anime_id) is not int or anime_id <= 0:
        raise ValueError("Invalid id")
    status = raw["status"]
    total = raw.get("episodes") or None
    released = raw.get("episodes_aired")
    if status == "released" and total is not None:
        released = total
    elif status == "anons":
        released = 0
    elif total is not None and released is not None:
        released = min(released, total)
    image = (raw.get("image") or {}).get("original")
    date = raw.get("aired_on")
    return AnimeSearchResult(
        external_id=str(anime_id),
        anime_url=str(anime_id),
        title=raw.get("russian") or raw["name"],
        poster_url=urljoin(shikimori.ORIGIN, image) if image else None,
        year=int(date[:4]) if date else None,
        episodes_total=total,
        episodes_released=released,
        airing_status=status,
    )


def search_anime(query: str, *, anime_list: bool = False) -> list[AnimeSearchResult]:
    results = shikimori.search_anime(query, anime_list=anime_list)
    if not isinstance(results, list):
        raise HTTPException(502, "Некорректный ответ Shikimori")
    summaries = []
    for item in results:
        try:
            summaries.append(parse_summary(item))
        except (ValueError, KeyError, TypeError, AttributeError):
            continue
    if results and not summaries:
        raise HTTPException(502, "Некорректный ответ Shikimori")
    return summaries


def _season(aired_on: str | None) -> str | None:
    if not aired_on or len(aired_on) < 7:
        return None
    month = int(aired_on[5:7])
    if not 1 <= month <= 12:
        return None
    return ("зима", "весна", "лето", "осень")[month % 12 // 3]


def get_anime_details(anime_url: str) -> AnimeDetails:
    raw = shikimori.get_anime_details(anime_url)
    try:
        summary = parse_summary(raw)
        if summary.external_id != anime_url:
            raise ValueError("Unexpected id")
        description = re.sub(r"\[/?[a-z]+(?:=[^\]]*)?\]", "", raw.get("description") or "")
        score = float(raw.get("score") or 0)
        mal_score = float(raw.get("mal_score") or 0)
        return AnimeDetails(
            score=score if 0 < score <= 10 else None,
            mal_score=mal_score if 0 < mal_score <= 10 else None,
            myanimelist_id=raw.get("myanimelist_id") or None,
            season=_season(raw.get("aired_on")),
            **summary.model_dump(),
            description=description or None,
            studios=[studio["name"] for studio in raw.get("studios") or [] if studio.get("name")],
            genres=[genre.get("russian") or genre["name"] for genre in raw.get("genres") or []],
        )
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        raise HTTPException(502, "Некорректный ответ Shikimori") from exc


def get_related(anime_url: str) -> list[RelatedWork]:
    items = shikimori.get_related(anime_url)
    try:
        works = []
        for item in items:
            work = item.get("anime")
            if not work:
                continue
            image = (work.get("image") or {}).get("preview")
            date = work.get("aired_on")
            works.append(RelatedWork(
                id=work["id"],
                title=work.get("russian") or work["name"],
                airing_status=work.get("status"),
                relation_type=item["relation"],
                relation=item.get("relation_russian") or item["relation"],
                poster_url=urljoin(shikimori.ORIGIN, image) if image else None,
                year=int(date[:4]) if date else None,
            ))
        return works
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        raise HTTPException(502, "Некорректный ответ Shikimori") from exc


def get_original_creators(anime_url: str) -> list[str]:
    roles = shikimori.get_anime_roles(anime_url)
    try:
        authors = []
        for role in roles:
            person = role.get("person")
            if person and "Original Creator" in role["roles"]:
                name = person.get("russian") or person.get("name")
                if name and name not in authors:
                    authors.append(name)
        return authors
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        raise HTTPException(502, "Некорректный ответ Shikimori") from exc


def needs_refresh(anime: AnimeBase) -> bool:
    if anime.source != SOURCE or (anime.airing_status == "released" and anime.episodes_total):
        return False
    return anime.checked_at is None or anime.checked_at < datetime.now(UTC) - timedelta(hours=1)


def update_summary(session: Session, summary: AnimeSearchResult, started: datetime):
    # An individual lookup may have refreshed the same title during the batch.
    statement = update(AnimeBase).where(
        AnimeBase.source == SOURCE,
        AnimeBase.external_id == summary.external_id,
        AnimeBase.checked_at.is_(None) | (AnimeBase.checked_at <= started),
    ).values(
        title=summary.title,
        anime_url=summary.anime_url,
        poster_url=func.coalesce(summary.poster_url, AnimeBase.poster_url),
        episodes_total=summary.episodes_total,
        episodes_released=summary.episodes_released,
        airing_status=summary.airing_status,
        checked_at=datetime.now(UTC),
    )
    session.execute(statement)


def get_or_create_anime(session: Session, details: AnimeDetails) -> AnimeBase:
    values = dict(
        anime_url=details.anime_url,
        title=details.title,
        poster_url=details.poster_url,
        episodes_total=details.episodes_total,
        episodes_released=details.episodes_released,
        airing_status=details.airing_status,
        checked_at=datetime.now(UTC),
    )
    statement = (
        insert(AnimeBase)
        .values(source=SOURCE, external_id=details.external_id, **values)
        .on_conflict_do_update(
            constraint="uq_anime_source_external_id",
            set_={**values, "poster_url": func.coalesce(details.poster_url, AnimeBase.poster_url)},
        )
        .returning(AnimeBase)
    )
    return session.scalars(statement, execution_options={"populate_existing": True}).one()
