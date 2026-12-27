from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.rate_limit import rate_limiter
from app.domain.briefing import build_pre_call_briefing
from app.domain.fun import FAMILY_FUN_ACTIVITIES
from app.repositories.base import clamp_limit, parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import CreateCommitmentRequest

router = APIRouter(tags=["care"])


@router.get("/families/{family_id}/commitments")
async def list_commitments(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    limit: int = 50,
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    cap = clamp_limit(limit)
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "commitments",
        sql=(
            "SELECT id, family_id, owner_user_id, title, requested_by, due_at, due_label, "
            "category, visibility, status, source, source_label, completed_at, created_at "
            "FROM public.commitments WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT $2"
        ),
        sql_params=(fid, cap),
        rest_params={
            "family_id": f"eq.{fid}",
            "order": "created_at.desc",
            "limit": str(cap),
        },
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/commitments", status_code=201)
async def create_commitment(
    family_id: str,
    payload: CreateCommitmentRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    row = await gw.insert_row(
        user,
        "commitments",
        sql=(
            "INSERT INTO public.commitments ("
            "family_id, owner_user_id, title, requested_by, due_at, due_label, "
            "category, visibility, idempotency_key) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9) "
            "ON CONFLICT (idempotency_key) DO UPDATE SET title = EXCLUDED.title "
            "RETURNING id, family_id, title, due_label, category, visibility, status, created_at"
        ),
        sql_params=(
            fid,
            user.user_id,
            payload.title,
            payload.requested_by,
            payload.due_at,
            payload.due_label,
            payload.category,
            payload.visibility,
            payload.idempotency_key,
        ),
        rest_body={
            "family_id": fid,
            "owner_user_id": user.user_id,
            "title": payload.title,
            "requested_by": payload.requested_by,
            "due_at": payload.due_at.isoformat() if payload.due_at else None,
            "due_label": payload.due_label,
            "category": payload.category,
            "visibility": payload.visibility,
            **({"idempotency_key": payload.idempotency_key} if payload.idempotency_key else {}),
        },
    )
    return row


@router.patch("/families/{family_id}/commitments/{commitment_id}/status")
async def update_commitment_status(
    family_id: str,
    commitment_id: str,
    status: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    if status not in ("pending", "completed", "cancelled", "rescheduled"):
        raise ApiAppError(
            code="INVALID_STATUS",
            message="Unsupported commitment status.",
            status_code=400,
        )
    fid = str(parse_uuid(family_id, field_name="family_id"))
    cid = str(parse_uuid(commitment_id, field_name="commitment_id"))
    gw = DataGateway(settings)
    updated = await gw.update_rows(
        user,
        "commitments",
        sql=(
            "UPDATE public.commitments SET status = $3, "
            "completed_at = CASE WHEN $3 = 'completed' THEN timezone('utc', now()) ELSE NULL END "
            "WHERE family_id = $1::uuid AND id = $2::uuid "
            "RETURNING id, family_id, title, status, completed_at, updated_at"
        ),
        sql_params=(fid, cid, status),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{cid}"},
        rest_body={"status": status},
    )
    if updated is None:
        raise ApiAppError(
            code="NOT_FOUND",
            message="Commitment not found or unauthorized.",
            status_code=404,
        )
    return updated


@router.get("/families/{family_id}/reminders")
async def list_reminders(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "reminders",
        sql=(
            "SELECT id, family_id, title, schedule_label, channel, category, enabled, "
            "next_trigger_at FROM public.reminders WHERE family_id = $1::uuid "
            "ORDER BY next_trigger_at ASC NULLS LAST"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "next_trigger_at.asc.nullslast"},
    )
    return {"items": items, "adapter": gw.active_mode}


@router.get("/families/{family_id}/events")
async def list_events(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "family_events",
        sql=(
            "SELECT id, family_id, title, event_date, date_label, category, visibility, notes "
            "FROM public.family_events WHERE family_id = $1::uuid ORDER BY event_date ASC"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "event_date.asc"},
    )
    return {"items": items, "adapter": gw.active_mode}


@router.get("/families/{family_id}/briefing")
async def get_pre_call_briefing(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"briefing:{user.user_id}", limit=settings.rate_limit_default_per_min)
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    commitments = await gw.select_rows(
        user,
        "commitments",
        sql=(
            "SELECT id, title, due_label, requested_by, status, source_label "
            "FROM public.commitments WHERE family_id = $1::uuid LIMIT 25"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "limit": "25"},
    )
    events = await gw.select_rows(
        user,
        "family_events",
        sql=(
            "SELECT id, title, event_date, date_label, category "
            "FROM public.family_events WHERE family_id = $1::uuid "
            "ORDER BY event_date ASC LIMIT 10"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "event_date.asc", "limit": "10"},
    )
    messages = await gw.select_rows(
        user,
        "messages",
        sql=(
            "SELECT id, kind, original_content, translated_content "
            "FROM public.messages WHERE family_id = $1::uuid "
            "ORDER BY created_at DESC LIMIT 10"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "10"},
    )
    stories = await gw.select_rows(
        user,
        "stories",
        sql=(
            "SELECT id, title, narrator_name FROM public.stories "
            "WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT 5"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "5"},
    )
    briefing_items = build_pre_call_briefing(
        commitments=commitments, events=events, messages=messages, stories=stories
    )
    return {
        "familyId": fid,
        "items": briefing_items,
        "grounded": True,
        "adapter": gw.active_mode,
    }


@router.get("/fun/activities")
async def list_fun_activities(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
) -> dict[str, object]:
    _ = user
    return FAMILY_FUN_ACTIVITIES
