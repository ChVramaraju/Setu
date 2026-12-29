"""Tests for female Bulbul speaker resolution and recipient-scoped family invitations."""

import base64
import json
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.integrations.sarvam import (
    BULBUL_MODEL,
    DEFAULT_FEMALE_SPEAKER,
    DEFAULT_FEMALE_SPEAKERS_BY_LOCALE,
    SarvamProvider,
    resolve_female_speaker,
)
from app.main import app

ADMIN = AuthenticatedUser(
    user_id="11111111-1111-4111-8111-111111111111",
    email="admin@example.invalid",
    role="authenticated",
    raw_token="admin.es256.jwt",
)
INVITEE = AuthenticatedUser(
    user_id="22222222-2222-4222-8222-222222222222",
    email="invitee@example.invalid",
    role="authenticated",
    raw_token="invitee.es256.jwt",
)
FAM_ID = "33333333-3333-4333-8333-333333333333"
INV_ID = "44444444-4444-4444-8444-444444444444"
FAKE_WAV_B64 = base64.b64encode(b"RIFF" + b"\x00" * 64).decode("ascii")


def _settings(**overrides: Any) -> Settings:
    base: dict[str, Any] = {
        "app_env": "test",
        "supabase_url": "https://zehysvtsqcsfaimjdiqk.supabase.co",
        "supabase_anon_key": "sb_publishable_test_only",
        "supabase_service_role_key": "",
        "sarvam_api_key": "test-sarvam-key",
        "resend_api_key": "",
    }
    base.update(overrides)
    return Settings(**base)


def test_resolve_female_speaker_covers_all_locales_and_avoids_male_pa() -> None:
    expected = {
        "en-IN": "aparna_en_companion",
        "te-IN": "kavitha_te_conversation",
        "hi-IN": "roopa_hi_companion",
        "ta-IN": "meenakshi_ta_narration",
        "kn-IN": "chaitra_kn_conversation",
        "ml-IN": "anagha_ml_companion",
        "mr-IN": "ishita_mr_conversational",
        "gu-IN": "pooja_gu_conversational",
        "bn-IN": "roopa_bn_conversational",
        "pa-IN": "roopa_hi_companion",
        "od-IN": "rashmita_or_companion",
        "or-IN": "rashmita_or_companion",
    }
    for locale, speaker in expected.items():
        assert resolve_female_speaker(locale) == speaker
        assert "harpreet" not in resolve_female_speaker(locale)
    assert resolve_female_speaker("xx-IN") == DEFAULT_FEMALE_SPEAKER
    assert resolve_female_speaker("en-IN", "simran_en_narration") == "simran_en_narration"
    assert set(expected.keys()) == set(DEFAULT_FEMALE_SPEAKERS_BY_LOCALE.keys())


