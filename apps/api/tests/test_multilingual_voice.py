"""Tests for multilingual auto-detection, SSE streaming chat, MP3 TTS streaming, and reuse."""

import json
from collections.abc import AsyncIterator
from typing import Any
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.integrations.language import (
    detect_script_language,
    language_instruction_for_llm,
    resolve_turn_language,
    split_speakable_segments,
)
from app.integrations.orchestrator import SetuSupervisor
from app.integrations.sarvam import SarvamProvider, _get_shared_client
from app.main import app

USER = AuthenticatedUser(
    user_id="11111111-1111-4111-8111-111111111111",
    email="alice@example.invalid",
    role="authenticated",
    raw_token="alice.es256.jwt",
)


def _settings(**overrides: Any) -> Settings:
    base: dict[str, Any] = {
        "app_env": "test",
        "supabase_url": "https://zehysvtsqcsfaimjdiqk.supabase.co",
        "supabase_anon_key": "sb_publishable_test_only",
        "sarvam_api_key": "test-sarvam-key",
    }
    base.update(overrides)
    return Settings(**base)


def test_detect_script_language_all_ten_locales() -> None:
    assert detect_script_language("నమస్కారం సేతు, ఎలా ఉన్నావు?") == "te-IN"
    assert detect_script_language("नमस्ते सेतु, आप कैसे हैं?") == "hi-IN"
    assert detect_script_language("नमस्कार सेतू, तुम्ही कसे आहात? मला सांगा.") == "mr-IN"
    assert detect_script_language("வணக்கம் சேது, எப்படி இருக்கிறீர்கள்?") == "ta-IN"
    assert detect_script_language("ನಮಸ್ಕಾರ ಸೇತು, ಹೇಗಿದ್ದೀರಿ?") == "kn-IN"
    assert detect_script_language("നമസ്കാരം സേതു, സുഖമാണോ?") == "ml-IN"
    assert detect_script_language("নমস্কার সেতু, কেমন আছেন?") == "bn-IN"
    assert detect_script_language("નમસ્તે સેતુ, કેમ છો?") == "gu-IN"
    assert detect_script_language("ਸਤ ਸ੍ਰੀ ਅਕਾਲ ਸੇਤੂ, ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?") == "pa-IN"
    assert detect_script_language("Hello Setu, how are you?") == "en-IN"


def test_resolve_turn_language_switches_across_turns_and_honors_explicit_request() -> None:
    # Telugu turn overrides stale English dropdown
    assert resolve_turn_language("నమస్కారం సేతు, ఎలా ఉన్నావు?", requested_language="en-IN") == (
        "te-IN",
        "script_detected",
    )
    # Next turn in Hindi switches automatically
    assert resolve_turn_language("आज का मौसम कैसा है?", requested_language="te-IN") == (
        "hi-IN",
        "script_detected",
    )
    # Switching back to Telugu works immediately
    assert resolve_turn_language("మళ్ళీ తెలుగులో మాట్లాడదాం.", requested_language="hi-IN") == (
        "te-IN",
        "script_detected",
    )
    # Explicit request beats script of surrounding text
    assert resolve_turn_language(
        "Please reply in Hindi about reminders", requested_language="en-IN"
    ) == (
        "hi-IN",
        "explicit_request",
    )
    assert resolve_turn_language("తెలుగులో చెప్పు", requested_language="en-IN") == (
        "te-IN",
        "explicit_request",
    )
    # Mandatory native script instruction forbids silent English translation
    instr = language_instruction_for_llm("te-IN")
    assert "Telugu" in instr
    assert "తెలుగు" in instr
    assert "Do NOT translate your answer into English" in instr


def test_split_speakable_segments_handles_indic_danda_and_english() -> None:
    assert split_speakable_segments(
        "నమస్కారం! నేను చాలా బాగున్నాను. మీ కుటుంబం ఎలా ఉంది?"
    ) == [
        "నమస్కారం! నేను చాలా బాగున్నాను.",
        "మీ కుటుంబం ఎలా ఉంది?",
    ]
    assert split_speakable_segments("नमस्ते सेतु। आज परिवार के लिए क्या योजना है?") == [
        "नमस्ते सेतु। आज परिवार के लिए क्या योजना है?"
    ]


def test_shared_http_client_is_reused_for_keep_alive() -> None:
    c1 = _get_shared_client("https://api.sarvam.ai", 20.0)
    c2 = _get_shared_client("https://api.sarvam.ai", 20.0)
    assert c1 is c2


