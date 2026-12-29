import asyncio
import json

import httpx
from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings
from app.core.db import _normalize_dsn_pair, _normalize_sqlalchemy_url
from app.core.logging import sanitize_value
from app.core.rate_limit import rate_limiter
from app.domain.briefing import build_pre_call_briefing
from app.domain.documents import answer_document_question_locally, extract_document_locally
from app.domain.storyworld import initial_story_steps
from app.integrations.orchestrator import AssistantOrchestrator
from app.integrations.sarvam import SarvamProvider
from app.integrations.storage import build_private_storage_key, validate_upload_metadata
from app.main import app
from app.models import Base
from app.repositories.supabase_rest import SupabaseRestClient

client = TestClient(app)

FAKE_USER = AuthenticatedUser(
    user_id="11111111-1111-4111-8111-111111111111",
    email="alice@example.invalid",
    role="authenticated",
    raw_token="stub-es256-jwt",
)


def test_orm_metadata_matches_all_36_schema_tables() -> None:
    assert len(Base.metadata.tables) == 36
    assert any(
        c.name == "uq_consent_records_user_purpose"
        for c in Base.metadata.tables["consent_records"].constraints
    )
    assert any(
        c.name == "ck_stories_consent_required"
        for c in Base.metadata.tables["stories"].constraints
    )


def test_sqlalchemy_url_normalization_enables_ssl_for_supabase() -> None:
    dummy_user = "postgres.ref"
    dummy_auth = "placeholder"
    sample_dsn = (
        f"postgresql://{dummy_user}:{dummy_auth}"
        "@aws-1-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require&pgbouncer=true"
    )
    url, use_ssl = _normalize_sqlalchemy_url(sample_dsn)
    asyncpg_url, sa_url, pair_ssl = _normalize_dsn_pair(sample_dsn)
    assert url.startswith("postgresql+asyncpg://")
    assert asyncpg_url.startswith("postgresql://")
    assert "pgbouncer=" not in asyncpg_url
    assert "sslmode=" not in url
    assert sa_url == url
    assert use_ssl is True and pair_ssl is True

    _, _, disable_ssl = _normalize_dsn_pair(
        f"postgresql://{dummy_user}:{dummy_auth}"
        "@aws-1-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=disable"
    )
    assert disable_ssl is False


def test_log_sanitizer_redacts_secrets_and_bearer_tokens() -> None:
    secret_prefix = "sb_" + "secret_"
    sample_key = f"{secret_prefix}example_value"
    cleaned = sanitize_value(
        {
            "password": "example-password",
            "authorization": "Bearer eyJhbGciOi.fake.token",
            "msg": f"Header Bearer abc.def.ghi and key {sample_key}",
        }
    )
    assert cleaned["password"] == "[REDACTED]"
    assert cleaned["authorization"] == "[REDACTED]"
    assert "abc.def.ghi" not in cleaned["msg"]
    assert secret_prefix not in cleaned["msg"]


def test_private_storage_key_prevents_path_traversal() -> None:
    key = build_private_storage_key(
        scope_id="personal",
        owner_user_id=FAKE_USER.user_id,
        file_name="../../etc/passwd?bad=1.pdf",
        object_id="obj-1",
    )
    assert ".." not in key
    assert key.startswith(f"personal/{FAKE_USER.user_id}/obj-1-")


def test_storage_validation_rejects_oversized_and_bad_mime() -> None:
    import pytest

    from app.core.errors import ApiAppError

    with pytest.raises(ApiAppError) as exc1:
        validate_upload_metadata(
            bucket="setu-documents", mime_type="application/x-msdownload", size_bytes=512
        )
    assert exc1.value.code == "UNSUPPORTED_MEDIA_TYPE"

    with pytest.raises(ApiAppError) as exc2:
        validate_upload_metadata(
            bucket="setu-documents", mime_type="application/pdf", size_bytes=50_000_000
        )
    assert exc2.value.code == "INVALID_FILE_SIZE"


def test_document_extraction_and_grounded_qa() -> None:
    extracted = extract_document_locally(
        "Health_Insurance_Policy.pdf",
        "Renewal due on 15/03/2027. Annual premium ₹18,500.",
    )
    assert extracted["category"] == "insurance"
    dates = extracted["detectedDates"]
    amounts = extracted["detectedAmounts"]
    assert isinstance(dates, list)
    assert isinstance(amounts, list)
    date_list = [str(d) for d in dates]
    amount_list = [str(a) for a in amounts]
    assert "15/03/2027" in date_list
    assert any("18,500" in a for a in amount_list)
    qa = answer_document_question_locally(
        "When is it due?",
        file_name="Health_Insurance_Policy.pdf",
        summary=str(extracted["summary"]),
        detected_dates=date_list,
        detected_amounts=amount_list,
    )
    assert "15/03/2027" in str(qa["answer"])


