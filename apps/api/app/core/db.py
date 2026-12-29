import asyncio
import json
import ssl
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

import asyncpg  # type: ignore[import-untyped]
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import Settings
from app.core.errors import ApiAppError
from app.core.logging import get_logger

logger = get_logger("db")


def _normalize_dsn_pair(raw_url: str) -> tuple[str, str, bool]:
    """Normalize DSN for BOTH asyncpg and SQLAlchemy, stripping unsupported query params."""
    parsed = urlparse(raw_url.strip())
    query = parse_qs(parsed.query)
    sslmode = (query.pop("sslmode", [""])[0] or "").lower()
    # Supabase pooler query flags break asyncpg DSN parsing if left in place.
    query.pop("pgbouncer", None)
    is_supabase = (
        "supabase.com" in (parsed.hostname or "") or "supabase.co" in (parsed.hostname or "")
    )
    if sslmode == "disable":
        use_ssl = False
    elif sslmode in ("require", "verify-ca", "verify-full"):
        use_ssl = True
    else:
        use_ssl = is_supabase
    clean_query = urlencode({k: v[0] for k, v in query.items()})
    asyncpg_url = urlunparse(parsed._replace(scheme="postgresql", query=clean_query))
    sa_url = urlunparse(parsed._replace(scheme="postgresql+asyncpg", query=clean_query))
    return asyncpg_url, sa_url, use_ssl


def _normalize_sqlalchemy_url(raw_url: str) -> tuple[str, bool]:
    """Backward-compatible helper returning `(sqlalchemy_asyncpg_url, use_ssl)`."""
    _, sa_url, use_ssl = _normalize_dsn_pair(raw_url)
    return sa_url, use_ssl


def _build_ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    ctx.check_hostname = True
    ctx.verify_mode = ssl.CERT_REQUIRED
    return ctx


def _validate_user_uuid(user_id: str) -> str:
    try:
        return str(uuid.UUID(user_id))
    except ValueError as exc:
        raise ApiAppError(
            code="INVALID_TOKEN_CLAIMS",
            message="Authenticated subject is not a valid UUID.",
            status_code=401,
        ) from exc


def translate_postgres_error(exc: Exception) -> ApiAppError:
    """Map PostgreSQL/asyncpg error codes to safe structured API errors."""
    sqlstate = getattr(exc, "sqlstate", None)
    if sqlstate == "42501":
        return ApiAppError(
            code="FORBIDDEN",
            message="You do not have permission to perform this action.",
            status_code=403,
        )
    if sqlstate == "23505":
        return ApiAppError(
            code="CONFLICT",
            message="A matching record already exists.",
            status_code=409,
        )
    if sqlstate in ("23514", "22007", "22P02"):
        return ApiAppError(
            code="VALIDATION_ERROR",
            message="Submitted data violated database validation rules.",
            status_code=400,
        )
    if sqlstate == "23503":
        return ApiAppError(
            code="REFERENCE_NOT_FOUND",
            message="Referenced record does not exist or is inaccessible.",
            status_code=404,
        )
    logger.error(
        "Database query failed",
        extra={"context": {"errorType": type(exc).__name__, "sqlstate": sqlstate}},
    )
    return ApiAppError(
        code="DATABASE_ERROR",
        message="Database operation failed.",
        status_code=500,
        retryable=False,
    )