@pytest.mark.asyncio
async def test_sarvam_synthesize_always_sends_female_speaker_and_returns_it() -> None:
    captured: list[dict[str, Any]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        assert req.url.path == "/text-to-speech"
        captured.append(json.loads(req.content.decode("utf-8")))
        return httpx.Response(200, json={"audios": [FAKE_WAV_B64], "request_id": "tts-1"})

    provider = SarvamProvider("test-key", transport=httpx.MockTransport(handler))
    en_res = await provider.synthesize("Hello family", language_code="en-IN")
    te_res = await provider.synthesize("నమస్కారం కుటుంబం", language_code="te-IN")
    pa_res = await provider.synthesize("ਸਤ ਸ੍ਰੀ ਅਕਾਲ", language_code="pa-IN")

    assert captured[0]["model"] == BULBUL_MODEL
    assert captured[0]["speaker"] == "aparna_en_companion"
    assert captured[0]["pace"] == 0.96
    assert captured[1]["speaker"] == "kavitha_te_conversation"
    assert captured[2]["speaker"] == "roopa_hi_companion"
    assert en_res["speaker"] == "aparna_en_companion"
    assert te_res["speaker"] == "kavitha_te_conversation"
    assert pa_res["speaker"] == "roopa_hi_companion"


def test_me_invitations_list_accept_and_decline() -> None:
    app.dependency_overrides[require_auth] = lambda: INVITEE
    app.dependency_overrides[get_settings] = lambda: _settings()
    try:
        client = TestClient(app)
        row = {
            "id": INV_ID,
            "family_id": FAM_ID,
            "family_name": "Raju Family",
            "family_symbol": "bridge",
            "inviter_name": "Vramaraju",
            "recipient_name": "Pujitha",
            "recipient_email": "invitee@example.invalid",
            "relationship_label": "Sister",
            "role": "adult",
            "status": "pending",
            "created_at": datetime.now(UTC).isoformat(),
            "expires_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
        }
        with patch(
            "app.api.v1.me.DataGateway.call_rpc",
            new=AsyncMock(return_value=[row]),
        ) as rpc_mock:
            res = client.get("/api/v1/me/invitations")
        assert res.status_code == 200
        assert res.json()["items"][0]["id"] == INV_ID
        assert "token_hash" not in json.dumps(res.json())
        assert rpc_mock.await_args is not None
        assert rpc_mock.await_args.args[1] == "get_my_pending_invitations"

        with patch(
            "app.api.v1.me.DataGateway.call_rpc",
            new=AsyncMock(return_value={"accepted": True, "family_id": FAM_ID}),
        ):
            acc = client.post(f"/api/v1/me/invitations/{INV_ID}/accept")
        assert acc.status_code == 200
        assert acc.json()["accepted"] is True

        with patch(
            "app.api.v1.me.DataGateway.call_rpc",
            new=AsyncMock(return_value={"declined": True, "invitation_id": INV_ID}),
        ):
            dec = client.post(f"/api/v1/me/invitations/{INV_ID}/decline")
        assert dec.status_code == 200
        assert dec.json()["declined"] is True
    finally:
        app.dependency_overrides.clear()


def test_create_invitation_normalizes_email_guards_duplicates_and_reports_honest_delivery() -> None:
    app.dependency_overrides[require_auth] = lambda: ADMIN
    app.dependency_overrides[get_settings] = lambda: _settings()
    try:
        client = TestClient(app)
        future_exp = (datetime.now(UTC) + timedelta(days=5)).isoformat()

        with patch(
            "app.api.v1.families.DataGateway.select_rows",
            new=AsyncMock(
                return_value=[{"id": INV_ID, "status": "pending", "expires_at": future_exp}]
            ),
        ):
            dup = client.post(
                f"/api/v1/families/{FAM_ID}/invitations",
                json={
                    "recipientName": "Pujitha",
                    "recipientEmail": "  Invitee@Example.Invalid ",
                    "relationship": "Sister",
                    "role": "adult",
                },
            )
        assert dup.status_code == 409
        assert dup.json()["code"] == "INVITATION_ALREADY_PENDING"

        inserted_bodies: list[dict[str, Any]] = []

        async def _fake_insert(_user: Any, _table: str, **kwargs: Any) -> dict[str, Any]:
            inserted_bodies.append(dict(kwargs["rest_body"]))
            return {
                "id": INV_ID,
                "family_id": FAM_ID,
                "recipient_name": "Pujitha",
                "recipient_email": kwargs["rest_body"]["recipient_email"],
                "relationship_label": "Sister",
                "role": "adult",
                "status": "pending",
                "expires_at": future_exp,
                "created_at": datetime.now(UTC).isoformat(),
            }

        with (
            patch(
                "app.api.v1.families.DataGateway.select_rows",
                new=AsyncMock(return_value=[]),
            ),
            patch(
                "app.api.v1.families.DataGateway.insert_row",
                side_effect=_fake_insert,
            ),
        ):
            created = client.post(
                f"/api/v1/families/{FAM_ID}/invitations",
                json={
                    "recipientName": "Pujitha",
                    "recipientEmail": "  Invitee@Example.Invalid ",
                    "relationship": "Sister",
                    "role": "adult",
                },
            )
        assert created.status_code == 201
        body = created.json()
        assert body["recipient_email"] == "invitee@example.invalid"
        assert inserted_bodies[0]["recipient_email"] == "invitee@example.invalid"
        assert body["emailSent"] is False
        assert body["emailDeliveryStatus"] == "email_provider_not_configured"
        assert body["inviteToken"]
        assert "token_hash" not in body

        with patch(
            "app.api.v1.families.DataGateway.update_rows",
            new=AsyncMock(
                return_value={
                    "id": INV_ID,
                    "family_id": FAM_ID,
                    "recipient_name": "Pujitha",
                    "recipient_email": "invitee@example.invalid",
                    "relationship_label": "Sister",
                    "role": "adult",
                    "status": "pending",
                    "expires_at": future_exp,
                    "created_at": datetime.now(UTC).isoformat(),
                }
            ),
        ):
            resent = client.post(f"/api/v1/families/{FAM_ID}/invitations/{INV_ID}/resend")
        assert resent.status_code == 200
        rbody = resent.json()
        assert rbody["emailSent"] is False
        assert rbody["emailDeliveryStatus"] == "email_provider_not_configured"
        assert rbody["inviteToken"]
        assert rbody["inviteToken"] != body["inviteToken"]
    finally:
        app.dependency_overrides.clear()
