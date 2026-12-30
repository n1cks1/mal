from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    StringConstraints,
    field_validator,
)


class DeleteAccountRequest(BaseModel):
    password: SecretStr


class FavoriteListPreference(BaseModel):
    favorite_list: Literal["anime"] | None


class UserProfileResponse(FavoriteListPreference):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    display_name: str
    avatar_url: str | None = Field(validation_alias="avatar_path")
    created_at: datetime
    updated_at: datetime

    @field_validator("avatar_url", mode="before")
    @classmethod
    def build_avatar_url(cls, value: str | None) -> str | None:
        if value is None:
            return None

        return f"/media/{value}"


def validate_display_name(value: str) -> str:
    if any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in value):
        raise ValueError("Имя не должно содержать управляющие символы")
    return value


DisplayName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=3, max_length=50),
    AfterValidator(validate_display_name),
]


class UpdateProfileRequest(BaseModel):
    display_name: DisplayName


class ChangePasswordRequest(BaseModel):
    current_password: SecretStr
    new_password: SecretStr = Field(min_length=6, max_length=32)
