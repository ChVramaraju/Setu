from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway

router = APIRouter(tags=["platform"])

_NOTIFICATION_COLS = "id,category,title,detail,href,read_at,created_at"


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
        rest_params={
            "user_id": f"eq.{user.user_id}",
            "order": "created_at.desc",
            "limit": "50",
        },
        rest_select=_NOTIFICATION_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.patch("/notifications/read-all")
async def mark_all_notifications_read(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    now_iso = datetime.now(UTC).isoformat()
    gw = DataGateway(settings)
    await gw.update_rows(
        user,
        "notifications",
        sql=(
            "UPDATE public.notifications SET read_at = timezone('utc', now()) "
            "WHERE user_id = $1::uuid AND read_at IS NULL RETURNING id, read_at"
        ),
        sql_params=(user.user_id,),
        rest_params={"user_id": f"eq.{user.user_id}", "read_at": "is.null"},
        rest_body={"read_at": now_iso},
        rest_select="id,read_at",
    )
    return {"markedAllRead": True, "readAt": now_iso}


@router.patch("/notifications/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    nid = str(parse_uuid(notification_id, field_name="notification_id"))
    now_iso = datetime.now(UTC).isoformat()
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
        rest_body={"read_at": now_iso},
        rest_select="id,read_at",
    )
    if updated is None:
        raise ApiAppError(code="NOT_FOUND", message="Notification not found.", status_code=404)
    return updated


@router.get("/system/capabilities")
async def get_system_capabilities(
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Honest capability availability flags (zero secret values exposed)."""
    return {
        "auth": {"configured": settings.auth_configured, "algorithm": "ES256/RS256-JWKS"},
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


@router.get("/system/health-detail")
async def get_system_health_detail(
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Safe operator readiness checklist (strictly boolean flags, zero secret values)."""
    return {
        "env": settings.app_env,
        "services": {
            "supabaseAuthJwks": settings.auth_configured,
            "supabasePostgrest": settings.postgrest_configured,
            "directPostgresPool": settings.db_configured,
            "storageSignedUrls": settings.storage_signing_configured,
            "sarvamAi": settings.sarvam_configured,
            "resendEmail": settings.email_configured,
            "redisQueue": settings.redis_configured,
        },
        "missingEnvKeys": [
            key
            for key, ok in (
                ("SARVAM_API_KEY", settings.sarvam_configured),
                ("DATABASE_URL", settings.db_configured),
                ("SUPABASE_SERVICE_ROLE_KEY", settings.storage_signing_configured),
                ("RESEND_API_KEY/EMAIL_FROM", settings.email_configured),
                ("REDIS_URL", settings.redis_configured),
            )
            if not ok
        ],
        "deferredIntegrations": [
            "whatsapp",
            "instagram",
            "facebook",
            "gmail",
            "telegram",
        ],
    }
