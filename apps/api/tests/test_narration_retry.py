"""Tests for real StoryWorld narration retry dispatch, worker handler, and storage RLS."""

import base64
import json
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.integrations.jobs import EnqueuedJob
from app.integrations.sarvam import BULBUL_MODEL, SarvamProvider
from app.integrations.storage import PrivateStorageAdapter
from app.main import app
from app.worker import (
    AUDIO_PREFIX,
    DEAD_LETTER_KEY,
    MAX_RETRIES,
    QUEUE_KEY,
    RESULT_PREFIX,
    process_one_job,
)

USER = AuthenticatedUser(
    user_id="11111111-1111-4111-8111-111111111111",
    email="alice@example.invalid",
    role="authenticated",
    raw_token="user.es256.jwt",
)
FAM_ID = "22222222-2222-4222-8222-222222222222"
STORY_ID = "33333333-3333-4333-8333-333333333333"
SCENE_ID = "44444444-4444-4444-8444-444444444444"
FAKE_WAV = b"RIFF" + (b"\x00" * 64)
FAKE_WAV_B64 = base64.b64encode(FAKE_WAV).decode("ascii")


def _settings(**overrides: Any) -> Settings:
    base: dict[str, Any] = {
        "app_env": "test",
        "supabase_url": "https://zehysvtsqcsfaimjdiqk.supabase.co",
        "supabase_anon_key": "sb_publishable_test_only",
        "supabase_service_role_key": "",
        "sarvam_api_key": "test-sarvam-key",
        "redis_url": "redis://127.0.0.1:6379/0",
    }
    base.update(overrides)
    return Settings(**base)


class _FakeRedis:
    def __init__(self) -> None:
        self.kv: dict[str, str] = {}
        self.lists: dict[str, list[str]] = {}
        self.ttls: dict[str, int] = {}

    async def set(self, key: str, value: str, ex: int | None = None, nx: bool = False) -> bool:
        if nx and key in self.kv:
            return False
        self.kv[key] = value
        if ex is not None:
            self.ttls[key] = ex
        return True

    async def get(self, key: str) -> str | None:
        return self.kv.get(key)

    async def delete(self, key: str) -> int:
        return 1 if self.kv.pop(key, None) is not None else 0

    async def rpush(self, key: str, value: str) -> int:
        self.lists.setdefault(key, []).append(value)
        return len(self.lists[key])


def _mock_select(
    story: dict[str, Any] | None,
    scenes: list[dict[str, Any]],
    step: dict[str, Any] | None,
) -> Any:
    async def _fn(_user: Any, table: str, **_kwargs: Any) -> list[dict[str, Any]]:
        if table == "stories":
            return [story] if story else []
        if table == "story_scenes":
            return scenes
        if table == "story_processing_jobs":
            return [step] if step else []
        return []

    return _fn


@pytest.mark.asyncio
async def test_worker_narration_calls_bulbul_and_stages_ephemeral_audio() -> None:
    redis = _FakeRedis()

    def handler(req: httpx.Request) -> httpx.Response:
        assert req.url.path == "/text-to-speech"
        body = json.loads(req.content.decode("utf-8"))
        assert body["model"] == BULBUL_MODEL
        assert body["language_code"] == "te-IN"
        return httpx.Response(
            200,
            json={"audios": [FAKE_WAV_B64], "request_id": "req-bulbul-1"},
        )

    provider = SarvamProvider("test-key", transport=httpx.MockTransport(handler))
    raw_job = json.dumps(
        {
            "jobId": "job-1",
            "jobType": "narration_generation",
            "attempt": 0,
            "payload": {
                "storyId": STORY_ID,
                "sceneId": SCENE_ID,
                "language": "te-IN",
                "text": "మనం ఇంట్లో కథలు చెప్పుకున్నాం.",
                "outputAudioCodec": "wav",
                "consentRecorded": True,
            },
        }
    )
    with patch("app.worker._build_sarvam_provider", return_value=provider):
        status = await process_one_job(redis, raw_job)

    assert status == "audio_generated"
    result_doc = json.loads(redis.kv[f"{RESULT_PREFIX}job-1"])
    assert result_doc["status"] == "audio_generated"
    assert result_doc["result"]["persisted"] is False
    assert result_doc["result"]["byteLength"] == len(FAKE_WAV)
    assert "audioBase64" not in json.dumps(result_doc)

    audio_doc = json.loads(redis.kv[f"{AUDIO_PREFIX}job-1"])
    assert audio_doc["audioBase64"] == FAKE_WAV_B64
    assert redis.ttls[f"{AUDIO_PREFIX}job-1"] == 300


