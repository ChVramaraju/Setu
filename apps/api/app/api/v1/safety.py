import hashlib
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.rate_limit import rate_limiter
from app.domain.safety import analyze_scam_heuristically
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import ScamAnalysisRequest, ScamAnalysisResponse

router = APIRouter(prefix="/safety", tags=["safety"])


@router.post("/analyze", response_model=ScamAnalysisResponse)
async def analyze_safety_message(
    payload: ScamAnalysisRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> ScamAnalysisResponse:
    rate_limiter.check(f"safety:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    result = analyze_scam_heuristically(payload)

    # Persist minimized analysis metadata (SHA-256 hash + short excerpt only — never raw secrets).
    raw_source = (payload.text or payload.url or payload.screenshot_file_name or "").strip()
    if raw_source and (settings.db_configured or settings.postgrest_configured):
        try:
            text_hash = hashlib.sha256(raw_source.encode("utf-8")).hexdigest()
            gw = DataGateway(settings)
            await gw.insert_row(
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
                    raw_source[:300],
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
                    "submitted_excerpt": raw_source[:300],
                    "submitted_url": payload.url,
                    "language": payload.language,
                    "risk_category": result.risk_category,
                    "indicators": result.indicators,
                    "explanation": result.explanation,
                    "safe_next_steps": result.safe_next_steps,
                    "analysis_source": result.analysis_source,
                },
            )
        except Exception:
            # Never block a user's safety check if persistence is transiently unavailable.
            pass

    return result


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
        rest_params={"order": "created_at.desc", "limit": "30"},
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/analyses/{analysis_id}/share", status_code=201)
async def share_safety_analysis(
    analysis_id: str,
    family_id: str,
    shared_with_user_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    note: str | None = None,
) -> dict[str, object]:
    aid = str(parse_uuid(analysis_id, field_name="analysis_id"))
    fid = str(parse_uuid(family_id, field_name="family_id"))
    recipient_id = str(parse_uuid(shared_with_user_id, field_name="shared_with_user_id"))
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "trusted_contact_shares",
        sql=(
            "INSERT INTO public.trusted_contact_shares ("
            "safety_analysis_id, family_id, shared_by_user_id, shared_with_user_id, note) "
            "VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5) "
            "RETURNING id, safety_analysis_id, shared_with_user_id, created_at"
        ),
        sql_params=(aid, fid, user.user_id, recipient_id, note),
        rest_body={
            "safety_analysis_id": aid,
            "family_id": fid,
            "shared_by_user_id": user.user_id,
            "shared_with_user_id": recipient_id,
            **({"note": note} if note else {}),
        },
    )