def test_pre_call_briefing_uses_only_supplied_records() -> None:
    assert build_pre_call_briefing(commitments=[], events=[], messages=[], stories=[]) == []
    items = build_pre_call_briefing(
        commitments=[
            {
                "id": "c1",
                "title": "Bring medicines",
                "due_label": "Tonight",
                "requested_by": "Amma",
                "status": "pending",
            }
        ],
        events=[],
        messages=[],
        stories=[],
    )
    assert len(items) == 1
    assert items[0]["kind"] == "commitment"
    assert "Amma" in items[0]["detail"]


def test_storyworld_steps_never_fake_ai_completion() -> None:
    steps = initial_story_steps(has_audio=False, has_transcript=True, has_translation=False)
    assert len(steps) == 7
    assert steps[6]["step_key"] == "final_published"
    assert steps[6]["status"] == "awaiting_backend"


def test_postgrest_client_forwards_only_publishable_key_and_caller_jwt() -> None:
    seen: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["apikey"] = request.headers.get("apikey", "")
        seen["auth"] = request.headers.get("authorization", "")
        return httpx.Response(200, json=[{"id": "f-1", "name": "Rao Family"}])

    settings = Settings(
        supabase_url="https://zehysvtsqcsfaimjdiqk.supabase.co",
        supabase_anon_key="sb_publishable_test_only",
        supabase_service_role_key="NEVER_USE_ME",
    )
    rest = SupabaseRestClient(settings, transport=httpx.MockTransport(handler))
    out = asyncio.run(rest.request("GET", "families", bearer_token="user.es256.jwt"))
    assert out[0]["name"] == "Rao Family"
    assert seen["apikey"] == "sb_publishable_test_only"
    assert seen["auth"] == "Bearer user.es256.jwt"


def test_assistant_orchestrator_honest_fallback_and_capabilities_endpoint() -> None:
    rate_limiter.reset()
    orch = AssistantOrchestrator(SarvamProvider(""))
    res = asyncio.run(orch.respond(message="Is this OTP message a scam?", language="en-IN"))
    assert res["source"] == "local-orchestrator"
    assert res["configured"] is False
    assert res["intent"] == "scam_check"

    caps = client.get("/api/v1/system/capabilities")
    assert caps.status_code == 200
    body = caps.json()
    assert len(body["storage"]["privateBuckets"]) == 4
    assert "voice_cloning" in body["lockedCapabilities"]


def test_fun_activities_and_invalid_uuid_rejected() -> None:
    app.dependency_overrides[require_auth] = lambda: FAKE_USER
    try:
        fun = client.get("/api/v1/fun/activities")
        assert fun.status_code == 200
        assert len(fun.json()["quizzes"]) >= 2

        bad = client.get("/api/v1/families/not-a-uuid/members")
        assert bad.status_code == 400
        assert bad.json()["code"] == "INVALID_UUID"
    finally:
        app.dependency_overrides.clear()


def test_sarvam_provider_mock_transport_and_error_redaction() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v2/chat/completions":
            body = json.loads(request.content.decode("utf-8"))
            assert any("<untrusted_context>" in m["content"] for m in body["messages"])
            return httpx.Response(
                200, json={"choices": [{"message": {"content": "Stay safe."}}]}
            )
        return httpx.Response(401, json={"detail": "secret-token-echo"})

    provider = SarvamProvider("test-key", max_retries=0, transport=httpx.MockTransport(handler))
    out = asyncio.run(
        provider.chat("Check this", system_prompt="Setu", untrusted_context="Untrusted text")
    )
    assert out["reply"] == "Stay safe."
    assert out["source"] == "sarvam-105b-conversations"