class DatabasePool:
    """Async PostgreSQL pool (asyncpg + lazy SQLAlchemy 2.0 ORM) with RLS claim scoping."""

    def __init__(self) -> None:
        self._pool: asyncpg.Pool | None = None
        self._engine: AsyncEngine | None = None
        self._sessionmaker: async_sessionmaker[AsyncSession] | None = None
        self._sa_url: str = ""
        self._ssl_ctx: ssl.SSLContext | None = None
        self._settings: Settings | None = None
        self._last_error: str | None = None

    async def connect(self, settings: Settings) -> None:
        if not settings.db_configured:
            return

        self._settings = settings
        asyncpg_url, sa_url, use_ssl = _normalize_dsn_pair(settings.database_url)
        self._sa_url = sa_url
        self._ssl_ctx = _build_ssl_context() if use_ssl else None

        try:
            # Keep single active pool by default so we don't double Supabase connection footprint.
            self._pool = await asyncpg.create_pool(
                dsn=asyncpg_url,
                min_size=settings.db_pool_min_size,
                max_size=settings.db_pool_max_size,
                command_timeout=settings.db_command_timeout_seconds,
                max_inactive_connection_lifetime=300.0,
                ssl=self._ssl_ctx,
                statement_cache_size=0,  # safe with Supabase Transaction & Session poolers
            )
            self._last_error = None
            logger.info("PostgreSQL async pool established", extra={"context": {"ssl": use_ssl}})
        except Exception as exc:
            self._last_error = type(exc).__name__
            logger.error(
                "PostgreSQL connection failed during startup",
                extra={"context": {"errorType": self._last_error, "ssl": use_ssl}},
            )
            await self.close()

    def _ensure_orm(self) -> async_sessionmaker[AsyncSession]:
        if self._sessionmaker is not None:
            return self._sessionmaker
        if not self._sa_url or self._settings is None:
            raise ApiAppError(
                code="DATABASE_NOT_CONFIGURED",
                message="Direct PostgreSQL connection is not configured yet (DATABASE_URL empty).",
                status_code=503,
                retryable=False,
            )
        connect_args: dict[str, object] = {
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
            "command_timeout": self._settings.db_command_timeout_seconds,
            "timeout": 10.0,
        }
        if self._ssl_ctx is not None:
            connect_args["ssl"] = self._ssl_ctx
        self._engine = create_async_engine(
            self._sa_url,
            pool_pre_ping=True,
            pool_recycle=300,
            pool_timeout=10,
            pool_size=self._settings.db_pool_min_size,
            max_overflow=max(1, self._settings.db_pool_max_size - self._settings.db_pool_min_size),
            connect_args=connect_args,
        )
        self._sessionmaker = async_sessionmaker(self._engine, expire_on_commit=False)
        return self._sessionmaker

    async def close(self) -> None:
        if self._pool is not None:
            await self._pool.close()
            self._pool = None
        if self._engine is not None:
            await self._engine.dispose()
            self._engine = None
        self._sessionmaker = None

    @property
    def is_connected(self) -> bool:
        return self._pool is not None

    @property
    def orm_ready(self) -> bool:
        return self._sessionmaker is not None or bool(self._sa_url)

    @property
    def last_error(self) -> str | None:
        return self._last_error

    async def ping(self) -> bool:
        if self._pool is None:
            return False
        try:
            async with asyncio.timeout(5.0):
                async with self._pool.acquire() as conn:
                    val = await conn.fetchval("SELECT 1")
                    return bool(val == 1)
        except Exception as exc:
            logger.warning(
                "PostgreSQL health ping failed",
                extra={"context": {"errorType": type(exc).__name__}},
            )
            return False

    @asynccontextmanager
    async def user_scoped_tx(self, user_id: str) -> AsyncIterator[asyncpg.Connection]:
        """Acquire an asyncpg transaction scoped to `authenticated` role + JWT `sub` claim."""
        if self._pool is None:
            raise ApiAppError(
                code="DATABASE_NOT_CONFIGURED",
                message="Direct PostgreSQL connection is not configured yet (DATABASE_URL empty).",
                status_code=503,
                retryable=False,
            )
        safe_uid = _validate_user_uuid(user_id)
        claims = json.dumps({"sub": safe_uid, "role": "authenticated"})
        async with self._pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute("SET LOCAL ROLE authenticated")
                await conn.execute("SELECT set_config('request.jwt.claims', $1, true)", claims)
                yield conn

    @asynccontextmanager
    async def user_scoped_session(self, user_id: str) -> AsyncIterator[AsyncSession]:
        """Acquire a SQLAlchemy 2.0 AsyncSession scoped to `authenticated` + JWT `sub` claim."""
        sessionmaker = self._ensure_orm()
        safe_uid = _validate_user_uuid(user_id)
        claims = json.dumps({"sub": safe_uid, "role": "authenticated"})
        async with sessionmaker() as session:
            async with session.begin():
                await session.execute(text("SET LOCAL ROLE authenticated"))
                await session.execute(
                    text("SELECT set_config('request.jwt.claims', :claims, true)"),
                    {"claims": claims},
                )
                yield session


db_pool = DatabasePool()