@pytest.mark.asyncio
async def test_worker_retries_transient_error_then_dead_letters() -> None:
    redis = _FakeRedis()

    def failing_handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"message": "temporary outage"})

    provider = SarvamProvider(
        "test-key",
        max_retries=0,
        backoff_base_seconds=0,
        transport=httpx.MockTransport(failing_handler),
    )
    raw = json.dumps(
        {
            "jobId": "job-fail",
            "jobType": "narration_generation",
            "attempt": 0,
            "payload": {
                "storyId": STORY_ID,
                "language": "en-IN",
                "text": "Hello world",
                "consentRecorded": True,
            },
        }
    )
    with patch("app.worker._build_sarvam_provider", return_value=provider):
        assert await process_one_job(redis, raw) == "retrying"
        assert len(redis.lists[QUEUE_KEY]) == 1
        second = redis.lists[QUEUE_KEY].pop(0)
        assert await process_one_job(redis, second) == "retrying"
        third = redis.lists[QUEUE_KEY].pop(0)
        assert await process_one_job(redis, third) == "failed"

    assert len(redis.lists[DEAD_LETTER_KEY]) == 1
    assert json.loads(redis.kv[f"{RESULT_PREFIX}job-fail"])["attempt"] == MAX_RETRIES


@pytest.mark.asyncio
async def test_worker_permanent_errors_skip_retries() -> None:
    redis = _FakeRedis()
    no_consent = json.dumps(
        {
            "jobId": "job-no-consent",
            "jobType": "narration_generation",
            "attempt": 0,
            "payload": {"storyId": STORY_ID, "text": "Hello", "consentRecorded": False},
        }
    )
    assert await process_one_job(redis, no_consent) == "failed"
    assert QUEUE_KEY not in redis.lists
    assert len(redis.lists[DEAD_LETTER_KEY]) == 1
    no_consent_doc = json.loads(redis.kv[f"{RESULT_PREFIX}job-no-consent"])
    assert no_consent_doc["errorCode"] == "CONSENT_REQUIRED"

    unconfigured = json.dumps(
        {
            "jobId": "job-no-key",
            "jobType": "narration_generation",
            "attempt": 0,
            "payload": {"storyId": STORY_ID, "text": "Hello", "consentRecorded": True},
        }
    )
    with patch("app.worker._build_sarvam_provider", return_value=SarvamProvider("")):
        assert await process_one_job(redis, unconfigured) == "failed"
    no_key_doc = json.loads(redis.kv[f"{RESULT_PREFIX}job-no-key"])
    assert no_key_doc["errorCode"] == "PROVIDER_NOT_CONFIGURED"


