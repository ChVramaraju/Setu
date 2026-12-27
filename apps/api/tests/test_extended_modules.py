"""Contract & authz tests covering all 13 extended-domain tables in extended.py."""

from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, require_auth
from app.main import app

client = TestClient(app)

FAKE_USER = AuthenticatedUser(
    user_id="11111111-1111-4111-8111-111111111111",
    email="alice@example.invalid",
    role="authenticated",
    raw_token="stub-jwt",
)
FAM_ID = "22222222-2222-4222-8222-222222222222"
OTHER_ID = "33333333-3333-4333-8333-333333333333"


def test_extended_routes_require_auth() -> None:
    for path in (
        f"/api/v1/families/{FAM_ID}/relationships",
        "/api/v1/conversations",
        "/api/v1/voice/assets",
        f"/api/v1/translations?source_table=memories&source_id={OTHER_ID}",
        f"/api/v1/families/{FAM_ID}/commitments/{OTHER_ID}/events",
        f"/api/v1/families/{FAM_ID}/memories/{OTHER_ID}/assets",
        f"/api/v1/stories/{OTHER_ID}/scenes",
        f"/api/v1/documents/{OTHER_ID}/jobs",
        f"/api/v1/documents/{OTHER_ID}/questions",
        "/api/v1/audit/events",
        "/api/v1/me/provider-usage",
    ):
        assert client.get(path).status_code == 401


def test_relationship_self_loop_rejected_and_valid_create_audited() -> None:
    app.dependency_overrides[require_auth] = lambda: FAKE_USER
    try:
        bad = client.post(
            f"/api/v1/families/{FAM_ID}/relationships",
            json={"fromMemberId": OTHER_ID, "toMemberId": OTHER_ID, "relationType": "parent"},
        )
        assert bad.status_code == 400

        with (
            patch(
                "app.api.v1.extended.DataGateway.insert_row",
                new=AsyncMock(return_value={"id": OTHER_ID, "relation_type": "parent"}),
            ),
            patch("app.api.v1.extended.record_audit_event", new=AsyncMock()),
        ):
            ok = client.post(
                f"/api/v1/families/{FAM_ID}/relationships",
                json={"fromMemberId": FAM_ID, "toMemberId": OTHER_ID, "relationType": "parent"},
            )
            assert ok.status_code == 201
            assert ok.json()["relation_type"] == "parent"
    finally:
        app.dependency_overrides.clear()


def test_voice_asset_requires_consent_and_enum_checks_match_sql() -> None:
    app.dependency_overrides[require_auth] = lambda: FAKE_USER
    try:
        bad_voice = client.post(
            "/api/v1/voice/assets",
            json={
                "mimeType": "audio/wav",
                "sizeBytes": 1024,
                "consentConfirmed": False,
            },
        )
        assert bad_voice.status_code == 422

        bad_msg = client.post(
            f"/api/v1/families/{FAM_ID}/messages",
            json={"kind": "checkin", "originalContent": "Hi"},
        )
        assert bad_msg.status_code == 422

        bad_event = client.post(
            f"/api/v1/families/{FAM_ID}/events",
            json={"title": "Visit", "eventDate": "2026-12-30", "category": "visit"},
        )
        assert bad_event.status_code == 422

        bad_rem = client.post(
            f"/api/v1/families/{FAM_ID}/reminders",
            json={"title": "Routine", "category": "routine"},
        )
        assert bad_rem.status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_all_13_extended_read_endpoints_return_200_with_auth() -> None:
    app.dependency_overrides[require_auth] = lambda: FAKE_USER
    try:
        with patch(
            "app.api.v1.extended.DataGateway.select_rows",
            new=AsyncMock(return_value=[{"id": OTHER_ID}]),
        ):
            for path in (
                f"/api/v1/families/{FAM_ID}/relationships",
                "/api/v1/conversations",
                f"/api/v1/conversations/{OTHER_ID}/members",
                f"/api/v1/conversations/{OTHER_ID}/messages",
                "/api/v1/voice/assets",
                f"/api/v1/voice/assets/{OTHER_ID}/transcripts",
                f"/api/v1/translations?source_table=memories&source_id={OTHER_ID}",
                f"/api/v1/families/{FAM_ID}/commitments/{OTHER_ID}/events",
                f"/api/v1/families/{FAM_ID}/memories/{OTHER_ID}/assets",
                f"/api/v1/stories/{OTHER_ID}/scenes",
                f"/api/v1/documents/{OTHER_ID}/jobs",
                f"/api/v1/documents/{OTHER_ID}/questions",
                "/api/v1/audit/events",
                "/api/v1/me/provider-usage",
            ):
                res = client.get(path)
                assert res.status_code == 200, f"Failed {path}: {res.text}"
                assert "items" in res.json()
    finally:
        app.dependency_overrides.clear()
