from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    jwt_secret: SecretStr
    database_url: str
    redis_url: str = "redis://127.0.0.1:6379/0"
    shikimori_user_agent: str = "MAL-anime-tracker/1.0"
    yummyanime_application: SecretStr | None = None
    media_dir: Path = Path("media")


settings = Settings()
