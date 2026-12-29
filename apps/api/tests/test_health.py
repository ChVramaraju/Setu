from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import app

client = TestClient(app)


def test_liveness_endpoint() -> None:
    response = client.get("/health/live")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_readiness_endpoint_reflects_configuration() -> None:
    with patch(
        "app.main.get_settings",
        return_value=Settings(
            supabase_url="https://example.supabase.co",
            supabase_anon_key="sb_publishable_test_only",
        ),
    ):
        ready = client.get("/health/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"

    with patch(
        "app.main.get_settings",
        return_value=Settings(
            _env_file=None,
            supabase_url="",
            supabase_anon_key="",
            database_url="",
        ),
    ):
        degraded = client.get("/health/ready")
    assert degraded.status_code == 503
    assert degraded.json()["status"] == "degraded"
