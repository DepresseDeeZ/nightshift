from functools import lru_cache
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEV_DEFAULT_DB_URL = (
    "postgresql+psycopg://nightshift_app:nightshift_app_dev_only@postgres:5432/nightshift"
)
_DEV_DEFAULT_OWNER_URL = (
    "postgresql+psycopg://nightshift_owner:nightshift_owner_dev_only@postgres:5432/nightshift"
)


def normalize_pg_url(url: str) -> str:
    stripped = url.strip().strip('"').strip("'")
    if stripped.startswith("postgres://"):
        return "postgresql+psycopg://" + stripped[len("postgres://") :]
    if stripped.startswith("postgresql://"):
        return "postgresql+psycopg://" + stripped[len("postgresql://") :]
    return stripped


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", ".env.local", "../.env", "../.env.local"),
        extra="ignore",
    )

    app_env: Literal["development", "test", "production"] = "development"
    database_url: str = _DEV_DEFAULT_DB_URL
    database_owner_url: str = _DEV_DEFAULT_OWNER_URL
    database_url_unpooled: str = ""
    database_test_url: str = (
        "postgresql+psycopg://nightshift_app:nightshift_app_dev_only@postgres:5432/nightshift_test"
    )
    database_test_owner_url: str = (
        "postgresql+psycopg://nightshift_owner:nightshift_owner_dev_only@postgres:5432/nightshift_test"
    )
    jwt_secret_key: str = "dev-only-jwt-secret-change-in-production-32chars"
    mfa_encryption_key: str = "dev-only-mfa-key-seed-change-in-production"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    seed_demo_data: bool = True
    rate_limit_auth_per_minute: int = 10
    rate_limit_api_per_minute: int = 120
    llm_provider: Literal["mock", "openai_compatible"] = "mock"
    llm_model: str = "mock-soc-v1"
    llm_api_key: str = ""
    llm_base_url: str = ""
    cors_origins: str = "http://localhost:3000,http://localhost:5173,https://nightshift.umangraval.me"

    @model_validator(mode="after")
    def normalize_urls_and_validate_safety(self) -> "Settings":
        self.database_url = normalize_pg_url(self.database_url)
        self.database_owner_url = normalize_pg_url(self.database_owner_url)
        self.database_test_url = normalize_pg_url(self.database_test_url)
        self.database_test_owner_url = normalize_pg_url(self.database_test_owner_url)
        if self.database_url_unpooled:
            self.database_url_unpooled = normalize_pg_url(self.database_url_unpooled)
            if self.database_owner_url == _DEV_DEFAULT_OWNER_URL:
                self.database_owner_url = self.database_url_unpooled
        elif self.database_owner_url == _DEV_DEFAULT_OWNER_URL and (
            self.database_url != _DEV_DEFAULT_DB_URL
        ):
            self.database_owner_url = self.database_url

        if self.app_env == "production":
            if "dev-only" in self.jwt_secret_key or len(self.jwt_secret_key) < 32:
                raise ValueError("Production JWT_SECRET_KEY must be strong and non-default")
            if "dev-only" in self.mfa_encryption_key or len(self.mfa_encryption_key) < 32:
                raise ValueError("Production MFA_ENCRYPTION_KEY must be strong and non-default")
            if self.seed_demo_data:
                raise ValueError("SEED_DEMO_DATA must be false in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
