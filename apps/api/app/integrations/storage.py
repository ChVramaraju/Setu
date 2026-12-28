import re
from pathlib import PurePosixPath
from typing import Any

import httpx

from app.core.config import Settings
from app.core.errors import ApiAppError

ALLOWED_BUCKETS: dict[str, frozenset[str]] = {
    "setu-memories": frozenset(
        {
            "image/jpeg",
            "image/png",
            "image/webp",
            "audio/webm",
            "audio/mpeg",
            "audio/mp4",
            "audio/wav",
            "audio/ogg",
        }
    ),
    "setu-voice": frozenset(
        {"audio/webm", "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg"}
    ),
    "setu-documents": frozenset(
        {"application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain", "text/csv"}
    ),
    "setu-storyworld": frozenset(
        {
            "image/jpeg",
            "image/png",
            "image/webp",
            "audio/webm",
            "audio/mpeg",
            "audio/mp4",
            "audio/wav",
            "video/mp4",
        }
    ),
}

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._\-]+")


def validate_upload_metadata(
    *,
    bucket: str,
    mime_type: str,
    size_bytes: int,
    max_bytes: int = 26_214_400,
) -> None:
    allowed = ALLOWED_BUCKETS.get(bucket)
    if allowed is None:
        raise ApiAppError(
            code="INVALID_BUCKET",
            message=f"Unknown bucket '{bucket}'.",
            status_code=400,
        )
    if mime_type not in allowed:
        raise ApiAppError(
            code="UNSUPPORTED_MEDIA_TYPE",
            message=f"MIME type '{mime_type}' is not allowed in bucket '{bucket}'.",
            status_code=400,
        )
    if size_bytes <= 0 or size_bytes > max_bytes:
        raise ApiAppError(
            code="INVALID_FILE_SIZE",
            message=f"File size must be between 1 byte and {max_bytes} bytes.",
            status_code=400,
        )


def build_private_storage_key(
    *,
    scope_id: str,
    owner_user_id: str,
    file_name: str,
    object_id: str,
) -> str:
    """Path convention matching `20261227000002_rls_and_storage_policies.sql`:
    `<family_id_or_personal>/<owner_user_id>/<object_id>-<sanitized_name>`.
    """
    base = PurePosixPath(file_name.replace("\\", "/")).name or "upload.bin"
    clean = _SAFE_NAME_RE.sub("_", base).strip("._")[:120] or "upload.bin"
    return f"{scope_id}/{owner_user_id}/{object_id}-{clean}"


