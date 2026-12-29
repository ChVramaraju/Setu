from typing import Any

from app.core.auth import AuthenticatedUser
from app.core.config import Settings
from app.core.db import db_pool, translate_postgres_error
from app.repositories.base import serialize_row
from app.repositories.supabase_rest import SupabaseRestClient


def _merge_select_param(
    params: dict[str, str] | list[tuple[str, str]] | None,
    rest_select: str | None,
) -> dict[str, str] | list[tuple[str, str]] | None:
    if not rest_select:
        return params
    if params is None:
        return {"select": rest_select}
    if isinstance(params, list):
        return [*params, ("select", rest_select)]
    merged = dict(params)
    merged["select"] = rest_select
    return merged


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
        rest_params: dict[str, str] | list[tuple[str, str]] | None = None,
        rest_select: str | None = None,
    ) -> list[dict[str, Any]]:
        if db_pool.is_connected:
            try:
                async with db_pool.user_scoped_tx(user.user_id) as conn:
                    rows = await conn.fetch(sql, *sql_params)
                    return [serialize_row(r) for r in rows]
            except Exception as exc:
                raise translate_postgres_error(exc) from exc
        data = await self._rest.request(
            "GET",
            table,
            bearer_token=user.raw_token,
            params=_merge_select_param(rest_params, rest_select),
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
        rest_select: str | None = None,
        on_conflict: str | None = None,
    ) -> dict[str, Any]:
        if db_pool.is_connected:
            try:
                async with db_pool.user_scoped_tx(user.user_id) as conn:
                    row = await conn.fetchrow(sql, *sql_params)
                    return serialize_row(row) if row is not None else {}
            except Exception as exc:
                raise translate_postgres_error(exc) from exc
        params: dict[str, str] = {}
        if rest_select:
            params["select"] = rest_select
        prefer = "return=representation"
        if on_conflict:
            params["on_conflict"] = on_conflict
            prefer = "resolution=merge-duplicates,return=representation"
        data = await self._rest.request(
            "POST",
            table,
            bearer_token=user.raw_token,
            params=params or None,
            json_body=rest_body,
            prefer=prefer,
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
        rest_params: dict[str, str] | list[tuple[str, str]],
        rest_body: dict[str, Any],
        rest_select: str | None = None,
    ) -> dict[str, Any] | None:
        if db_pool.is_connected:
            try:
                async with db_pool.user_scoped_tx(user.user_id) as conn:
                    row = await conn.fetchrow(sql, *sql_params)
                    return serialize_row(row) if row is not None else None
            except Exception as exc:
                raise translate_postgres_error(exc) from exc
        data = await self._rest.request(
            "PATCH",
            table,
            bearer_token=user.raw_token,
            params=_merge_select_param(rest_params, rest_select),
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
        rest_params: dict[str, str] | list[tuple[str, str]],
    ) -> bool:
        if db_pool.is_connected:
            try:
                async with db_pool.user_scoped_tx(user.user_id) as conn:
                    status = await conn.execute(sql, *sql_params)
                    return not str(status).endswith(" 0")
            except Exception as exc:
                raise translate_postgres_error(exc) from exc
        deleted = await self._rest.request(
            "DELETE",
            table,
            bearer_token=user.raw_token,
            params=_merge_select_param(rest_params, "id"),
            prefer="return=representation",
        )
        return isinstance(deleted, list) and len(deleted) > 0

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
            try:
                async with db_pool.user_scoped_tx(user.user_id) as conn:
                    return await conn.fetchval(sql, *sql_params)
            except Exception as exc:
                raise translate_postgres_error(exc) from exc
        return await self._rest.request(
            "POST",
            f"rpc/{fn_name}",
            bearer_token=user.raw_token,
            json_body=rest_body,
        )
