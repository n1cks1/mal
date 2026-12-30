from sqlalchemy import Column, Table, ForeignKey, Index, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.catalog.models import AnimeBase
from app.db import Base


class WatchCategory(Base):
    __tablename__ = "watch_category"
    __table_args__ = (
        UniqueConstraint("user_id", "status", "name", name="unique_watch_category"),
        Index("unique_global_category", "user_id", "name", unique=True,
              postgresql_where=text("status IS NULL")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[str | None] = mapped_column(String(16))
    name: Mapped[str] = mapped_column(String(64))


entry_collection = Table(
    "watch_entry_collection", Base.metadata,
    Column("entry_id", ForeignKey("watch_entry.id", ondelete="CASCADE"), primary_key=True),
    Column("category_id", ForeignKey("watch_category.id", ondelete="CASCADE"), primary_key=True, index=True),
)


class WatchEntryBase(Base):
    __tablename__ = "watch_entry"
    __table_args__ = (
        UniqueConstraint("user_id", "anime_id", name="unique_user_anime"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", name="fk_watch_entry_user_id", ondelete="CASCADE")
    )
    anime_id: Mapped[int] = mapped_column(ForeignKey("anime.id"))
    anime: Mapped[AnimeBase] = relationship(lazy="joined")
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("watch_category.id", name="fk_watch_entry_category", ondelete="SET NULL"),
        index=True,
    )
    collections: Mapped[list[WatchCategory]] = relationship(
        secondary=entry_collection, lazy="selectin", order_by=WatchCategory.id, passive_deletes=True,
    )
    status: Mapped[str] = mapped_column(String(16), server_default="planned")
    rewatch_number: Mapped[int | None]
    episodes_watched: Mapped[int] = mapped_column(server_default="0")

    @property
    def global_category_ids(self) -> list[int]:
        return [category.id for category in self.collections]

    @property
    def global_category_id(self) -> int | None:
        return self.collections[0].id if self.collections else None
