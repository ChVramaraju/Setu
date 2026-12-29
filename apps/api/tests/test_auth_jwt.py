"""Unit tests for Supabase JWT validation and bounded RFC 7519 clock-skew leeway."""

import time
import uuid
from dataclasses import dataclass
from typing import Any
from unittest.mock import patch

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.core.auth import JWT_LEEWAY_SECONDS, decode_supabase_jwt
from app.core.config import Settings
from app.core.errors import ApiAppError

_ISSUER = "https://zehysvtsqcsfaimjdiqk.supabase.co/auth/v1"
_SETTINGS = Settings(
    app_env="test",
    supabase_url="https://zehysvtsqcsfaimjdiqk.supabase.co",
    supabase_anon_key="sb_publishable_test_only",
    jwt_audience="authenticated",
)


@dataclass
class _StubSigningKey:
    key: Any


class _StubJwkClient:
    def __init__(self, public_key: Any) -> None:
        self._public_key = public_key

    def get_signing_key_from_jwt(self, _token: str) -> _StubSigningKey:
        return _StubSigningKey(key=self._public_key)


def _generate_es256_pair() -> tuple[Any, Any]:
    priv = ec.generate_private_key(ec.SECP256R1())
    return priv, priv.public_key()


def _sign(
    priv: Any,
    *,
    sub: str | None = None,
    role: str = "authenticated",
    iss: str = _ISSUER,
    aud: str = "authenticated",
    iat_offset: int = 0,
    nbf_offset: int | None = None,
    exp_offset: int | None = 3600,
) -> str:
    now = int(time.time())
    claims: dict[str, Any] = {
        "sub": sub or str(uuid.uuid4()),
        "role": role,
        "email": "synthetic@example.invalid",
        "iss": iss,
        "aud": aud,
        "iat": now + iat_offset,
    }
    if nbf_offset is not None:
        claims["nbf"] = now + nbf_offset
    if exp_offset is not None:
        claims["exp"] = now + exp_offset
    return str(jwt.encode(claims, priv, algorithm="ES256"))


def test_leeway_constant_is_minimal_rfc7519_bound() -> None:
    assert 0 < JWT_LEEWAY_SECONDS <= 10


def test_accepts_small_future_iat_and_nbf_within_leeway() -> None:
    priv, pub = _generate_es256_pair()
    uid = str(uuid.uuid4())
    tok_iat = _sign(priv, sub=uid, iat_offset=5)
    tok_nbf = _sign(priv, sub=uid, nbf_offset=5)

    with patch("app.core.auth._get_jwks_client", return_value=_StubJwkClient(pub)):
        u1 = decode_supabase_jwt(tok_iat, _SETTINGS)
        u2 = decode_supabase_jwt(tok_nbf, _SETTINGS)

    assert u1.user_id == uid and u1.role == "authenticated"
    assert u2.user_id == uid and u2.role == "authenticated"


def test_rejects_future_iat_and_nbf_outside_leeway() -> None:
    priv, pub = _generate_es256_pair()
    tok_iat = _sign(priv, iat_offset=30)
    tok_nbf = _sign(priv, nbf_offset=30)

    with patch("app.core.auth._get_jwks_client", return_value=_StubJwkClient(pub)):
        for tok in (tok_iat, tok_nbf):
            with pytest.raises(ApiAppError) as exc_info:
                decode_supabase_jwt(tok, _SETTINGS)
            assert exc_info.value.status_code == 401
            assert exc_info.value.code == "INVALID_TOKEN"


def test_expired_token_tolerance_and_rejection() -> None:
    priv, pub = _generate_es256_pair()
    barely_expired = _sign(priv, exp_offset=-5)
    clearly_expired = _sign(priv, exp_offset=-30)
    missing_exp = _sign(priv, exp_offset=None)

    with patch("app.core.auth._get_jwks_client", return_value=_StubJwkClient(pub)):
        ok = decode_supabase_jwt(barely_expired, _SETTINGS)
        assert ok.role == "authenticated"

        with pytest.raises(ApiAppError) as exc_exp:
            decode_supabase_jwt(clearly_expired, _SETTINGS)
        assert exc_exp.value.status_code == 401
        assert exc_exp.value.code == "TOKEN_EXPIRED"

        with pytest.raises(ApiAppError) as exc_missing:
            decode_supabase_jwt(missing_exp, _SETTINGS)
        assert exc_missing.value.status_code == 401
        assert exc_missing.value.code == "INVALID_TOKEN"


def test_rejects_bad_signature_issuer_audience_and_role() -> None:
    priv, pub = _generate_es256_pair()
    other_priv, _ = _generate_es256_pair()

    bad_sig = _sign(other_priv)
    bad_iss = _sign(priv, iss="https://evil.example.invalid/auth/v1")
    bad_aud = _sign(priv, aud="wrong-audience")
    bad_role = _sign(priv, role="anon")

    with patch("app.core.auth._get_jwks_client", return_value=_StubJwkClient(pub)):
        for tok in (bad_sig, bad_iss, bad_aud):
            with pytest.raises(ApiAppError) as exc_info:
                decode_supabase_jwt(tok, _SETTINGS)
            assert exc_info.value.status_code == 401
            assert exc_info.value.code == "INVALID_TOKEN"

        with pytest.raises(ApiAppError) as exc_role:
            decode_supabase_jwt(bad_role, _SETTINGS)
        assert exc_role.value.status_code == 403
        assert exc_role.value.code == "FORBIDDEN_ROLE"