class PrivateStorageAdapter:
    """Supabase private-bucket signed URL adapter (never exposes public URLs)."""

    def __init__(self, settings: Settings, *, transport: httpx.AsyncBaseTransport | None = None):
        self._settings = settings
        self._transport = transport

    async def create_signed_upload_url(self, bucket: str, storage_key: str) -> str | None:
        if not self._settings.storage_signing_configured:
            return None
        url = f"{self._settings.storage_url}/object/upload/sign/{bucket}/{storage_key}"
        headers = {
            "apikey": self._settings.supabase_service_role_key,
            "Authorization": f"Bearer {self._settings.supabase_service_role_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
                resp = await client.post(url, headers=headers, json={})
        except httpx.TimeoutException as exc:
            raise ApiAppError(
                code="STORAGE_TIMEOUT",
                message="Storage signing request timed out.",
                status_code=504,
                retryable=True,
            ) from exc
        except httpx.RequestError as exc:
            raise ApiAppError(
                code="STORAGE_UNREACHABLE",
                message="Could not reach Supabase Storage.",
                status_code=502,
                retryable=True,
            ) from exc
        if resp.status_code >= 400:
            raise ApiAppError(
                code="STORAGE_SIGN_FAILED",
                message="Could not generate a signed upload URL right now.",
                status_code=502,
                retryable=True,
            )
        data: dict[str, Any] = resp.json()
        signed_path = data.get("url")
        if isinstance(signed_path, str) and signed_path.startswith("/"):
            return f"{self._settings.storage_url}{signed_path}"
        return None

    async def create_signed_download_url(
        self,
        bucket: str,
        storage_key: str,
        *,
        expires_in_seconds: int = 300,
    ) -> str | None:
        if not self._settings.storage_signing_configured:
            return None
        ttl = max(60, min(3600, expires_in_seconds))
        url = f"{self._settings.storage_url}/object/sign/{bucket}/{storage_key}"
        headers = {
            "apikey": self._settings.supabase_service_role_key,
            "Authorization": f"Bearer {self._settings.supabase_service_role_key}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
                resp = await client.post(url, headers=headers, json={"expiresIn": ttl})
        except httpx.TimeoutException as exc:
            raise ApiAppError(
                code="STORAGE_TIMEOUT",
                message="Storage download signing timed out.",
                status_code=504,
                retryable=True,
            ) from exc
        except httpx.RequestError as exc:
            raise ApiAppError(
                code="STORAGE_UNREACHABLE",
                message="Could not reach Supabase Storage.",
                status_code=502,
                retryable=True,
            ) from exc
        if resp.status_code >= 400:
            raise ApiAppError(
                code="STORAGE_SIGN_FAILED",
                message="Could not generate a signed download URL right now.",
                status_code=502,
                retryable=True,
            )
        data: dict[str, Any] = resp.json()
        signed_path = data.get("signedURL") or data.get("signedUrl") or data.get("url")
        if isinstance(signed_path, str) and signed_path.startswith("/"):
            return f"{self._settings.storage_url}{signed_path}"
        return None

    async def upload_object_as_user(
        self,
        bucket: str,
        storage_key: str,
        content: bytes,
        *,
        mime_type: str,
        user_jwt: str,
        upsert: bool = False,
    ) -> dict[str, Any]:
        """Upload bytes directly to a private bucket under the caller's JWT & Storage RLS."""
        if not self._settings.postgrest_configured:
            raise ApiAppError(
                code="STORAGE_NOT_CONFIGURED",
                message="Supabase Storage URL and publishable key are not configured.",
                status_code=503,
                retryable=False,
            )
        validate_upload_metadata(
            bucket=bucket,
            mime_type=mime_type,
            size_bytes=len(content),
            max_bytes=self._settings.storage_max_upload_bytes,
        )
        url = f"{self._settings.storage_url}/object/{bucket}/{storage_key}"
        headers = {
            "apikey": self._settings.supabase_anon_key,
            "Authorization": f"Bearer {user_jwt}",
            "Content-Type": mime_type,
            "x-upsert": "true" if upsert else "false",
        }
        try:
            async with httpx.AsyncClient(timeout=20.0, transport=self._transport) as client:
                resp = await client.post(url, headers=headers, content=content)
        except httpx.TimeoutException as exc:
            raise ApiAppError(
                code="STORAGE_TIMEOUT",
                message="Private storage upload timed out.",
                status_code=504,
                retryable=True,
            ) from exc
        except httpx.RequestError as exc:
            raise ApiAppError(
                code="STORAGE_UNREACHABLE",
                message="Could not reach Supabase Storage.",
                status_code=502,
                retryable=True,
            ) from exc
        if resp.status_code >= 400:
            raise ApiAppError(
                code=f"STORAGE_UPLOAD_HTTP_{resp.status_code}",
                message=f"Private storage upload failed with HTTP {resp.status_code}.",
                status_code=502 if resp.status_code >= 500 else resp.status_code,
                retryable=resp.status_code >= 500 or resp.status_code == 429,
            )
        return {
            "bucket": bucket,
            "storageKey": storage_key,
            "byteLength": len(content),
            "mimeType": mime_type,
        }

    async def create_signed_download_url_as_user(
        self,
        bucket: str,
        storage_key: str,
        *,
        user_jwt: str,
        expires_in_seconds: int = 300,
    ) -> str | None:
        """Mint a short-lived signed URL using the caller's JWT (never service_role)."""
        if not self._settings.postgrest_configured:
            return None
        ttl = max(60, min(3600, expires_in_seconds))
        url = f"{self._settings.storage_url}/object/sign/{bucket}/{storage_key}"
        headers = {
            "apikey": self._settings.supabase_anon_key,
            "Authorization": f"Bearer {user_jwt}",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
                resp = await client.post(url, headers=headers, json={"expiresIn": ttl})
        except httpx.RequestError:
            return None
        if resp.status_code >= 400:
            return None
        data: dict[str, Any] = resp.json()
        signed_path = data.get("signedURL") or data.get("signedUrl") or data.get("url")
        if isinstance(signed_path, str) and signed_path.startswith("/"):
            return f"{self._settings.storage_url}{signed_path}"
        return None
