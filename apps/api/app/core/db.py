import json
import ssl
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


def _normalize_sqlalchemy_url(raw_url: str) -> tuple[str, bool]:
    """Convert standard `postgresql://` DSN to `postgresql+asyncpg://` & strip sslmode."""
    parsed = urlparse(raw_url.strip())
    scheme = parsed.scheme
    if scheme in ("postgres", "postgresql"):
        scheme = "postgresql+asyncpg"
    query = parse_qs(parsed.query)
    sslmode = (query.pop("sslmode", [""])[0] or "").lower()
    use_ssl = sslmode in ("require", "verify-ca", "verify-full") or (
        "supabase.com" in (parsed.hostname or "") or "supabase.co" in (parsed.hostname or "")
    )
    clean_query = urlencode({k: v[0] for k, v in query.items()})
    return urlunparse(parsed._replace(scheme=scheme, query=clean_query)), use_ssl


def _build_ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    ctx.check_hostname = True
    ctx.verify_mode = ssl.CERT_REQUIRED
    return ctx


class DatabasePool:
    """Dual-interface async PostgreSQL pool (asyncpg + SQLAlchemy 2.0) with RLS claim scoping."""

    def __init__(self) -> None:
        self._pool: asyncpg.Pool | None = None
        self._engine: AsyncEngine | None = None
        self._sessionmaker: async_sessionmaker[AsyncSession] | None = None

    async def connect(self, settings: Settings) -> None:
        if not settings.db_configured:
            return

        dsn = settings.database_url.strip()
        sa_url, use_ssl = _normalize_sqlalchemy_url(dsn)
        ssl_ctx = _build_ssl_context() if use_ssl else None

        try:
            self._pool = await asyncpg.create_pool(
                dsn=dsn,
                min_size=settings.db_pool_min_size,
                max_size=settings.db_pool_max_size,
                command_timeout=settings.db_command_timeout_seconds,
                ssl=ssl_ctx,
                statement_cache_size=0,  # safe with Supabase Transaction & Session poolers
            )
            connect_args: dict[str, object] = {"statement_cache_size": 0}
            if ssl_ctx is not None:
                connect_args["ssl"] = ssl_ctx
            self._engine = create_async_engine(
                sa_url,
                pool_pre_ping=True,
                pool_size=settings.db_pool_min_size,
                max_overflow=max(1, settings.db_pool_max_size - settings.db_pool_min_size),
                connect_args=connect_args,
            )
            self._sessionmaker = async_sessionmaker(self._engine, expire_on_commit=False)
            logger.info("PostgreSQL async pool established", extra={"context": {"ssl": use_ssl}})
        except Exception as exc:
            logger.error(
                "PostgreSQL connection failed during startup",
                extra={"context": {"errorType": type(exc).__name__}},
            )
            await self.close()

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
        return self._sessionmaker is not None

    async def ping(self) -> bool:
        if self._pool is None:
            return False
        async with self._pool.acquire() as conn:
            val = await conn.fetchval("SELECT 1")
            return bool(val == 1)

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
        claims = json.dumps({"sub": user_id, "role": "authenticated"})
        async with self._pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute("SET LOCAL ROLE authenticated")
                await conn.execute("SELECT set_config('request.jwt.claims', $1, true)", claims)
                yield conn

    @asynccontextmanager
    async def user_scoped_session(self, user_id: str) -> AsyncIterator[AsyncSession]:
        """Acquire a SQLAlchemy 2.0 AsyncSession scoped to `authenticated` + JWT `sub` claim."""
        if self._sessionmaker is None:
            raise ApiAppError(
                code="DATABASE_NOT_CONFIGURED",
                message="Direct PostgreSQL connection is not configured yet (DATABASE_URL empty).",
                status_code=503,
                retryable=False,
            )
        claims = json.dumps({"sub": user_id, "role": "authenticated"})
        async with self._sessionmaker() as session:
            async with session.begin():
                await session.execute(text("SET LOCAL ROLE authenticated"))
                await session.execute(
                    text("SELECT set_config('request.jwt.claims', :claims, true)"),
                    {"claims": claims},
                )
                yield session


db_pool = DatabasePool()