@pytest.mark.asyncio
async def test_storage_user_scoped_methods_never_use_service_role() -> None:
    seen: list[tuple[str, str, str]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        apikey = req.headers.get("apikey", "")
        auth = req.headers.get("authorization", "")
        seen.append((req.method, apikey, auth))
        if "/object/sign/" in req.url.path:
            return httpx.Response(
                200,
                json={"signedURL": "/object/sign/setu-storyworld/x?token=abc"},
            )
        return httpx.Response(200, json={"Key": "setu-storyworld/test.wav"})

    adapter = PrivateStorageAdapter(
        _settings(supabase_service_role_key="NEVER_SEND_ME"),
        transport=httpx.MockTransport(handler),
    )
    key = f"{FAM_ID}/{USER.user_id}/s1-narration.wav"
    up = await adapter.upload_object_as_user(
        "setu-storyworld",
        key,
        FAKE_WAV,
        mime_type="audio/wav",
        user_jwt=USER.raw_token,
        upsert=True,
    )
    signed = await adapter.create_signed_download_url_as_user(
        "setu-storyworld",
        key,
        user_jwt=USER.raw_token,
    )
    assert up["byteLength"] == len(FAKE_WAV)
    assert signed is not None
    assert signed.startswith("https://zehysvtsqcsfaimjdiqk.supabase.co/storage/v1/")
    assert all(apikey == "sb_publishable_test_only" for _, apikey, _ in seen)
    assert all(auth == f"Bearer {USER.raw_token}" for _, _, auth in seen)


def test_retry_endpoint_validation_and_duplicate_lock() -> None:
    app.dependency_overrides[require_auth] = lambda: USER
    app.dependency_overrides[get_settings] = lambda: _settings()
    try:
        client = TestClient(app)

        bad = client.post(f"/api/v1/stories/{STORY_ID}/jobs/nonexistent_step/retry")
        assert bad.status_code == 400
        assert bad.json()["code"] == "INVALID_STEP_KEY"

        story_ok = {
            "id": STORY_ID,
            "family_id": FAM_ID,
            "title": "T",
            "narrator_name": "E",
            "original_language": "te-IN",
            "original_transcript": "కథ",
            "english_translation": "Story",
            "consent_recorded": True,
        }
        step_row = {
            "step_key": "final_published",
            "status": "awaiting_backend",
            "provider": None,
            "error_code": None,
        }
        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                side_effect=_mock_select(story_ok, [], step_row),
            ),
            patch(
                "app.api.v1.vault.DataGateway.update_rows",
                new=AsyncMock(return_value={**step_row, "status": "pending"}),
            ),
        ):
            manual = client.post(f"/api/v1/stories/{STORY_ID}/jobs/final_published/retry")
        assert manual.status_code == 200
        assert manual.json()["queued"] is False
        assert manual.json()["jobMode"] == "manual-step"

        narr_step = {
            "step_key": "narration_generation",
            "status": "pending",
            "provider": BULBUL_MODEL,
            "error_code": None,
        }
        scenes = [{"id": SCENE_ID, "scene_order": 1, "title": "S1", "caption": "C1"}]
        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                side_effect=_mock_select(story_ok, scenes, narr_step),
            ),
            patch(
                "app.api.v1.vault.JobDispatcher.acquire_lock",
                new=AsyncMock(return_value=False),
            ),
        ):
            dup = client.post(f"/api/v1/stories/{STORY_ID}/jobs/narration_generation/retry")
        assert dup.status_code == 409
        assert dup.json()["code"] == "JOB_ALREADY_IN_PROGRESS"

        app.dependency_overrides[get_settings] = lambda: _settings(redis_url="")
        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                side_effect=_mock_select(story_ok, scenes, narr_step),
            ),
            patch(
                "app.api.v1.vault.DataGateway.update_rows",
                new=AsyncMock(return_value={**narr_step, "status": "failed"}),
            ),
        ):
            no_q = client.post(f"/api/v1/stories/{STORY_ID}/jobs/narration_generation/retry")
        assert no_q.status_code == 503
        assert no_q.json()["code"] == "QUEUE_UNAVAILABLE"
    finally:
        app.dependency_overrides.clear()


