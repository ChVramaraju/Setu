import hashlib
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.logging import get_logger
from app.core.rate_limit import rate_limiter
from app.domain.safety import analyze_scam_with_model, redact_sensitive_payload
from app.integrations.sarvam import SarvamProvider
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    ScamAnalysisRequest,
    ScamAnalysisResponse,
    ShareSafetyAnalysisRequest,
)
from app.services.audit import record_provider_usage

router = APIRouter(prefix="/safety", tags=["safety"])
logger = get_logger("safety")

_SAFETY_HISTORY_COLS = (
    "id,risk_category,explanation,indicators,safe_next_steps,analysis_source,created_at"
)


@router.post("/analyze")
async def analyze_safety_message(
    payload: ScamAnalysisRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"safety:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    result: ScamAnalysisResponse = await analyze_scam_with_model(payload, sarvam)
    persisted_id: str | None = None

    # Persist minimized, digit-redacted metadata (SHA-256 hash — never raw OTP/PIN/card digits).
    raw_source = (payload.text or payload.url or payload.screenshot_file_name or "").strip()
    if raw_source and (settings.db_configured or settings.postgrest_configured):
        try:
            text_hash = hashlib.sha256(raw_source.encode("utf-8")).hexdigest()
            safe_excerpt = redact_sensitive_payload(raw_source)[:240]
            gw = DataGateway(settings)
            row = await gw.insert_row(
                user,
                "safety_analyses",
                sql=(
                    "INSERT INTO public.safety_analyses ("
                    "owner_user_id, submitted_text_hash, submitted_excerpt, submitted_url, "
                    "language, risk_category, indicators, explanation, safe_next_steps, "
                    "analysis_source) VALUES ($1::uuid, $2, $3, $4, $5, $6, $7::jsonb, $8, "
                    "$9::jsonb, $10) RETURNING id"
                ),
                sql_params=(
                    user.user_id,
                    text_hash,
                    safe_excerpt,
                    payload.url,
                    payload.language,
                    result.risk_category,
                    result.indicators,
                    result.explanation,
                    result.safe_next_steps,
                    result.analysis_source,
                ),
                rest_body={
                    "owner_user_id": user.user_id,
                    "submitted_text_hash": text_hash,
                    "submitted_excerpt": safe_excerpt,
                    "submitted_url": payload.url,
                    "language": payload.language,
                    "risk_category": result.risk_category,
                    "indicators": result.indicators,
                    "explanation": result.explanation,
                    "safe_next_steps": result.safe_next_steps,
                    "analysis_source": result.analysis_source,
                },
                rest_select="id",
            )
            if row.get("id"):
                persisted_id = str(row["id"])
            if result.analysis_source == "sarvam-105b":
                await record_provider_usage(
                    gw,
                    user,
                    provider="sarvam-105b",
                    model_name="sarvam-105b",
                    capability="llm",
                    status="succeeded",
                    input_units=len(safe_excerpt),
                    output_units=len(result.explanation),
                )
        except Exception as exc:
            logger.warning(
                "safety_analyses persistence skipped",
                extra={"context": {"errorType": type(exc).__name__}},
            )

    data = result.model_dump(by_alias=True)
    if persisted_id:
        data["id"] = persisted_id
    return data


@router.get("/history")
async def list_safety_history(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "safety_analyses",
        sql=(
            "SELECT id, risk_category, explanation, indicators, safe_next_steps, "
            "analysis_source, created_at FROM public.safety_analyses "
            "WHERE owner_user_id = $1::uuid ORDER BY created_at DESC LIMIT 30"
        ),
        sql_params=(user.user_id,),
        rest_params={
            "owner_user_id": f"eq.{user.user_id}",
            "order": "created_at.desc",
            "limit": "30",
        },
        rest_select=_SAFETY_HISTORY_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.delete("/analyses/{analysis_id}")
async def delete_safety_analysis(
    analysis_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    aid = str(parse_uuid(analysis_id, field_name="analysis_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "safety_analyses",
        sql="DELETE FROM public.safety_analyses WHERE id = $1::uuid AND owner_user_id = $2::uuid",
        sql_params=(aid, user.user_id),
        rest_params={"id": f"eq.{aid}", "owner_user_id": f"eq.{user.user_id}"},
    )
    if not deleted:
        raise ApiAppError(code="NOT_FOUND", message="Safety analysis not found.", status_code=404)
    return {"deleted": True, "id": aid}


@router.post("/analyses/{analysis_id}/share", status_code=201)
async def share_safety_analysis(
    analysis_id: str,
    payload: ShareSafetyAnalysisRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"safety_share:{user.user_id}", limit=30)
    aid = str(parse_uuid(analysis_id, field_name="analysis_id"))
    fid = str(parse_uuid(payload.family_id, field_name="familyId"))
    recipient_id = str(parse_uuid(payload.shared_with_user_id, field_name="sharedWithUserId"))
    gw = DataGateway(settings)

    owned = await gw.select_rows(
        user,
        "safety_analyses",
        sql=(
            "SELECT id FROM public.safety_analyses "
            "WHERE id = $1::uuid AND owner_user_id = $2::uuid"
        ),
        sql_params=(aid, user.user_id),
        rest_params={"id": f"eq.{aid}", "owner_user_id": f"eq.{user.user_id}"},
        rest_select="id",
    )
    if not owned:
        raise ApiAppError(
            code="NOT_FOUND",
            message="Safety analysis not found or not owned by caller.",
            status_code=404,
        )

    recipients = await gw.select_rows(
        user,
        "family_memberships",
        sql=(
            "SELECT id, can_receive_safety_alerts FROM public.family_memberships "
            "WHERE family_id = $1::uuid AND user_id = $2::uuid AND status = 'active'"
        ),
        sql_params=(fid, recipient_id),
        rest_params={
            "family_id": f"eq.{fid}",
            "user_id": f"eq.{recipient_id}",
            "status": "eq.active",
        },
        rest_select="id,can_receive_safety_alerts",
    )
    if not recipients or not recipients[0].get("can_receive_safety_alerts"):
        raise ApiAppError(
            code="FORBIDDEN",
            message="Recipient is not an active family member enabled for safety alerts.",
            status_code=403,
        )

    return await gw.insert_row(
        user,
        "trusted_contact_shares",
        sql=(
            "INSERT INTO public.trusted_contact_shares ("
            "safety_analysis_id, family_id, shared_by_user_id, shared_with_user_id, note) "
            "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5) "
            "RETURNING id, safety_analysis_id, family_id, shared_with_user_id, created_at"
        ),
        sql_params=(aid, fid, user.user_id, recipient_id, payload.note),
        rest_body={
            "safety_analysis_id": aid,
            "family_id": fid,
            "shared_by_user_id": user.user_id,
            "shared_with_user_id": recipient_id,
            **({"note": payload.note} if payload.note else {}),
        },
        rest_select="id,safety_analysis_id,family_id,shared_with_user_id,created_at",
    )
