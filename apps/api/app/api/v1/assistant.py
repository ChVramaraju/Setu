from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.rate_limit import rate_limiter
from app.integrations.orchestrator import AssistantOrchestrator
from app.integrations.sarvam import SarvamProvider
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import AssistantChatRequest, SupportedLocale

router = APIRouter(tags=["assistant"])


@router.post("/assistant/chat")
async def assistant_chat(
    payload: AssistantChatRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    orchestrator = AssistantOrchestrator(sarvam)
    return await orchestrator.respond(
        message=payload.message,
        language=payload.language,
        authorized_context=None,
    )


@router.post("/voice/sessions", status_code=201)
async def create_voice_session(
    locale: SupportedLocale,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    family_id: str | None = None,
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id")) if family_id else None
    provider = "sarvam-realtime" if settings.sarvam_configured else "browser-fallback"
    gw = DataGateway(settings)
    row = await gw.insert_row(
        user,
        "voice_sessions",
        sql=(
            "INSERT INTO public.voice_sessions (user_id, family_id, locale, provider, state) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, 'idle') "
            "RETURNING id, user_id, family_id, locale, provider, state, started_at"
        ),
        sql_params=(user.user_id, fid, locale, provider),
        rest_body={
            "user_id": user.user_id,
            **({"family_id": fid} if fid else {}),
            "locale": locale,
            "provider": provider,
            "state": "idle",
        },
    )
    return row


@router.post("/assistant/stt")
async def stt_boundary(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    if not settings.sarvam_configured:
        raise ApiAppError(
            code="PROVIDER_NOT_CONFIGURED",
            message=(
                "Saaras STT requires server-side SARVAM_API_KEY. "
                "Use browser SpeechRecognition fallback while unconfigured."
            ),
            status_code=501,
        )
    raise ApiAppError(
        code="AUDIO_UPLOAD_REQUIRED",
        message="Send multipart audio file once live Saaras smoke testing is enabled.",
        status_code=400,
    )


@router.post("/assistant/tts")
async def tts_boundary(
    text: str,
    language: SupportedLocale,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    if not settings.sarvam_configured:
        return {"configured": False, "fallback": True, "provider": "browser-speech-synthesis"}
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    return await sarvam.synthesize(text=text, language_code=language)


@router.post("/assistant/translate")
async def translate_boundary(
    text: str,
    source_language: SupportedLocale,
    target_language: SupportedLocale,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    if not settings.sarvam_configured:
        raise ApiAppError(
            code="PROVIDER_NOT_CONFIGURED",
            message="Mayura translation requires server-side SARVAM_API_KEY.",
            status_code=501,
        )
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    return await sarvam.translate(
        text=text, source_language=source_language, target_language=target_language
    )