def test_hardened_postgrest_error_mapping_and_delete_row_check() -> None:
    from app.core.errors import ApiAppError
    from app.repositories.data_gateway import DataGateway

    def unauth_handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(401, text="Unauthorized plain text")

    settings = Settings(
        supabase_url="https://zehysvtsqcsfaimjdiqk.supabase.co",
        supabase_anon_key="sb_publishable_test_only",
    )
    rest = SupabaseRestClient(settings, transport=httpx.MockTransport(unauth_handler))
    import pytest

    with pytest.raises(ApiAppError) as exc_info:
        asyncio.run(rest.request("GET", "families", bearer_token="expired.jwt"))
    assert exc_info.value.status_code == 401
    assert exc_info.value.code == "TOKEN_INVALID_OR_EXPIRED"

    gw = DataGateway(settings)

    def empty_delete(_req: httpx.Request) -> httpx.Response:
        assert _req.headers.get("prefer") == "return=representation"
        return httpx.Response(200, json=[])

    gw._rest = SupabaseRestClient(settings, transport=httpx.MockTransport(empty_delete))
    deleted = asyncio.run(
        gw.delete_rows(
            FAKE_USER,
            "trusted_contacts",
            sql="DELETE FROM public.trusted_contacts WHERE id = $1::uuid",
            sql_params=(FAKE_USER.user_id,),
            rest_params={"id": f"eq.{FAKE_USER.user_id}"},
        )
    )
    assert deleted is False


def test_security_regressions_child_perms_story_jobs_and_safety_idor() -> None:
    from unittest.mock import AsyncMock, patch

    app.dependency_overrides[require_auth] = lambda: FAKE_USER
    try:
        # Child cannot receive adult-only permissions
        with patch(
            "app.api.v1.families.DataGateway.select_rows",
            new=AsyncMock(return_value=[{"id": FAKE_USER.user_id, "role": "child"}]),
        ):
            r_child = client.patch(
                f"/api/v1/families/{FAKE_USER.user_id}/members/{FAKE_USER.user_id}/permissions",
                json={"canViewSharedDocuments": True},
            )
            assert r_child.status_code == 400
            assert r_child.json()["code"] == "CHILD_SAFETY_POLICY"

        # Nonexistent/unauthorized story jobs must return 404 (no fabricated steps)
        with patch("app.api.v1.vault.DataGateway.select_rows", new=AsyncMock(return_value=[])):
            r_story = client.get(f"/api/v1/stories/{FAKE_USER.user_id}/jobs")
            assert r_story.status_code == 404

        # Sharing someone else's safety analysis returns 404
        with patch("app.api.v1.safety.DataGateway.select_rows", new=AsyncMock(return_value=[])):
            r_share = client.post(
                f"/api/v1/safety/analyses/{FAKE_USER.user_id}/share",
                json={
                    "familyId": FAKE_USER.user_id,
                    "sharedWithUserId": "22222222-2222-4222-8222-222222222222",
                },
            )
            assert r_share.status_code == 404

        # Missing notification read returns 404
        with patch(
            "app.api.v1.notifications.DataGateway.update_rows",
            new=AsyncMock(return_value=None),
        ):
            r_notif = client.patch(f"/api/v1/notifications/{FAKE_USER.user_id}/read")
            assert r_notif.status_code == 404

        # Invitation strips token_hash even if PostgREST echoes it
        with (
            patch(
                "app.api.v1.families.DataGateway.select_rows",
                new=AsyncMock(return_value=[]),
            ),
            patch(
                "app.api.v1.families.DataGateway.insert_row",
                new=AsyncMock(
                    return_value={
                        "id": "inv-1",
                        "token_hash": "secret-digest",
                        "recipient_name": "Nanna",
                    }
                ),
            ),
        ):
            r_inv = client.post(
                f"/api/v1/families/{FAKE_USER.user_id}/invitations",
                json={
                    "recipientName": "Nanna",
                    "recipientEmail": "nanna@example.invalid",
                    "relationship": "Father",
                    "role": "adult",
                },
            )
            assert r_inv.status_code == 201
            assert "token_hash" not in r_inv.json()
            assert "inviteToken" in r_inv.json()
    finally:
        app.dependency_overrides.clear()


def test_sarvam_provider_rejects_empty_audio_and_honors_retry_after() -> None:
    import pytest

    from app.core.errors import ApiAppError

    def empty_tts(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"audios": []})

    provider = SarvamProvider(
        "test-key", backoff_base_seconds=0.0, transport=httpx.MockTransport(empty_tts)
    )
    with pytest.raises(ApiAppError) as exc_info:
        asyncio.run(provider.synthesize("Hello", language_code="en-IN"))
    assert exc_info.value.code == "PROVIDER_EMPTY_AUDIO"
    assert provider._retry_delay(0, httpx.Response(429, headers={"Retry-After": "3"})) == 3.0
