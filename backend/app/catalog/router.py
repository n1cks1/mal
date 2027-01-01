from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query

from app.catalog import service
from app.catalog.schema import AnimeDetails, AnimeSearchResult, RelatedWork, YummyRating
from app.integrations import yummyanime

router = APIRouter(prefix="/catalog", tags=["catalog"])


@router.get("/search")
def search_anime(
    q: Annotated[str, Query(min_length=1, max_length=100)],
    anime_list: bool = False,
) -> list[AnimeSearchResult]:
    query = q.strip()
    if not query:
        raise HTTPException(status_code=422, detail="Введите название тайтла")

    return service.search_anime(query, anime_list=anime_list)


@router.get("/anime/{anime_url}")
def get_anime_details(
    anime_url: Annotated[str, Path(pattern=r"^[1-9][0-9]{0,9}$")],
) -> AnimeDetails:
    return service.get_anime_details(anime_url)


@router.get("/anime/{anime_url}/related")
def get_related(
    anime_url: Annotated[str, Path(pattern=r"^[1-9][0-9]{0,9}$")],
) -> list[RelatedWork]:
    return service.get_related(anime_url)


@router.get("/anime/{anime_url}/authors")
def get_original_creators(
    anime_url: Annotated[str, Path(pattern=r"^[1-9][0-9]{0,9}$")],
) -> list[str]:
    return service.get_original_creators(anime_url)


@router.get("/ratings/yummyanime/{mal_id}")
def get_yummyanime_rating(mal_id: Annotated[int, Path(gt=0)]) -> YummyRating | None:
    return yummyanime.get_rating(mal_id)
