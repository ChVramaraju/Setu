"""Tests for safe post-commit private Storage cleanup and idempotent retry."""

from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.integrations.storage import PrivateStorageAdapter, is_private_family_object_key
from app.main import app

USER_A = AuthenticatedUser(
    user_id="11111111-1111-4111-8111-111111111111",
    email="alice@example.invalid",
    role="authenticated",
    raw_token="alice.es256.jwt",
)
FAM_A = "22222222-2222-4222-8222-222222222222"
FAM_B = "99999999-9999-4999-8999-999999999999"
OTHER_USER = "88888888-8888-4888-8888-888888888888"
STORY_ID = "33333333-3333-4333-8333-333333333333"
GOOD_KEY = f"{FAM_A}/{USER_A.user_id}/s1-narration.wav"
SECOND_KEY = f"{FAM_A}/{USER_A.user_id}/s2-original.wav"
FOREIGN_FAM_KEY = f"{FAM_B}/{USER_A.user_id}/other.wav"
FOREIGN_USER_KEY = f"{FAM_A}/{OTHER_USER}/other.wav"


def _settings() -> Settings:
    return Settings(
        app_env="test",
        supabase_url="https://zehysvtsqcsfaimjdiqk.supabase.co",
        supabase_anon_key="sb_publishable_test_only",
        supabase_service_role_key="NEVER_USE_ME",
    )


def test_is_private_family_object_key_blocks_traversal_and_foreign_paths() -> None:
    assert is_private_family_object_key(GOOD_KEY, family_id=FAM_A) is True
    assert is_private_family_object_key(GOOD_KEY, family_id=FAM_A, owner_user_id=USER_A.user_id)
    assert is_private_family_object_key(
        "/images/landing/storyworld-grandmother.jpg", family_id=FAM_A
    ) is False
    assert is_private_family_object_key("https://example.invalid/a.wav", family_id=FAM_A) is False
    assert is_private_family_object_key(f"{FAM_A}/../{OTHER_USER}/a.wav", family_id=FAM_A) is False
    assert is_private_family_object_key(FOREIGN_FAM_KEY, family_id=FAM_A) is False
    assert (
        is_private_family_object_key(
            FOREIGN_USER_KEY, family_id=FAM_A, owner_user_id=USER_A.user_id
        )
        is False
    )


@pytest.mark.asyncio
async def test_storage_delete_objects_handles_deleted_missing_and_partial_failure() -> None:
    seen_headers: list[tuple[str, str]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen_headers.append(
            (req.headers.get("apikey", ""), req.headers.get("authorization", ""))
        )
        if req.url.path.endswith("s1-narration.wav"):
            return httpx.Response(200, json={"message": "Successfully deleted"})
        if req.url.path.endswith("missing-404.wav"):
            return httpx.Response(404, json={"error": "not_found"})
        if req.url.path.endswith("missing-400.wav"):
            return httpx.Response(
                400, json={"statusCode": "404", "error": "not_found", "message": "Object not found"}
            )
        if req.url.path.endswith("transient-500.wav"):
            return httpx.Response(500, json={"error": "internal"})
        return httpx.Response(403, json={"error": "forbidden"})

    adapter = PrivateStorageAdapter(_settings(), transport=httpx.MockTransport(handler))
    res = await adapter.delete_objects_as_user(
        "setu-storyworld",
        [
            GOOD_KEY,
            f"{FAM_A}/{USER_A.user_id}/missing-404.wav",
            f"{FAM_A}/{USER_A.user_id}/missing-400.wav",
            f"{FAM_A}/{USER_A.user_id}/transient-500.wav",
            FOREIGN_USER_KEY,
        ],
        user_jwt=USER_A.raw_token,
    )
    assert res["status"] == "partial_failure"
    assert res["deletedKeys"] == [GOOD_KEY]
    assert len(res["missingKeys"]) == 2
    assert len(res["failedKeys"]) == 2
    assert res["retryable"] is True
    assert all(apikey == "sb_publishable_test_only" for apikey, _ in seen_headers)
    assert all(auth == f"Bearer {USER_A.raw_token}" for _, auth in seen_headers)


def test_delete_story_deletes_db_first_then_only_story_private_keys() -> None:
    app.dependency_overrides[require_auth] = lambda: USER_A
    app.dependency_overrides[get_settings] = _settings
    try:
        client = TestClient(app)
        call_order: list[str] = []

        async def _select(_user: Any, table: str, **_kw: Any) -> list[dict[str, Any]]:
            if table == "stories":
                return [
                    {
                        "id": STORY_ID,
                        "family_id": FAM_A,
                        "owner_user_id": USER_A.user_id,
                        "original_audio_key": SECOND_KEY,
                    }
                ]
            if table == "story_scenes":
                return [
                    {
                        "id": "sc1",
                        "image_storage_key": "/images/landing/storyworld-grandmother.jpg",
                        "narration_audio_key": GOOD_KEY,
                    },
                    {
                        "id": "sc2",
                        "image_storage_key": FOREIGN_FAM_KEY,
                        "narration_audio_key": None,
                    },
                ]
            return []

        async def _delete_db(_user: Any, _table: str, **_kw: Any) -> bool:
            call_order.append("db_delete")
            return True

        async def _delete_storage(
            _self: Any, _bucket: str, keys: list[str], **_kw: Any
        ) -> dict[str, Any]:
            call_order.append(f"storage_delete:{','.join(keys)}")
            return {
                "bucket": "setu-storyworld",
                "status": "completed",
                "deletedKeys": keys,
                "missingKeys": [],
                "failedKeys": [],
                "retryable": False,
            }

        with (
            patch("app.api.v1.vault.DataGateway.select_rows", side_effect=_select),
            patch("app.api.v1.vault.DataGateway.delete_rows", side_effect=_delete_db),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.delete_objects_as_user",
                new=_delete_storage,
            ),
        ):
            resp = client.delete(f"/api/v1/families/{FAM_A}/stories/{STORY_ID}")

        assert resp.status_code == 200
        assert call_order[0] == "db_delete"
        assert call_order[1] == f"storage_delete:{SECOND_KEY},{GOOD_KEY}"
        assert resp.json()["storageCleanup"]["status"] == "completed"
    finally:
        app.dependency_overrides.clear()


