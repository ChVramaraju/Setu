"""Comprehensive contract & unit tests for the Core Product Completion Sprint."""

import io
import json
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.domain.documents import (
    compare_document_extractions,
    extract_document_locally,
    extract_text_from_upload_bytes,
)
from app.domain.safety import analyze_scam_heuristically, redact_sensitive_payload
from app.domain.storyworld import build_faithful_storyboard_draft
from app.integrations.email import EmailAdapter
from app.integrations.jobs import JobDispatcher
from app.integrations.orchestrator import SetuSupervisor, classify_intent
from app.integrations.sarvam import SarvamProvider
from app.main import app
from app.schemas.contracts import ScamAnalysisRequest


def _fake_user() -> AuthenticatedUser:
    return AuthenticatedUser(
        user_id="00000000-0000-4000-8000-000000000001",
        email="t@example.com",
        role="authenticated",
        raw_token="test-jwt",
    )


def _no_sarvam_settings() -> Settings:
    return Settings(
        app_env="test",
        supabase_url="",
        supabase_anon_key="",
        database_url="",
        sarvam_api_key="",
        resend_api_key="",
        redis_url="",
    )


def test_supervisor_routes_all_six_specialists_and_proposals() -> None:
    assert classify_intent("Check this OTP scam SMS")[1] == "scam_shield"
    assert classify_intent("Brief me before calling home")[1] == "reminder_briefing"
    assert classify_intent("Remind me to call Grandpa tomorrow at 6 PM")[1] == "memory_commitment"
    assert classify_intent("Record Ammamma's Sankranti story")[1] == "storyworld"
    assert classify_intent("Explain this LIC insurance policy bill")[1] == "document_companion"
    assert classify_intent("Good evening Setu")[1] == "general_companion"


@pytest.mark.asyncio
async def test_supervisor_multiturn_and_confirmation_gated_proposal() -> None:
    provider = SarvamProvider("")
    sup = SetuSupervisor(provider)
    out = await sup.respond(
        message="Remind me to bring tablets tomorrow at 7 PM",
        language="en-IN",
        history=[{"role": "user", "content": "Hi"}, {"role": "assistant", "content": "Hello!"}],
    )
    assert out["specialist"] == "memory_commitment"
    assert out["proposedAction"]["requiresConfirmation"] is True
    assert out["proposedAction"]["category"] == "medication"
    assert out["routing"]["fallbackUsed"] is False
    assert out["source"] == "local-orchestrator"


@pytest.mark.asyncio
async def test_supervisor_redacts_otp_before_calling_sarvam() -> None:
    captured: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        captured.append(json.dumps(body["messages"]))
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": "Watch for urgency cues."}}]},
        )

    provider = SarvamProvider("test-only-key", transport=httpx.MockTransport(handler))
    sup = SetuSupervisor(provider)
    out = await sup.respond(
        message="My OTP is 482910 and bank says KYC blocked",
        language="en-IN",
    )
    assert out["source"] == "sarvam-105b"
    assert "482910" not in captured[0]
    assert "[REDACTED]" in captured[0]


def test_scam_shield_url_sender_and_redaction() -> None:
    redacted = redact_sensitive_payload("Share OTP 482910 or card 4111 2222 3333 4444")
    assert "482910" not in redacted
    assert "4111" not in redacted

    res = analyze_scam_heuristically(
        ScamAnalysisRequest(
            text="Urgent KYC blocked. Visit http://192.168.1.9/sbi-kyc.xyz",
            sender="+919876543210",
            channel="sms",
        )
    )
    assert res.risk_category == "high_risk"
    assert res.confidence >= 0.7
    assert "definitive fraud verdict" in res.explanation.lower()
    assert any("ip address" in i.lower() for i in res.indicators)


def test_document_extraction_deadlines_and_comparison() -> None:
    raw = "LIC Policy renewal due date 2027-01-15. Premium payable Rs. 12,500."
    txt, refs, src = extract_text_from_upload_bytes(
        raw.encode("utf-8"), file_name="lic.txt", mime_type="text/plain"
    )
    assert src == "local-extraction"
    assert len(refs) == 1
    ext = extract_document_locally("lic.txt", txt, page_references=refs, source_label=src)
    assert ext["category"] == "insurance"
    assert "2027-01-15" in ext["detectedDates"]  # type: ignore[operator]
    assert any("12,500" in str(a) for a in ext["detectedAmounts"])  # type: ignore[attr-defined]
    assert len(ext["importantClauses"]) >= 1  # type: ignore[arg-type]

    cmp_out = compare_document_extractions(
        {
            "id": "1",
            "file_name": "a.txt",
            "category": "insurance",
            "detected_dates": ["2027-01-15"],
            "detected_amounts": ["Rs. 12,500"],
        },
        {
            "id": "2",
            "file_name": "b.txt",
            "category": "insurance",
            "detected_dates": ["2028-01-15"],
            "detected_amounts": ["Rs. 14,000"],
        },
    )
    assert len(cmp_out["highlights"]) >= 2  # type: ignore[arg-type]


def test_storyboard_preserves_narrator_words_and_labels_motion_fallback() -> None:
    transcript = "On Sankranti morning we drew muggu. Cousins flew kites. Everyone ate together."
    scenes = build_faithful_storyboard_draft(
        title="Sankranti", narrator_name="Ammamma", original_transcript=transcript
    )
    assert 3 <= len(scenes) <= 4
    assert all(sc["ai_labelled"] is True for sc in scenes)
    assert "muggu" in str(scenes[0]["caption"]).lower()


@pytest.mark.asyncio
async def test_email_guard_and_job_dispatcher_inline_fallback() -> None:
    adapter = EmailAdapter(
        Settings(resend_api_key="test-key", email_from="noreply@setu.example"),
    )
    blocked = await adapter.send_invitation_email(
        to_email="guest@example.com",
        recipient_name="Guest",
        family_name="Raju",
        invite_link="https://example.com/invite",
        approved_to_send=False,
    )
    assert blocked.sent is False
    assert blocked.status == "awaiting_explicit_send_approval"

    def resend_ok(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"id": "msg_123"})

    approved = await EmailAdapter(
        Settings(resend_api_key="test-key", email_from="noreply@setu.example"),
        transport=httpx.MockTransport(resend_ok),
    ).send_invitation_email(
        to_email="guest@example.com",
        recipient_name="Guest",
        family_name="Raju",
        invite_link="https://example.com/invite",
        approved_to_send=True,
    )
    assert approved.sent is True
    assert approved.message_id == "msg_123"

    job = await JobDispatcher(_no_sarvam_settings()).enqueue("story_processing", {"storyId": "s1"})
    assert job.mode == "inline-fallback"


def test_stt_endpoint_unconfigured_and_health_detail_no_secrets() -> None:
    app.dependency_overrides[require_auth] = _fake_user
    app.dependency_overrides[get_settings] = _no_sarvam_settings
    try:
        client = TestClient(app)
        resp = client.post(
            "/api/v1/assistant/stt",
            files={"file": ("voice.wav", io.BytesIO(b"RIFF"), "audio/wav")},
        )
        assert resp.status_code == 501
        detail = client.get("/api/v1/system/health-detail")
        assert detail.status_code == 200
        body: dict[str, Any] = detail.json()
        assert "SARVAM_API_KEY" in body["missingEnvKeys"]
        assert "whatsapp" in body["deferredIntegrations"]
        assert "sb_" not in json.dumps(body)
    finally:
        app.dependency_overrides.clear()
