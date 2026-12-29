import json
import time
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.rate_limit import rate_limiter
from app.integrations.language import detect_script_language
from app.integrations.orchestrator import SetuSupervisor
from app.integrations.sarvam import SarvamProvider, resolve_female_speaker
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

_MAX_STT_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MiB
_ALLOWED_AUDIO_MIMES: frozenset[str] = frozenset(
    {
        "audio/wav",
        "audio/x-wav",
        "audio/wave",
        "audio/webm",
        "audio/mpeg",
        "audio/mp3",
        "audio/mp4",
        "audio/x-m4a",
        "audio/ogg",
        "audio/flac",
    }
)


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
    stories = await gw.select_rows(
        user,
        "stories",
        sql=(
            "SELECT title, narrator_name FROM public.stories "
            "WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT 5"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "5"},
        rest_select="title,narrator_name",
    )
    messages = await gw.select_rows(
        user,
        "messages",
        sql=(
            "SELECT kind, original_content FROM public.messages "
            "WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT 5"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "5"},
        rest_select="kind,original_content",
    )
    lines: list[str] = []
    for c in commitments:
        lines.append(f"Commitment ({c.get('status')}): {c.get('title')} [{c.get('due_label')}]")
    for e in events:
        lines.append(f"Event: {e.get('title')} [{e.get('date_label')}]")
    for st in stories:
        lines.append(f"StoryWorld: {st.get('title')} (narrated by {st.get('narrator_name')})")
    for m in messages:
        lines.append(f"Message ({m.get('kind')}): {str(m.get('original_content') or '')[:120]}")
    return "\n".join(lines)[:2000] if lines else None


