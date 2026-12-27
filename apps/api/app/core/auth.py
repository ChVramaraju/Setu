from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient

from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified caller identity derived strictly from a validated Supabase JWT."""

    user_id: str
    email: str | None
    role: str
    raw_token: str


_jwks_clients: dict[str, PyJWKClient] = {}


def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    client = _jwks_clients.get(jwks_url)
    if client is None:
        client = PyJWKClient(jwks_url, cache_keys=True, lifespan=300)
        _jwks_clients[jwks_url] = client
    return client


def decode_supabase_jwt(token: str, settings: Settings) -> AuthenticatedUser:
    """Verify an asymmetric Supabase JWT against `/.well-known/jwks.json`."""
    if not settings.auth_configured:
        raise ApiAppError(
            code="AUTH_NOT_CONFIGURED",
            message="Supabase Auth (SUPABASE_URL) is not configured on the API server.",
            status_code=503,
            retryable=False,
        )

    try:
        jwk_client = _get_jwks_client(settings.jwks_url)
        signing_key = jwk_client.get_signing_key_from_jwt(token)
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256", "ES256"],
            audience=settings.jwt_audience,
            issuer=settings.expected_issuer,
        )
    except jwt.ExpiredSignatureError as exc:
        raise ApiAppError(
            code="TOKEN_EXPIRED",
            message="Authentication token has expired.",
            status_code=401,
            retryable=False,
        ) from exc
    except jwt.PyJWTError as exc:
        raise ApiAppError(
            code="INVALID_TOKEN",
            message="Authentication token could not be verified.",
            status_code=401,
            retryable=False,
        ) from exc

    sub = payload.get("sub")
    if not isinstance(sub, str) or not sub.strip():
        raise ApiAppError(
            code="INVALID_TOKEN_CLAIMS",
            message="Token is missing a valid subject claim.",
            status_code=401,
            retryable=False,
        )

    role_claim = payload.get("role")
    email_claim = payload.get("email")
    return AuthenticatedUser(
        user_id=sub,
        email=email_claim if isinstance(email_claim, str) else None,
        role=role_claim if isinstance(role_claim, str) else "authenticated",
        raw_token=token,
    )


async def require_auth(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise ApiAppError(
            code="AUTH_REQUIRED",
            message="Bearer authentication token is required.",
            status_code=401,
            retryable=False,
        )
    return decode_supabase_jwt(credentials.credentials, settings)
