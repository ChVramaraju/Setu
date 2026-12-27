from typing import Any

from app.core.auth import AuthenticatedUser
from app.core.config import Settings
from app.core.db import db_pool
from app.repositories.base import serialize_row
from app.repositories.supabase_rest import SupabaseRestClient


class DataGateway:
    """Unified RLS-enforced data access facade.

    - Uses direct `asyncpg` (`SET LOCAL ROLE authenticated` + `request.jwt.claims`)
      whenever `DATABASE_URL` is configured.
    - Uses Supabase PostgREST over HTTPS (`sb_publishable_...` + caller ES256 JWT)
      when `DATABASE_URL` is not configured — ZERO service-role key, REAL PostgreSQL + RLS!
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._rest = SupabaseRestClient(settings)

    @property
    def active_mode(self) -> str:
        if db_pool.is_connected:
            return "asyncpg"
        if self._settings.postgrest_configured:
            return "postgrest"
        return "unconfigured"

    async def select_rows(
        self,
        user: AuthenticatedUser,
        table: str,
        *,
        sql: str,
        sql_params: tuple[Any, ...] = (),
        rest_params: dict[str, str] | None = None,
    ) -> list[dict[str, Any]]:
        if db_pool.is_connected:
            async with db_pool.user_scoped_tx(user.user_id) as conn:
                rows = await conn.fetch(sql, *sql_params)
                return [serialize_row(r) for r in rows]
        data = await self._rest.request(
            "GET",
            table,
            bearer_token=user.raw_token,
            params=rest_params,
        )
        return list(data) if isinstance(data, list) else []

    async def insert_row(
        self,
        user: AuthenticatedUser,
        table: str,
        *,
        sql: str,
        sql_params: tuple[Any, ...],
        rest_body: dict[str, Any],
    ) -> dict[str, Any]:
        if db_pool.is_connected:
            async with db_pool.user_scoped_tx(user.user_id) as conn:
                row = await conn.fetchrow(sql, *sql_params)
                return serialize_row(row) if row is not None else {}
        data = await self._rest.request(
            "POST",
            table,
            bearer_token=user.raw_token,
            json_body=rest_body,
            prefer="return=representation",
        )
        if isinstance(data, list) and data:
            return dict(data[0])
        return dict(data) if isinstance(data, dict) else {}

    async def update_rows(
        self,
        user: AuthenticatedUser,
        table: str,
        *,
        sql: str,
        sql_params: tuple[Any, ...],
        rest_params: dict[str, str],
        rest_body: dict[str, Any],
    ) -> dict[str, Any] | None:
        if db_pool.is_connected:
            async with db_pool.user_scoped_tx(user.user_id) as conn:
                row = await conn.fetchrow(sql, *sql_params)
                return serialize_row(row) if row is not None else None
        data = await self._rest.request(
            "PATCH",
            table,
            bearer_token=user.raw_token,
            params=rest_params,
            json_body=rest_body,
            prefer="return=representation",
        )
        if isinstance(data, list):
            return dict(data[0]) if data else None
        return dict(data) if isinstance(data, dict) else None

    async def delete_rows(
        self,
        user: AuthenticatedUser,
        table: str,
        *,
        sql: str,
        sql_params: tuple[Any, ...],
        rest_params: dict[str, str],
    ) -> bool:
        if db_pool.is_connected:
            async with db_pool.user_scoped_tx(user.user_id) as conn:
                status = await conn.execute(sql, *sql_params)
                return not str(status).endswith(" 0")
        await self._rest.request(
            "DELETE",
            table,
            bearer_token=user.raw_token,
            params=rest_params,
        )
        return True

    async def call_rpc(
        self,
        user: AuthenticatedUser,
        fn_name: str,
        *,
        sql: str,
        sql_params: tuple[Any, ...],
        rest_body: dict[str, Any],
    ) -> Any:
        if db_pool.is_connected:
            async with db_pool.user_scoped_tx(user.user_id) as conn:
                return await conn.fetchval(sql, *sql_params)
        return await self._rest.request(
            "POST",
            f"rpc/{fn_name}",
            bearer_token=user.raw_token,
            json_body=rest_body,
        )
