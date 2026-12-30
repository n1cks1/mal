from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class UserBase(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    hash_password: Mapped[str] = mapped_column(Text)

    display_name: Mapped[str] = mapped_column(String(50))
    avatar_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    favorite_list: Mapped[str | None] = mapped_column(String(16))
