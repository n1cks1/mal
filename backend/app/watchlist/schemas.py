from datetime import datetime
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, PositiveInt, StringConstraints, model_validator


class WatchStatus(StrEnum):
    planned = "planned"
    watching = "watching"
    rewatching = "rewatching"
    completed = "completed"
    on_hold = "on_hold"
    dropped = "dropped"


class CategoryName(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]


class CategoryCreate(CategoryName):
    status: WatchStatus | None = None


class CategoryResponse(CategoryCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int


class CollectionFields(BaseModel):
    global_category_id: PositiveInt | None = None
    global_category_ids: list[PositiveInt] = Field(default_factory=list)

    @model_validator(mode="after")
    def normalize_collections(self):
        if "global_category_id" in self.model_fields_set:
            if "global_category_ids" in self.model_fields_set:
                raise ValueError("Укажите один способ выбора подборок")
            self.global_category_ids = [self.global_category_id] if self.global_category_id else []
        elif "global_category_ids" not in self.model_fields_set:
            return self
        self.global_category_ids = sorted(set(self.global_category_ids))
        return self


class EntryCreate(CollectionFields):
    model_config = ConfigDict(extra="forbid")
    anime_url: str = Field(pattern=r"^[1-9][0-9]{0,9}$")
    status: WatchStatus = WatchStatus.planned
    rewatch_number: int | None = Field(default=None, ge=0, le=2147483647)
    episodes_watched: int = Field(default=0, ge=0, le=2147483647)
    category_id: PositiveInt | None = None


class EntryUpdate(CollectionFields):
    add_global_category_id: PositiveInt | None = None
    remove_global_category_id: PositiveInt | None = None
    model_config = ConfigDict(extra="forbid")
    status: WatchStatus | None = None
    rewatch_number: int | None = Field(default=None, ge=0, le=2147483647)
    episodes_watched: int | None = Field(default=None, ge=0, le=2147483647)
    category_id: PositiveInt | None = None

    @model_validator(mode="after")
    def validate_changes(self):
        if not self.model_fields_set:
            raise ValueError("Укажите хотя бы одно поле")
        collection_fields = {"global_category_ids", "add_global_category_id", "remove_global_category_id"}
        if len(collection_fields & self.model_fields_set) > 1:
            raise ValueError("Укажите один способ выбора подборок")
        for field in ("status", "episodes_watched", "add_global_category_id", "remove_global_category_id"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} не может быть null")
        return self


class AnimeSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    external_id: str
    anime_url: str | None
    title: str
    poster_url: str | None
    episodes_total: int | None
    episodes_released: int | None
    airing_status: str | None
    checked_at: datetime | None
    source: str


class EntryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    anime_id: int
    anime: AnimeSummary
    status: str
    rewatch_number: int | None
    episodes_watched: int
    category_id: int | None
    global_category_id: int | None
    global_category_ids: list[int]
    created_at: datetime
    updated_at: datetime
