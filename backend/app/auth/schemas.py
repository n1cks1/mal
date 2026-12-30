from pydantic import BaseModel, Field, PositiveInt, SecretStr, StrictBool

from app.users.schema import DisplayName


class AuthRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: SecretStr = Field(min_length=6, max_length=32)


class LoginRequest(AuthRequest):
    expected_user_id: PositiveInt | None = None


class RefreshRequest(BaseModel):
    user_id: PositiveInt
    active: StrictBool = False


class RegisterRequest(AuthRequest):
    display_name: DisplayName


class UserResponse(BaseModel):
    id: int
    username: str


class TokenResponse(BaseModel):
    access_token: str
    type_token: str = "bearer"
