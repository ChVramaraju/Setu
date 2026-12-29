"""Tests for persistent memory audio (setu-memories) and document extraction_provider badge."""

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.main import app

client = TestClient(app)

FAM_ID = "3ac84291-ddac-4dcb-823e-981d2cc7295f"
MEM_ID = "22222222-2222-4222-8222-222222222222"
USER_ID = "11111111-1111-4111-8111-111111111111"

FAKE_USER = AuthenticatedUser(
    user_id=USER_ID,
    email="owner@example.invalid",
    role="authenticated",
    raw_token="stub-es256-jwt",
)

FAKE_SETTINGS = Settings(
    supabase_url="https://example.supabase.co",
    supabase_anon_key="sb_publishable_test_only",
    sarvam_api_key="",
)


def test_upload_and_fetch_memory_audio_uses_caller_jwt_storage() -> None:
    app.dependency_overrides[require_auth] = lambda: FAKE_USER
    app.dependency_overrides[get_settings] = lambda: FAKE_SETTINGS
    try:
        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                new=AsyncMock(
                    return_value=[
                        {"id": MEM_ID, "family_id": FAM_ID, "owner_user_id": USER_ID}
                    ]
                ),
            ),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.upload_object_as_user",
                new=AsyncMock(
                    return_value={
                        "bucket": "setu-memories",
                        "storageKey": f"{FAM_ID}/{USER_ID}/obj-voice.webm",
                        "byteLength": 64,
                        "mimeType": "audio/webm",
                    }
                ),
            ) as mock_upload,
            patch(
                "app.api.v1.vault.DataGateway.insert_row",
                new=AsyncMock(
                    return_value={
                        "id": "asset-1",
                        "memory_id": MEM_ID,
                        "storage_bucket": "setu-memories",
                        "storage_key": f"{FAM_ID}/{USER_ID}/obj-voice.webm",
                        "mime_type": "audio/webm",
                    }
                ),
            ),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.create_signed_download_url_as_user",
                new=AsyncMock(return_value="https://example.supabase.co/signed-audio"),
            ),
        ):
            resp = client.post(
                f"/api/v1/families/{FAM_ID}/memories/{MEM_ID}/audio",
                files={"file": ("voice.webm", b"WEBM" + b"\x00" * 60, "audio/webm")},
            )
        assert resp.status_code == 201
        body = resp.json()
        assert body["bucket"] == "setu-memories"
        assert body["signedUrl"] == "https://example.supabase.co/signed-audio"
        mock_upload.assert_awaited_once()
        assert mock_upload.await_args is not None
        assert mock_upload.await_args.kwargs["user_jwt"] == "stub-es256-jwt"
    finally:
        app.dependency_overrides.clear()


def test_delete_memory_cleans_associated_private_audio_objects() -> None:
    app.dependency_overrides[require_auth] = lambda: FAKE_USER
    app.dependency_overrides[get_settings] = lambda: FAKE_SETTINGS
    key = f"{FAM_ID}/{USER_ID}/11111111-1111-4111-8111-111111111111-voice.webm"
    try:
        with (
            patch(
                "app.api.v1.vault.DataGateway.select_rows",
                new=AsyncMock(
                    return_value=[{"storage_bucket": "setu-memories", "storage_key": key}]
                ),
            ),
            patch("app.api.v1.vault.DataGateway.delete_rows", new=AsyncMock(return_value=True)),
            patch(
                "app.api.v1.vault.PrivateStorageAdapter.delete_objects_as_user",
                new=AsyncMock(
                    return_value={
                        "bucket": "setu-memories",
                        "status": "completed",
                        "deletedKeys": [key],
                        "missingKeys": [],
                        "failedKeys": [],
                        "retryable": False,
                    }
                ),
            ) as mock_del,
        ):
            resp = client.delete(f"/api/v1/families/{FAM_ID}/memories/{MEM_ID}")
        assert resp.status_code == 200
        assert resp.json()["storageCleanup"]["status"] == "completed"
        mock_del.assert_awaited_once_with(
            "setu-memories", [key], user_jwt="stub-es256-jwt"
        )
    finally:
        app.dependency_overrides.clear()


def test_list_documents_enriches_persisted_extraction_provider() -> None:
    app.dependency_overrides[require_auth] = lambda: FAKE_USER
    app.dependency_overrides[get_settings] = lambda: FAKE_SETTINGS
    doc_id = "44444444-4444-4444-8444-444444444444"
    try:
        with patch(
            "app.api.v1.documents.DataGateway.select_rows",
            new=AsyncMock(
                side_effect=[
                    [{"id": doc_id, "file_name": "bill.txt", "category": "utility"}],
                    [
                        {
                            "document_id": doc_id,
                            "summary": "Telugu summary",
                            "source": "local-extraction",
                        }
                    ],
                    [{"document_id": doc_id, "provider": "sarvam-105b", "status": "succeeded"}],
                ]
            ),
        ):
            resp = client.get("/api/v1/documents")
        assert resp.status_code == 200
        item = resp.json()["items"][0]
        assert item["extraction"]["source"] == "local-extraction"
        assert item["extraction_provider"] == "sarvam-105b"
    finally:
        app.dependency_overrides.clear()