def test_unauthorized_delete_never_deletes_storage_objects() -> None:
    app.dependency_overrides[require_auth] = lambda: USER_A
    app.dependency_overrides[get_settings] = _settings
    try:
        client = TestClient(app)
        storage_mock = AsyncMock()
        with (
            patch("app.api.v1.vault.DataGateway.select_rows", new=AsyncMock(return_value=[])),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.delete_objects_as_user",
                new=storage_mock,
            ),
        ):
            resp = client.delete(f"/api/v1/families/{FAM_A}/stories/{STORY_ID}")
        assert resp.status_code == 404
        storage_mock.assert_not_awaited()

        # Also when SELECT sees story but RLS DELETE affects 0 rows
        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                new=AsyncMock(
                    return_value=[
                        {
                            "id": STORY_ID,
                            "family_id": FAM_A,
                            "owner_user_id": OTHER_USER,
                            "original_audio_key": GOOD_KEY,
                        }
                    ]
                ),
            ),
            patch("app.api.v1.vault.DataGateway.delete_rows", new=AsyncMock(return_value=False)),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.delete_objects_as_user",
                new=storage_mock,
            ),
        ):
            resp2 = client.delete(f"/api/v1/families/{FAM_A}/stories/{STORY_ID}")
        assert resp2.status_code == 404
        storage_mock.assert_not_awaited()
    finally:
        app.dependency_overrides.clear()


def test_cleanup_retry_rejects_foreign_keys_and_skips_active_story_objects() -> None:
    app.dependency_overrides[require_auth] = lambda: USER_A
    app.dependency_overrides[get_settings] = _settings
    try:
        client = TestClient(app)
        orphan_key = f"{FAM_A}/{USER_A.user_id}/orphan.wav"

        async def _select(_user: Any, table: str, **_kw: Any) -> list[dict[str, Any]]:
            if table == "families":
                return [{"id": FAM_A}]
            if table == "stories":
                return [{"id": "active-s1", "original_audio_key": None}]
            if table == "story_scenes":
                return [
                    {
                        "story_id": "active-s1",
                        "image_storage_key": None,
                        "narration_audio_key": GOOD_KEY,
                    }
                ]
            return []

        # Foreign user prefix rejected 400
        with patch("app.api.v1.vault.DataGateway.select_rows", side_effect=_select):
            bad = client.post(
                f"/api/v1/families/{FAM_A}/storage/cleanup-retry",
                json={"keys": [FOREIGN_USER_KEY]},
            )
        assert bad.status_code == 400
        assert bad.json()["code"] == "INVALID_STORAGE_KEY"

        # Active referenced key skipped; only orphan deleted
        deleted_arg: list[str] = []

        async def _delete_storage(
            _self: Any, _bucket: str, keys: list[str], **_kw: Any
        ) -> dict[str, Any]:
            deleted_arg.extend(keys)
            return {
                "bucket": "setu-storyworld",
                "status": "completed",
                "deletedKeys": keys,
                "missingKeys": [],
                "failedKeys": [],
                "retryable": False,
            }

        with (
            patch("app.api.v1.vault.DataGateway.select_rows", side_effect=_select),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.delete_objects_as_user",
                new=_delete_storage,
            ),
        ):
            ok = client.post(
                f"/api/v1/families/{FAM_A}/storage/cleanup-retry",
                json={"keys": [GOOD_KEY, orphan_key]},
            )
        assert ok.status_code == 200
        assert ok.json()["skippedReferencedKeys"] == [GOOD_KEY]
        assert deleted_arg == [orphan_key]
    finally:
        app.dependency_overrides.clear()