def test_retry_narration_happy_path_and_storage_failure_honesty() -> None:
    story_ok = {
        "id": STORY_ID,
        "family_id": FAM_ID,
        "title": "Sankranti",
        "narrator_name": "Elder",
        "original_language": "te-IN",
        "original_transcript": "మనం ఇంట్లో కథలు చెప్పుకున్నాం.",
        "english_translation": "We shared stories at home.",
        "consent_recorded": True,
    }
    scenes = [{"id": SCENE_ID, "scene_order": 1, "title": "Opening", "caption": "C1"}]
    narr_step = {
        "step_key": "narration_generation",
        "status": "awaiting_backend",
        "provider": BULBUL_MODEL,
        "error_code": None,
    }

    app.dependency_overrides[require_auth] = lambda: USER
    app.dependency_overrides[get_settings] = lambda: _settings()
    try:
        client = TestClient(app)

        updated_calls: list[tuple[str, str]] = []

        async def _fake_update(_user: Any, table: str, **kwargs: Any) -> dict[str, Any]:
            body = kwargs["rest_body"]
            val = str(body.get("status") or body.get("narration_audio_key"))
            updated_calls.append((table, val))
            if table == "story_scenes":
                return {"id": SCENE_ID, "narration_audio_key": body["narration_audio_key"]}
            return {
                "step_key": "narration_generation",
                "status": body["status"],
                "provider": body.get("provider", BULBUL_MODEL),
                "error_code": body.get("error_code"),
            }

        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                side_effect=_mock_select(story_ok, scenes, narr_step),
            ),
            patch("app.api.v1.vault.DataGateway.update_rows", side_effect=_fake_update),
            patch(
                "app.api.v1.vault.JobDispatcher.acquire_lock",
                new=AsyncMock(return_value=True),
            ),
            patch("app.api.v1.vault.JobDispatcher.release_lock", new=AsyncMock()),
            patch(
                "app.api.v1.vault.JobDispatcher.enqueue",
                new=AsyncMock(
                    return_value=EnqueuedJob(
                        "job-99", "narration_generation", "redis-queue", "now"
                    )
                ),
            ),
            patch(
                "app.api.v1.vault.JobDispatcher.wait_for_result",
                new=AsyncMock(return_value={"status": "audio_generated", "jobId": "job-99"}),
            ),
            patch(
                "app.api.v1.vault.JobDispatcher.consume_ephemeral_audio",
                new=AsyncMock(
                    return_value={
                        "audioBase64": FAKE_WAV_B64,
                        "mimeType": "audio/wav",
                        "provider": BULBUL_MODEL,
                        "requestId": "req-99",
                        "latencyMs": 320,
                    }
                ),
            ),
            patch("app.api.v1.vault.JobDispatcher.update_job_result", new=AsyncMock()),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.upload_object_as_user",
                new=AsyncMock(
                    return_value={"bucket": "setu-storyworld", "byteLength": len(FAKE_WAV)}
                ),
            ),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.create_signed_download_url_as_user",
                new=AsyncMock(return_value="https://example.invalid/signed.wav"),
            ),
        ):
            ok = client.post(f"/api/v1/stories/{STORY_ID}/jobs/narration_generation/retry")

        assert ok.status_code == 200
        body = ok.json()
        assert body["queued"] is True
        assert body["audioGenerated"] is True
        assert body["persisted"] is True
        assert body["step"]["status"] == "completed"
        assert body["signedUrl"] == "https://example.invalid/signed.wav"
        assert ("story_processing_jobs", "pending") in updated_calls
        assert any(t == "story_scenes" for t, _ in updated_calls)
        assert ("story_processing_jobs", "completed") in updated_calls

        fail_calls: list[str] = []

        async def _fake_update_fail(_user: Any, _table: str, **kwargs: Any) -> dict[str, Any]:
            st = str(kwargs["rest_body"].get("status", ""))
            fail_calls.append(st)
            return {
                "step_key": "narration_generation",
                "status": st,
                "provider": BULBUL_MODEL,
                "error_code": kwargs["rest_body"].get("error_code"),
            }

        storage_denied = ApiAppError(
            code="STORAGE_UPLOAD_HTTP_403", message="Denied", status_code=403
        )
        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                side_effect=_mock_select(story_ok, scenes, narr_step),
            ),
            patch("app.api.v1.vault.DataGateway.update_rows", side_effect=_fake_update_fail),
            patch(
                "app.api.v1.vault.JobDispatcher.acquire_lock",
                new=AsyncMock(return_value=True),
            ),
            patch("app.api.v1.vault.JobDispatcher.release_lock", new=AsyncMock()),
            patch(
                "app.api.v1.vault.JobDispatcher.enqueue",
                new=AsyncMock(
                    return_value=EnqueuedJob(
                        "job-100", "narration_generation", "redis-queue", "now"
                    )
                ),
            ),
            patch(
                "app.api.v1.vault.JobDispatcher.wait_for_result",
                new=AsyncMock(return_value={"status": "audio_generated", "jobId": "job-100"}),
            ),
            patch(
                "app.api.v1.vault.JobDispatcher.consume_ephemeral_audio",
                new=AsyncMock(
                    return_value={
                        "audioBase64": FAKE_WAV_B64,
                        "mimeType": "audio/wav",
                        "provider": BULBUL_MODEL,
                    }
                ),
            ),
            patch("app.api.v1.vault.JobDispatcher.update_job_result", new=AsyncMock()),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.upload_object_as_user",
                new=AsyncMock(side_effect=storage_denied),
            ),
        ):
            fail_res = client.post(f"/api/v1/stories/{STORY_ID}/jobs/narration_generation/retry")

        assert fail_res.status_code == 403
        assert "completed" not in fail_calls
        assert "failed" in fail_calls
    finally:
        app.dependency_overrides.clear()


def test_narration_audio_download_endpoint() -> None:
    app.dependency_overrides[require_auth] = lambda: USER
    app.dependency_overrides[get_settings] = lambda: _settings()
    try:
        client = TestClient(app)
        story = {"id": STORY_ID, "family_id": FAM_ID, "visibility": "family"}
        empty_scenes = [{"id": SCENE_ID, "scene_order": 1, "narration_audio_key": None}]
        with patch(
            "app.api.v1.vault.DataGateway.select_rows",
            side_effect=_mock_select(story, empty_scenes, None),
        ):
            assert client.get(f"/api/v1/stories/{STORY_ID}/narration-audio").status_code == 404

        audio_key = f"{FAM_ID}/{USER.user_id}/a.wav"
        filled_scenes = [{"id": SCENE_ID, "scene_order": 1, "narration_audio_key": audio_key}]
        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                side_effect=_mock_select(story, filled_scenes, None),
            ),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.create_signed_download_url_as_user",
                new=AsyncMock(return_value="https://example.invalid/signed.wav"),
            ),
        ):
            res = client.get(f"/api/v1/stories/{STORY_ID}/narration-audio")
        assert res.status_code == 200
        assert res.json()["signedUrl"] == "https://example.invalid/signed.wav"
    finally:
        app.dependency_overrides.clear()
