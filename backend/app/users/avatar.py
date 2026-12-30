import logging
from io import BytesIO
from pathlib import Path
from typing import BinaryIO
from uuid import uuid4

from PIL import Image, UnidentifiedImageError

from app.config import settings

logger = logging.getLogger(__name__)

MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_DIMENSION = 4096

ALLOWED_FORMATS = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
}


class InvalidAvatarError(ValueError):
    pass


def save_avatar(file: BinaryIO) -> str:
    content = file.read(MAX_FILE_SIZE + 1)

    if len(content) > MAX_FILE_SIZE:
        raise InvalidAvatarError("Размер изображения превышает 5 МБ")

    try:
        with Image.open(BytesIO(content)) as image:
            extension = ALLOWED_FORMATS.get(image.format)

            if extension is None:
                raise InvalidAvatarError("Недопустимый формат изображения")

            if max(image.size) > MAX_DIMENSION:
                raise InvalidAvatarError("Слишком большое разрешение изображения")

            image.load()

    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise InvalidAvatarError("Некорректное изображение") from exc

    relative_path = Path("avatars") / f"{uuid4()}{extension}"
    destination = settings.media_dir / relative_path

    destination.parent.mkdir(parents=True, exist_ok=True)

    try:
        destination.write_bytes(content)
    except OSError:
        remove_avatar(relative_path.as_posix())
        raise

    return relative_path.as_posix()


def remove_avatar(avatar_path: str | None) -> None:
    if avatar_path is None:
        return

    try:
        (settings.media_dir / avatar_path).unlink(missing_ok=True)
    except OSError:
        logger.exception("Не удалось удалить аватар %s", avatar_path)
