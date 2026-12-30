import re

import httpx

from app.catalog.schema import YummyRating
from app.config import settings


def get_rating(mal_id: int) -> YummyRating | None:
    headers = {"Accept": "application/json"}
    if settings.yummyanime_application:
        headers["X-Application"] = settings.yummyanime_application.get_secret_value()
    try:
        response = httpx.get(
            "https://api.yani.tv/anime",
            params={"mal_ids": mal_id},
            headers=headers,
            timeout=5.0,
        )
        response.raise_for_status()
        for anime in response.json()["response"]:
            if anime["remote_ids"].get("myanimelist_id") != mal_id:
                continue
            slug = anime["anime_url"]
            if not re.fullmatch(r"[a-zA-Z0-9_-]+", slug):
                continue
            score = float(anime["rating"].get("average") or 0)
            return YummyRating(
                score=score if 0 < score <= 10 else None,
                url=f"https://yani.tv/catalog/item/{slug}",
            )
    except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
        return None
    return None
