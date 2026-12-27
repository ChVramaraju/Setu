from typing import Any

import httpx

from app.core.config import Settings
from app.core.errors import ApiAppError

_shared_client: httpx.AsyncClient | None = None


def _get_shared_client() -> httpx.AsyncClient:
    global _shared_client
    if _shared_client is None or _shared_client.is_closed:
        _shared_client = httpx.AsyncClient(
            timeout=15.0,
            limits=httpx.Limits(max_connections=25, max_keepalive_connections=10),
        )
    return _shared_client


async def close_shared_rest_client() -> None:
    global _shared_client
    if _shared_client is not None and not _shared_client.is_closed:
        await _shared_client.aclose()
    _shared_client = None


def _safe_json(response: httpx.Response) -> Any:
    if not response.content:
        return None
    if "application/json" not in response.headers.get("content-type", "").lower():
        return None
    try:
        return response.json()
    except ValueError:
        return None


class SupabaseRestClient:
    """User-scoped PostgREST client over HTTPS using ONLY publishable key + caller JWT.

    PostgreSQL Row-Level Security (`auth.uid()`) executes identically on every query.
    Never accepts or sends a service-role/secret key.
    """

    def __init__(self, settings: Settings, *, transport: httpx.AsyncBaseTransport | None = None):
        self._settings = settings
        self._transport = transport

    def _ensure_configured(self) -> tuple[str, str]:
        if not self._settings.postgrest_configured:
            raise ApiAppError(
                code="POSTGREST_NOT_CONFIGURED",
                message="Supabase URL and publishable key must be configured.",
                status_code=503,
            )
        return self._settings.rest_url, self._settings.supabase_anon_key

    def _headers(self, bearer_token: str, *, prefer: str | None = None) -> dict[str, str]:
        _, apikey = self._ensure_configured()
        headers = {
            "apikey": apikey,
            "Authorization": f"Bearer {bearer_token}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
        if prefer:
            headers["Prefer"] = prefer
        return headers

    async def request(
        self,
        method: str,
        table_or_rpc: str,
        *,
        bearer_token: str,
        params: dict[str, str] | list[tuple[str, str]] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
        prefer: str | None = None,
    ) -> Any:
        rest_url, _ = self._ensure_configured()
        url = f"{rest_url}/{table_or_rpc.lstrip('/')}"
        req_params: httpx.QueryParams | None = None
        if params is not None:
            raw_items: list[tuple[str, str | int | float | bool | None]] = (
                list(params.items()) if isinstance(params, dict) else list(params)
            )
            req_params = httpx.QueryParams(raw_items)
        try:
            if self._transport is not None:
                async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
                    response = await client.request(
                        method=method,
                        url=url,
                        headers=self._headers(bearer_token, prefer=prefer),
                        params=req_params,
                        json=json_body,
                    )
            else:
                client = _get_shared_client()
                response = await client.request(
                    method=method,
                    url=url,
                    headers=self._headers(bearer_token, prefer=prefer),
                    params=req_params,
                    json=json_body,
                )
        except httpx.TimeoutException as exc:
            raise ApiAppError(
                code="DATABASE_TIMEOUT",
                message="Database gateway timed out. Please retry.",
                status_code=504,
                retryable=True,
            ) from exc
        except httpx.RequestError as exc:
            raise ApiAppError(
                code="DATABASE_UNREACHABLE",
                message="Unable to reach Supabase database gateway.",
                status_code=502,
                retryable=True,
            ) from exc

        if response.status_code >= 400:
            payload = _safe_json(response)
            pg_code = payload.get("code", "") if isinstance(payload, dict) else ""
            if response.status_code == 401:
                raise ApiAppError(
                    code="TOKEN_INVALID_OR_EXPIRED",
                    message="Session token was rejected by the database gateway.",
                    status_code=401,
                    retryable=False,
                )
            if pg_code == "42501" or response.status_code == 403:
                raise ApiAppError(
                    code="FORBIDDEN",
                    message="You do not have permission to perform this action.",
                    status_code=403,
                    retryable=False,
                )
            if pg_code == "23505" or response.status_code == 409:
                raise ApiAppError(
                    code="CONFLICT",
                    message="A matching record already exists.",
                    status_code=409,
                    retryable=False,
                )
            if pg_code in ("23514", "22007", "22P02") or response.status_code == 400:
                raise ApiAppError(
                    code="VALIDATION_ERROR",
                    message="Database request failed validation.",
                    status_code=400,
                    retryable=False,
                )
            if pg_code == "23503" or response.status_code == 404:
                raise ApiAppError(
                    code="REFERENCE_NOT_FOUND",
                    message="Referenced record does not exist or is inaccessible.",
                    status_code=404,
                    retryable=False,
                )
            raise ApiAppError(
                code=f"DB_HTTP_{response.status_code}",
                message="Database gateway rejected the request.",
                status_code=response.status_code if 400 <= response.status_code < 600 else 502,
                retryable=response.status_code >= 500 or response.status_code == 429,
            )

        return _safe_json(response)