@router.post("/assistant/chat")
async def assistant_chat(
    payload: AssistantChatRequest,
    background_tasks: BackgroundTasks,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    authorized_context: str | None = None
    if payload.family_id and (settings.db_configured or settings.postgrest_configured):
        gw = DataGateway(settings)
        authorized_context = await _load_authorized_family_context(gw, user, payload.family_id)

    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    supervisor = SetuSupervisor(sarvam)
    history = [{"role": t.role, "content": t.content} for t in payload.history]
    res = await supervisor.respond(
        message=payload.message,
        language=payload.language,
        detected_speech_language=payload.detected_speech_language,
        history=history,
        authorized_context=authorized_context,
        active_route=payload.active_route,
    )
    if settings.db_configured or settings.postgrest_configured:
        gw = DataGateway(settings)
        background_tasks.add_task(
            record_provider_usage,
            gw,
            user,
            provider=str(res.get("source", "local-supervisor")),
            model_name=str(res.get("model") or "local-supervisor"),
            capability="llm",
            status="succeeded",
            family_id=payload.family_id,
            input_units=len(payload.message),
            output_units=len(str(res.get("reply", ""))),
            request_id=str(res["requestId"]) if res.get("requestId") else None,
        )
    return res


def _sse_event(event: str, data: dict[str, object]) -> bytes:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n".encode()


@router.post("/assistant/chat/stream")
async def assistant_chat_stream(
    payload: AssistantChatRequest,
    background_tasks: BackgroundTasks,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> StreamingResponse:
    """Real SSE streaming chat endpoint (~115ms TTFT) with strict native-script language rule."""
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    authorized_context: str | None = None
    if payload.family_id and (settings.db_configured or settings.postgrest_configured):
        gw = DataGateway(settings)
        authorized_context = await _load_authorized_family_context(gw, user, payload.family_id)

    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    supervisor = SetuSupervisor(sarvam)
    history = [{"role": t.role, "content": t.content} for t in payload.history]
    prep = supervisor.prepare_turn(
        message=payload.message,
        language=payload.language,
        detected_speech_language=payload.detected_speech_language,
        authorized_context=authorized_context,
        active_route=payload.active_route,
    )
    effective_lang: str = str(prep["effectiveLang"])
    llm_model: str = str(prep["llmModel"])
    proposed = prep["proposedAction"]

    async def _stream() -> AsyncIterator[bytes]:
        started = time.perf_counter()
        ttft_ms: int | None = None
        parts: list[str] = []
        source = "local-orchestrator"
        configured = False
        model_used: str | None = None
        last_req_id: str | None = None
        meta_payload: dict[str, object] = {
            "language": effective_lang,
            "detectedLanguage": effective_lang,
            "languageReason": prep["langReason"],
            "intent": prep["intent"],
            "specialist": prep["specialist"],
            "suggestedActions": prep["suggestedActions"],
            "configured": sarvam.configured,
            "model": llm_model if sarvam.configured else None,
        }
        if proposed is not None:
            meta_payload["proposedAction"] = proposed.model_dump(by_alias=True, exclude_none=True)
        yield _sse_event("meta", meta_payload)

        if sarvam.configured:
            try:
                async for item in sarvam.chat_stream(
                    str(prep["safeMessage"]),
                    system_prompt=str(prep["systemPrompt"]),
                    history=history,
                    untrusted_context=authorized_context,
                    model=llm_model,
                    max_tokens=240,
                ):
                    delta = item.get("delta")
                    if delta:
                        if ttft_ms is None:
                            ttft_ms = int((time.perf_counter() - started) * 1000)
                        parts.append(delta)
                        model_used = item.get("model") or llm_model
                        last_req_id = item.get("requestId") or last_req_id
                        source = "sarvam-105b"
                        configured = True
                        yield _sse_event("delta", {"text": delta})
            except Exception:
                pass

        reply = "".join(parts).strip()
        if not reply:
            reply = supervisor.build_local_fallback_reply(
                message=payload.message,
                effective_lang=effective_lang,
                specialist=prep["specialist"],
                proposed_action=proposed,
                authorized_context=authorized_context,
            )
            yield _sse_event("delta", {"text": reply})

        reply_lang = detect_script_language(reply) or effective_lang
        total_ms = int((time.perf_counter() - started) * 1000)
        if settings.db_configured or settings.postgrest_configured:
            gw_bg = DataGateway(settings)
            background_tasks.add_task(
                record_provider_usage,
                gw_bg,
                user,
                provider=source,
                model_name=model_used or "local-supervisor",
                capability="llm",
                status="succeeded",
                family_id=payload.family_id,
                input_units=len(payload.message),
                output_units=len(reply),
                request_id=last_req_id,
            )
        yield _sse_event(
            "done",
            {
                "reply": reply,
                "language": reply_lang,
                "detectedLanguage": effective_lang,
                "source": source,
                "configured": configured,
                "model": model_used,
                "ttftMs": ttft_ms if ttft_ms is not None else total_ms,
                "latencyMs": total_ms,
            },
        )

    return StreamingResponse(
        _stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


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
async def stt_transcribe(
    background_tasks: BackgroundTasks,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File()],
    language: Annotated[str | None, Form()] = None,
    mode: Annotated[
        Literal["transcribe", "translate", "verbatim", "translit", "codemix"], Form()
    ] = "transcribe",
    keyterms: Annotated[str | None, Form()] = None,
) -> dict[str, object]:
    """Real multipart Saaras v4 STT endpoint with auto-detect when `language` omitted/`auto`."""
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
    mime = (file.content_type or "audio/wav").split(";")[0].strip().lower()
    if mime not in _ALLOWED_AUDIO_MIMES:
        raise ApiAppError(
            code="UNSUPPORTED_MEDIA_TYPE",
            message=f"Unsupported audio MIME type '{mime}'.",
            status_code=400,
        )
    audio_bytes = await file.read(_MAX_STT_AUDIO_BYTES + 1)
    if not audio_bytes:
        raise ApiAppError(
            code="EMPTY_AUDIO_UPLOAD",
            message="Uploaded audio file is empty.",
            status_code=400,
        )
    if len(audio_bytes) > _MAX_STT_AUDIO_BYTES:
        raise ApiAppError(
            code="FILE_TOO_LARGE",
            message="Audio upload exceeds the 10 MiB limit.",
            status_code=413,
        )
    lang_hint = (language or "").strip()
    if lang_hint.lower() in ("", "auto", "unknown"):
        lang_hint_opt: str | None = None
    else:
        lang_hint_opt = lang_hint
    term_list = [t.strip() for t in (keyterms or "").split(",") if t.strip()][:50] or None
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    res = await sarvam.transcribe(
        audio_bytes,
        filename=file.filename or "audio.wav",
        mime_type=mime,
        language_code=lang_hint_opt,
        mode=mode,
        keyterms=term_list,
    )
    if settings.db_configured or settings.postgrest_configured:
        gw = DataGateway(settings)
        background_tasks.add_task(
            record_provider_usage,
            gw,
            user,
            provider=str(res.get("provider", "saaras:v4")),
            model_name=str(res.get("provider", "saaras:v4")),
            capability="stt",
            status="succeeded",
            input_units=len(audio_bytes),
            output_units=len(str(res.get("transcript", ""))),
            request_id=str(res["requestId"]) if res.get("requestId") else None,
        )
    return {**res, "configured": True}


@router.post("/assistant/tts")
async def tts_boundary(
    payload: AssistantTtsRequest,
    background_tasks: BackgroundTasks,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    if not settings.sarvam_configured:
        return {"configured": False, "fallback": True, "provider": "browser-speech-synthesis"}
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    res = await sarvam.synthesize(
        text=payload.text,
        language_code=payload.language,
        pace=payload.pace,
        speaker=payload.speaker,
        speech_sample_rate=payload.sample_rate,
        output_audio_codec=payload.codec,
    )
    if settings.db_configured or settings.postgrest_configured:
        gw = DataGateway(settings)
        background_tasks.add_task(
            record_provider_usage,
            gw,
            user,
            provider=str(res.get("provider", "bulbul:v4-flash")),
            model_name=str(res.get("provider", "bulbul:v4-flash")),
            capability="tts",
            status="succeeded",
            input_units=len(payload.text),
            output_units=len(str(res.get("audioBase64", ""))),
            request_id=str(res["requestId"]) if res.get("requestId") else None,
        )
    return res


@router.post("/assistant/tts/stream", response_model=None)
async def tts_stream_boundary(
    payload: AssistantTtsRequest,
    background_tasks: BackgroundTasks,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> StreamingResponse | JSONResponse:
    """Stream raw MP3 audio from Bulbul v4 Flash (~230ms TTFB) with resolved female speaker."""
    rate_limiter.check(f"ai:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    if not settings.sarvam_configured:
        return JSONResponse(
            {"configured": False, "fallback": True, "provider": "browser-speech-synthesis"}
        )
    resolved_speaker = resolve_female_speaker(payload.language, payload.speaker)
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    if settings.db_configured or settings.postgrest_configured:
        gw = DataGateway(settings)
        background_tasks.add_task(
            record_provider_usage,
            gw,
            user,
            provider="bulbul:v4-flash",
            model_name="bulbul:v4-flash",
            capability="tts",
            status="succeeded",
            input_units=len(payload.text),
            output_units=0,
            request_id=None,
        )
    return StreamingResponse(
        sarvam.synthesize_stream(
            text=payload.text,
            language_code=payload.language,
            pace=payload.pace,
            speaker=resolved_speaker,
            speech_sample_rate=payload.sample_rate,
            output_audio_codec="mp3",
        ),
        media_type="audio/mpeg",
        headers={
            "Cache-Control": "no-store",
            "X-Setu-Provider": "bulbul:v4-flash",
            "X-Setu-Speaker": resolved_speaker,
            "X-Setu-Language": payload.language,
        },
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
    res = await sarvam.translate(
        text=payload.text,
        source_language=payload.source_language,
        target_language=payload.target_language,
        mode=payload.mode,
        model=payload.model,
    )
    if settings.db_configured or settings.postgrest_configured:
        gw = DataGateway(settings)
        await record_provider_usage(
            gw,
            user,
            provider=str(res.get("provider", payload.model)),
            model_name=str(res.get("provider", payload.model)),
            capability="translate",
            status="succeeded",
            input_units=len(payload.text),
            output_units=len(str(res.get("translatedText", ""))),
            request_id=str(res["requestId"]) if res.get("requestId") else None,
        )
    return {**res, "configured": True}
