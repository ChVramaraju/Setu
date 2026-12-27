from datetime import UTC, datetime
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
from app.schemas.contracts import (
    AssistantChatRequest,
    AssistantTranslateRequest,
    AssistantTtsRequest,
    VoiceSessionCreateRequest,
    VoiceSessionUpdateRequest,
)
from app.services.audit import record_provider_usage

router = APIRouter(tags=["assistant"])


async def _load_authorized_family_context(
    gw: DataGateway,
    user: AuthenticatedUser,
    family_id: str,
) -> str | None:
    """Build a concise, RLS-scoped context string ONLY from rows caller may read."""
    fid = str(parse_uuid(family_id, field_name="familyId"))
    commitments = await gw.select_rows(
        user,
        "commitments",
        sql=(
            "SELECT title, due_label, status FROM public.commitments "
            "WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT 8"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "8"},
        rest_select="title,due_label,status",
    )
    events = await gw.select_rows(
        user,
        "family_events",
        sql=(
            "SELECT title, date_label FROM public.family_events "
            "WHERE family_id = $1::uuid ORDER BY event_date ASC LIMIT 5"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "event_date.asc", "limit": "5"},
        rest_select="title,date_label",
    )
    lines: list[str] = []
    for c in commitments:
        lines.append(f"Commitment ({c.get('status')}): {c.get('title')} [{c.get('due_label')}]")
    for e in events:
        lines.append(f"Event: {e.get('title')} [{e.get('date_label')}]")
    return "\n".join(lines)[:2000] if lines else None


@router.post("/assistant/chat")
async def assistant_chat(
    payload: AssistantChatRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    authorized_context: str | None = None
    if payload.family_id and (settings.db_configured or settings.postgrest_configured):
        gw = DataGateway(settings)
        authorized_context = await _load_authorized_family_context(gw, user, payload.family_id)

    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    orchestrator = AssistantOrchestrator(sarvam)
    res = await orchestrator.respond(
        message=payload.message,
        language=payload.language,
        authorized_context=authorized_context,
    )
    if settings.db_configured or settings.postgrest_configured:
        gw = DataGateway(settings)
        await record_provider_usage(
            gw,
            user,
            provider=str(res.get("source", "local-orchestrator")),
            model_name=str(res.get("model", "local")),
            capability="llm",
            status="succeeded",
            family_id=payload.family_id,
            input_units=len(payload.message),
            output_units=len(str(res.get("reply", ""))),
            request_id=str(res["requestId"]) if res.get("requestId") else None,
        )
    return res


@router.post("/voice/sessions", status_code=201)
async def create_voice_session(
    payload: VoiceSessionCreateRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"voice_session:{user.user_id}", limit=30)
    fid = str(parse_uuid(payload.family_id, field_name="familyId")) if payload.family_id else None
    provider = "sarvam-realtime" if settings.sarvam_configured else "browser-fallback"
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "voice_sessions",
        sql=(
            "INSERT INTO public.voice_sessions (user_id, family_id, locale, provider, state) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, 'idle') "
            "RETURNING id, user_id, family_id, locale, provider, state, started_at"
        ),
        sql_params=(user.user_id, fid, payload.locale, provider),
        rest_body={
            "user_id": user.user_id,
            **({"family_id": fid} if fid else {}),
            "locale": payload.locale,
            "provider": provider,
            "state": "idle",
        },
        rest_select="id,user_id,family_id,locale,provider,state,started_at",
    )


@router.patch("/voice/sessions/{session_id}")
async def update_voice_session_state(
    session_id: str,
    payload: VoiceSessionUpdateRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    sid = str(parse_uuid(session_id, field_name="session_id"))
    ended_iso = datetime.now(UTC).isoformat() if payload.state == "disconnected" else None
    rest_body: dict[str, object] = {"state": payload.state}
    if ended_iso is not None:
        rest_body["ended_at"] = ended_iso
    gw = DataGateway(settings)
    updated = await gw.update_rows(
        user,
        "voice_sessions",
        sql=(
            "UPDATE public.voice_sessions "
            "SET state = $3, "
            "ended_at = CASE WHEN $3 = 'disconnected' "
            "THEN timezone('utc', now()) ELSE ended_at END "
            "WHERE id = $1::uuid AND user_id = $2::uuid "
            "RETURNING id, state, started_at, ended_at"
        ),
        sql_params=(sid, user.user_id, payload.state),
        rest_params={"id": f"eq.{sid}", "user_id": f"eq.{user.user_id}"},
        rest_body=rest_body,
        rest_select="id,state,started_at,ended_at",
    )
    if updated is None:
        raise ApiAppError(code="NOT_FOUND", message="Voice session not found.", status_code=404)
    return updated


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
    payload: AssistantTtsRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    if not settings.sarvam_configured:
        return {"configured": False, "fallback": True, "provider": "browser-speech-synthesis"}
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    return await sarvam.synthesize(
        text=payload.text,
        language_code=payload.language,
        pace=payload.pace,
        speaker=payload.speaker,
    )


@router.post("/assistant/translate")
async def translate_boundary(
    payload: AssistantTranslateRequest,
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
        text=payload.text,
        source_language=payload.source_language,
        target_language=payload.target_language,
        mode=payload.mode,
    )
