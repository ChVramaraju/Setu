from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed environment configuration for Setu API.

    Secrets are read strictly from environment / .env server-side and never logged.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "setu-api"
    app_env: str = "development"
    log_level: str = "INFO"
    api_v1_prefix: str = "/api/v1"
    cors_origins: str = "http://localhost:3000,http://localhost:3010"

    # Database (PostgreSQL / Supabase Session Pooler w/ SSL)
    database_url: str = ""
    db_pool_min_size: int = 1
    db_pool_max_size: int = 10
    db_command_timeout_seconds: float = 15.0

    # Supabase Auth & PostgREST / Storage (publishable key only on user paths)
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    jwt_issuer: str = ""
    jwt_audience: str = "authenticated"

    # AI / Provider credentials (server-side only)
    sarvam_api_key: str = ""
    sarvam_base_url: str = "https://api.sarvam.ai"
    gemini_api_key: str = ""
    hf_api_token: str = ""

    # Async jobs & notifications (optional)
    redis_url: str = ""
    resend_api_key: str = ""
    email_from: str = ""
    n8n_webhook_url: str = ""

    # Storage & safety limits
    storage_max_upload_bytes: int = 26_214_400  # 25 MiB
    rate_limit_default_per_min: int = 120
    rate_limit_ai_per_min: int = 25

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def jwks_url(self) -> str:
        base = self.supabase_url.rstrip("/")
        return f"{base}/auth/v1/.well-known/jwks.json" if base else ""

    @property
    def rest_url(self) -> str:
        base = self.supabase_url.rstrip("/")
        return f"{base}/rest/v1" if base else ""

    @property
    def storage_url(self) -> str:
        base = self.supabase_url.rstrip("/")
        return f"{base}/storage/v1" if base else ""

    @property
    def expected_issuer(self) -> str:
        if self.jwt_issuer.strip():
            return self.jwt_issuer.strip()
        base = self.supabase_url.rstrip("/")
        return f"{base}/auth/v1" if base else ""

    @property
    def auth_configured(self) -> bool:
        return bool(self.supabase_url.strip())

    @property
    def postgrest_configured(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_anon_key.strip())

    @property
    def db_configured(self) -> bool:
        return bool(self.database_url.strip())

    @property
    def sarvam_configured(self) -> bool:
        return bool(self.sarvam_api_key.strip())

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())

    @property
    def email_configured(self) -> bool:
        return bool(self.resend_api_key.strip() and self.email_from.strip())

    @property
    def redis_configured(self) -> bool:
        return bool(self.redis_url.strip())

    @property
    def storage_signing_configured(self) -> bool:
        return bool(self.supabase_url.strip() and self.supabase_service_role_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
