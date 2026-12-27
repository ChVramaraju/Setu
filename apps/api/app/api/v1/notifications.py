from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway

router = APIRouter(tags=["platform"])


@router.get("/notifications")
async def list_notifications(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "notifications",
        sql=(
            "SELECT id, category, title, detail, href, read_at, created_at "
            "FROM public.notifications WHERE user_id = $1::uuid "
            "ORDER BY created_at DESC LIMIT 50"
        ),
        sql_params=(user.user_id,),
        rest_params={"order": "created_at.desc", "limit": "50"},
    )
    return {"items": items, "adapter": gw.active_mode}


@router.patch("/notifications/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    nid = str(parse_uuid(notification_id, field_name="notification_id"))
    gw = DataGateway(settings)
    updated = await gw.update_rows(
        user,
        "notifications",
        sql=(
            "UPDATE public.notifications SET read_at = timezone('utc', now()) "
            "WHERE id = $1::uuid AND user_id = $2::uuid "
            "RETURNING id, read_at"
        ),
        sql_params=(nid, user.user_id),
        rest_params={"id": f"eq.{nid}", "user_id": f"eq.{user.user_id}"},
        rest_body={"read_at": "now()"},
    )
    return updated or {"id": nid, "read_at": None}


@router.get("/system/capabilities")
async def get_system_capabilities(
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Honest capability availability flags (zero secret values exposed)."""
    return {
        "auth": {"configured": settings.auth_configured, "algorithm": "ES256-JWKS"},
        "database": {
            "asyncpgConfigured": settings.db_configured,
            "postgrestConfigured": settings.postgrest_configured,
        },
        "storage": {
            "privateBuckets": [
                "setu-memories",
                "setu-voice",
                "setu-documents",
                "setu-storyworld",
            ],
            "signedUrlsConfigured": settings.storage_signing_configured,
        },
        "providers": {
            "sarvam": settings.sarvam_configured,
            "gemini": settings.gemini_configured,
            "email": settings.email_configured,
            "redisQueue": settings.redis_configured,
        },
        "lockedCapabilities": [
            "whatsapp_notifications",
            "voice_calling",
            "voice_cloning",
        ],
    }
