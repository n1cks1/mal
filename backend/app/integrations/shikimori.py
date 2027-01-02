import httpx
from fastapi import HTTPException

from app.config import settings
from app.integrations.limits import pause_requests, reserve_request

ORIGIN = "https://shikimori.io"


def _get(path: str, *, background: bool = False, **params):
    reserve_request(background)
    try:
        response = httpx.get(
            f"{ORIGIN}/api/animes{path}",
            params=params,
            headers={"User-Agent": settings.shikimori_user_agent},
            timeout=8.0,
        )
        response.raise_for_status()
        return response.json()
    except httpx.TimeoutException as exc:
        raise HTTPException(504, "Shikimori не ответил вовремя") from exc
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(404, "Аниме не найдено") from exc
        if exc.response.status_code == 429:
            pause_requests()
            raise HTTPException(429, "Превышен лимит Shikimori. Повторите позже.") from exc
        raise HTTPException(502, "Ошибка при обращении к Shikimori") from exc
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(502, "Ошибка при обращении к Shikimori") from exc


def search_anime(query: str, *, anime_list: bool = False):
    if anime_list:
        # Filter before the upstream result limit, so promos do not occupy useful slots.
        return _get("", search=query, limit=20, kind="tv,movie,ova,ona,special,tv_special")
    return _get("", search=query, limit=20)


def get_anime_batch(ids: list[str]):
    return _get("", background=True, ids=",".join(ids), limit=len(ids))


def get_anime_details(anime_id: str):
    return _get(f"/{anime_id}")


def get_anime_roles(anime_id: str):
    return _get(f"/{anime_id}/roles")


def get_related(anime_id: str):
    return _get(f"/{anime_id}/related")
