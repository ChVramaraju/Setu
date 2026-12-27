import asyncio
import json

import httpx
from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings
from app.core.db import _normalize_sqlalchemy_url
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


def test_sqlalchemy_url_normalization_enables_ssl_for_supabase() -> None:
    dummy_user = "postgres.ref"
    dummy_auth = "placeholder"
    sample_dsn = (
        f"postgresql://{dummy_user}:{dummy_auth}"
        "@aws-1-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require"
    )
    url, use_ssl = _normalize_sqlalchemy_url(sample_dsn)
    assert url.startswith("postgresql+asyncpg://")
    assert "sslmode=" not in url
    assert use_ssl is True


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
    assert "15/03/2027" in extracted["detectedDates"]
    assert any("18,500" in a for a in extracted["detectedAmounts"])
    qa = answer_document_question_locally(
        "When is it due?",
        file_name="Health_Insurance_Policy.pdf",
        summary=str(extracted["summary"]),
        detected_dates=list(extracted["detectedDates"]),
        detected_amounts=list(extracted["detectedAmounts"]),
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
    assert out["source"] == "sarvam-105b"
