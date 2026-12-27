from typing import Any

import httpx

from app.core.config import Settings
from app.core.errors import ApiAppError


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
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
        prefer: str | None = None,
    ) -> Any:
        rest_url, _ = self._ensure_configured()
        url = f"{rest_url}/{table_or_rpc.lstrip('/')}"
        try:
            async with httpx.AsyncClient(timeout=15.0, transport=self._transport) as client:
                response = await client.request(
                    method=method,
                    url=url,
                    headers=self._headers(bearer_token, prefer=prefer),
                    params=params,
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
            payload = response.json() if "application/json" in response.headers.get(
                "content-type", ""
            ) else {}
            code = payload.get("code", f"HTTP_{response.status_code}") if isinstance(
                payload, dict
            ) else f"HTTP_{response.status_code}"
            msg = (
                payload.get("message", "Database request rejected.")
                if isinstance(payload, dict)
                else "Database request rejected."
            )
            mapped_status = 403 if response.status_code == 401 else response.status_code
            raise ApiAppError(
                code=str(code),
                message=str(msg),
                status_code=mapped_status if 400 <= mapped_status < 600 else 502,
                retryable=response.status_code >= 500 or response.status_code == 429,
            )

        if not response.content:
            return None
        return response.json()
