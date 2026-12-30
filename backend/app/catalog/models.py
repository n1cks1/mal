from datetime import datetime

from sqlalchemy import DateTime, String, UniqueConstraint
from sqlalchemy.orm import mapped_column
from sqlalchemy.orm.base import Mapped

from app.db import Base


class AnimeBase(Base):
    __tablename__ = "anime"
    __table_args__ = (
        UniqueConstraint("source", "external_id", name="uq_anime_source_external_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[str] = mapped_column(String(32))
    external_id: Mapped[str] = mapped_column(String(64))
    anime_url: Mapped[str | None]
    title: Mapped[str]
    poster_url: Mapped[str | None]
    episodes_total: Mapped[int | None]
    episodes_released: Mapped[int | None]
    airing_status: Mapped[str | None] = mapped_column(String(16))
    checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