@pytest.mark.asyncio
async def test_supervisor_passes_strict_telugu_rule_even_when_requested_lang_is_english() -> None:
    seen_prompts: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        body = json.loads(req.content.decode("utf-8"))
        seen_prompts.append(body["messages"][0]["content"])
        return httpx.Response(
            200,
            json={
                "choices": [
                    {"message": {"content": "నేను చాలా బాగున్నాను! మీ కుటుంబం క్షేమంగా ఉందా?"}}
                ],
                "request_id": "llm-te-1",
            },
        )

    provider = SarvamProvider("test-key", transport=httpx.MockTransport(handler))
    sup = SetuSupervisor(provider)
    out = await sup.respond(message="నమస్కారం సేతు, ఎలా ఉన్నావు?", language="en-IN")
    assert out["detectedLanguage"] == "te-IN"
    assert out["language"] == "te-IN"
    assert "తెలుగు" in seen_prompts[0]
    assert "నేను చాలా బాగున్నాను" in out["reply"]


def test_assistant_chat_stream_and_tts_stream_and_auto_stt() -> None:
    app.dependency_overrides[require_auth] = lambda: USER
    app.dependency_overrides[get_settings] = lambda: _settings()
    try:
        client = TestClient(app)

        async def _fake_chat_stream(
            self: SarvamProvider, *args: Any, **kwargs: Any
        ) -> AsyncIterator[dict[str, str | None]]:
            yield {"delta": "నేను చాలా ", "model": "sarvam-105b-conversations", "requestId": "s1"}
            yield {"delta": "బాగున్నాను!", "model": "sarvam-105b-conversations", "requestId": "s1"}

        async def _fake_tts_stream(
            self: SarvamProvider, *args: Any, **kwargs: Any
        ) -> AsyncIterator[bytes]:
            yield b"ID3"
            yield b"\x00" * 64

        with patch.object(SarvamProvider, "chat_stream", new=_fake_chat_stream):
            r = client.post(
                "/api/v1/assistant/chat/stream",
                json={"message": "నమస్కారం సేతు, ఎలా ఉన్నావు?", "language": "en-IN"},
            )
        assert r.status_code == 200
        assert "text/event-stream" in r.headers["content-type"]
        text = r.text
        assert "event: meta" in text
        assert '"detectedLanguage": "te-IN"' in text
        assert "event: delta" in text
        assert "నేను చాలా " in text
        assert "event: done" in text

        with patch.object(SarvamProvider, "synthesize_stream", new=_fake_tts_stream):
            rt = client.post(
                "/api/v1/assistant/tts/stream",
                json={"text": "నేను చాలా బాగున్నాను!", "language": "te-IN", "codec": "mp3"},
            )
        assert rt.status_code == 200
        assert rt.headers["content-type"] == "audio/mpeg"
        assert rt.headers["x-setu-speaker"] == "kavitha_te_conversation"
        assert rt.headers["x-setu-language"] == "te-IN"
        assert rt.content.startswith(b"ID3")

        with patch.object(SarvamProvider, "synthesize_stream", new=_fake_tts_stream):
            rp = client.post(
                "/api/v1/assistant/tts/stream",
                json={"text": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", "language": "pa-IN", "codec": "mp3"},
            )
        assert rp.headers["x-setu-speaker"] == "roopa_hi_companion"

        seen_lang_args: list[str | None] = []

        async def _fake_transcribe(
            self: SarvamProvider, audio_bytes: bytes, **kwargs: Any
        ) -> dict[str, Any]:
            seen_lang_args.append(kwargs.get("language_code"))
            return {
                "transcript": "నమస్కారం సేతు",
                "detectedLanguage": "te-IN",
                "languageProbability": 1.0,
                "provider": "saaras:v4",
                "requestId": "stt-1",
                "latencyMs": 280,
            }

        with patch.object(SarvamProvider, "transcribe", new=_fake_transcribe):
            rs = client.post(
                "/api/v1/assistant/stt",
                data={"language": "auto", "mode": "transcribe"},
                files={"file": ("turn.webm", b"\x1aE\xdf\xa3" + b"\x00" * 64, "audio/webm")},
            )
        assert rs.status_code == 200
        assert seen_lang_args == [None]  # Omitted so Saaras auto-detects language natively
        assert rs.json()["detectedLanguage"] == "te-IN"
        assert rs.json()["transcript"] == "నమస్కారం సేతు"
    finally:
        app.dependency_overrides.clear()
