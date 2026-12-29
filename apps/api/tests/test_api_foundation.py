from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.main import app

client = TestClient(app)


def test_liveness_includes_request_id() -> None:
    response = client.get("/health/live")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert "x-request-id" in response.headers


def test_readiness_reports_honest_configuration_flags() -> None:
    response = client.get("/health/ready")
    assert response.status_code in (200, 503)
    body = response.json()
    assert body["service"] == "setu-api"
    assert body["status"] == ("ready" if response.status_code == 200 else "degraded")
    assert "databaseConfigured" in body
    assert "authConfigured" in body
    assert "sarvamConfigured" in body


def test_protected_endpoint_rejects_missing_bearer_token() -> None:
    response = client.get("/api/v1/families")
    assert response.status_code == 401
    body = response.json()
    assert body["code"] == "AUTH_REQUIRED"
    assert body["status"] == 401
    assert "requestId" in body


def test_locked_consent_returns_403_even_when_authenticated() -> None:
    fake_user = AuthenticatedUser(
        user_id="11111111-1111-1111-1111-111111111111",
        email="alice@example.invalid",
        role="authenticated",
        raw_token="stub-token",
    )
    from app.core.config import Settings, get_settings

    app.dependency_overrides[require_auth] = lambda: fake_user
    app.dependency_overrides[get_settings] = lambda: Settings(
        app_env="test", supabase_url="", supabase_anon_key="", database_url="", sarvam_api_key=""
    )
    try:
        for locked in ("voice_cloning", "whatsapp_notifications", "voice_calling"):
            res = client.patch(f"/api/v1/me/consents/{locked}", json={"granted": True})
            assert res.status_code == 403
            assert res.json()["code"] == "CAPABILITY_LOCKED"
    finally:
        app.dependency_overrides.clear()


def test_scam_shield_heuristic_returns_calibrated_high_risk() -> None:
    fake_user = AuthenticatedUser(
        user_id="11111111-1111-1111-1111-111111111111",
        email="alice@example.invalid",
        role="authenticated",
        raw_token="stub-token",
    )
    from app.core.config import Settings, get_settings

    app.dependency_overrides[require_auth] = lambda: fake_user
    app.dependency_overrides[get_settings] = lambda: Settings(
        app_env="test", supabase_url="", supabase_anon_key="", database_url="", sarvam_api_key=""
    )
    try:
        res = client.post(
            "/api/v1/safety/analyze",
            json={
                "text": "URGENT KYC blocked! Share your OTP immediately to prevent arrest.",
                "url": "http://bit.ly/example",
                "language": "en-IN",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["riskCategory"] == "high_risk"
        assert body["analysisSource"] == "local-heuristic"
        assert "definitive fraud verdict" in body["explanation"]
    finally:
        app.dependency_overrides.clear()


def test_document_upload_rejects_disallowed_mime_type() -> None:
    fake_user = AuthenticatedUser(
        user_id="11111111-1111-1111-1111-111111111111",
        email="alice@example.invalid",
        role="authenticated",
        raw_token="stub-token",
    )
    from app.core.config import Settings, get_settings

    app.dependency_overrides[require_auth] = lambda: fake_user
    app.dependency_overrides[get_settings] = lambda: Settings(
        app_env="test", supabase_url="", supabase_anon_key="", database_url="", sarvam_api_key=""
    )
    try:
        res = client.post(
            "/api/v1/documents/uploads",
            json={
                "fileName": "script.exe",
                "mimeType": "application/x-msdownload",
                "sizeBytes": 1024,
                "category": "general",
                "visibility": "private",
            },
        )
        assert res.status_code == 400
        assert res.json()["code"] == "UNSUPPORTED_MEDIA_TYPE"
    finally:
        app.dependency_overrides.clear()


def test_storyworld_requires_explicit_consent_recorded() -> None:
    fake_user = AuthenticatedUser(
        user_id="11111111-1111-1111-1111-111111111111",
        email="alice@example.invalid",
        role="authenticated",
        raw_token="stub-token",
    )
    from app.core.config import Settings, get_settings

    app.dependency_overrides[require_auth] = lambda: fake_user
    app.dependency_overrides[get_settings] = lambda: Settings(
        app_env="test", supabase_url="", supabase_anon_key="", database_url="", sarvam_api_key=""
    )
    try:
        res = client.post(
            "/api/v1/families/11111111-1111-1111-1111-111111111111/stories",
            json={
                "title": "Unconsented Story",
                "narratorName": "Elder",
                "originalTranscript": "Test",
                "consentRecorded": False,
            },
        )
        assert res.status_code == 422
        assert res.json()["code"] == "VALIDATION_ERROR"
    finally:
        app.dependency_overrides.clear()
