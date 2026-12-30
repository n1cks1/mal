from pydantic import BaseModel, Field


class AnimeSearchResult(BaseModel):
    external_id: str
    anime_url: str
    title: str
    poster_url: str | None = None
    year: int | None = None
    episodes_total: int | None = Field(default=None, gt=0)
    episodes_released: int | None = Field(default=None, ge=0)
    airing_status: str


class AnimeDetails(AnimeSearchResult):
    score: float | None = Field(default=None, gt=0, le=10)
    mal_score: float | None = Field(default=None, gt=0, le=10)
    myanimelist_id: int | None = Field(default=None, gt=0)
    season: str | None = None
    description: str | None = None
    genres: list[str]
    studios: list[str] = Field(default_factory=list)


class RelatedWork(BaseModel):
    id: int
    title: str
    relation: str
    relation_type: str
    airing_status: str | None
    poster_url: str | None
    year: int | None


class YummyRating(BaseModel):
    score: float | None = Field(default=None, gt=0, le=10)
    url: str
