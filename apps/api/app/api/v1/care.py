from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.rate_limit import rate_limiter
from app.domain.briefing import build_pre_call_briefing
from app.domain.fun import FAMILY_FUN_ACTIVITIES
from app.repositories.base import clamp_limit, parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    CommitmentStatusUpdateRequest,
    CreateCommitmentRequest,
    CreateEventRequest,
    CreateReminderRequest,
    UpdateCommitmentRequest,
)

router = APIRouter(tags=["care"])

_COMMITMENT_COLS = (
    "id,family_id,owner_user_id,title,requested_by,due_at,due_label,"
    "category,visibility,status,source,source_label,completed_at,created_at"
)
_EVENT_COLS = "id,family_id,title,event_date,date_label,category,visibility,notes"
_REMINDER_COLS = "id,family_id,title,schedule_label,channel,category,enabled,next_trigger_at"

_ALLOWED_COMMITMENT_TRANSITIONS: dict[str, frozenset[str]] = {
    "pending": frozenset({"pending", "completed", "cancelled", "rescheduled"}),
    "rescheduled": frozenset({"rescheduled", "pending", "completed", "cancelled"}),
    "completed": frozenset({"completed", "pending"}),
    "cancelled": frozenset({"cancelled", "pending"}),
}


@router.get("/families/{family_id}/commitments")
async def list_commitments(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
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
        rest_select=_COMMITMENT_COLS,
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
            "ON CONFLICT (idempotency_key) DO UPDATE SET updated_at = commitments.updated_at "
            "RETURNING id, family_id, owner_user_id, title, requested_by, due_at, due_label, "
            "category, visibility, status, source, source_label, completed_at, created_at"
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
        rest_select=_COMMITMENT_COLS,
        on_conflict="idempotency_key" if payload.idempotency_key else None,
    )
    if row.get("id"):
        try:
            await gw.insert_row(
                user,
                "commitment_events",
                sql=(
                    "INSERT INTO public.commitment_events "
                    "(commitment_id, actor_user_id, event_type, note) "
                    "VALUES ($1::uuid, $2::uuid, 'created', $3)"
                ),
                sql_params=(str(row["id"]), user.user_id, payload.title[:200]),
                rest_body={
                    "commitment_id": str(row["id"]),
                    "actor_user_id": user.user_id,
                    "event_type": "created",
                    "note": payload.title[:200],
                },
                rest_select="id",
            )
        except Exception:
            pass
    return row


@router.patch("/families/{family_id}/commitments/{commitment_id}")
async def update_commitment(
    family_id: str,
    commitment_id: str,
    payload: UpdateCommitmentRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    cid = str(parse_uuid(commitment_id, field_name="commitment_id"))
    rest_body: dict[str, object] = {}
    for field_name in ("title", "requested_by", "due_label", "category", "visibility"):
        val = getattr(payload, field_name)
        if val is not None:
            rest_body[field_name] = val
    if payload.due_at is not None:
        rest_body["due_at"] = payload.due_at.isoformat()
    gw = DataGateway(settings)
    if not rest_body:
        rows = await gw.select_rows(
            user,
            "commitments",
            sql=(
                "SELECT id, family_id, owner_user_id, title, requested_by, due_at, due_label, "
                "category, visibility, status, source, source_label, completed_at, created_at "
                "FROM public.commitments WHERE family_id = $1::uuid AND id = $2::uuid"
            ),
            sql_params=(fid, cid),
            rest_params={"family_id": f"eq.{fid}", "id": f"eq.{cid}"},
            rest_select=_COMMITMENT_COLS,
        )
        if not rows:
            raise ApiAppError(code="NOT_FOUND", message="Commitment not found.", status_code=404)
        return rows[0]

    updated = await gw.update_rows(
        user,
        "commitments",
        sql=(
            "UPDATE public.commitments SET title = COALESCE($3, title), "
            "requested_by = COALESCE($4, requested_by), due_at = COALESCE($5, due_at), "
            "due_label = COALESCE($6, due_label), category = COALESCE($7, category), "
            "visibility = COALESCE($8, visibility) "
            "WHERE family_id = $1::uuid AND id = $2::uuid "
            "RETURNING id, family_id, owner_user_id, title, requested_by, due_at, due_label, "
            "category, visibility, status, source, source_label, completed_at, created_at"
        ),
        sql_params=(
            fid,
            cid,
            payload.title,
            payload.requested_by,
            payload.due_at,
            payload.due_label,
            payload.category,
            payload.visibility,
        ),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{cid}"},
        rest_body=rest_body,
        rest_select=_COMMITMENT_COLS,
    )
    if updated is None:
        raise ApiAppError(
            code="NOT_FOUND", message="Commitment not found or unauthorized.", status_code=404
        )
    return updated


@router.patch("/families/{family_id}/commitments/{commitment_id}/status")
async def update_commitment_status(
    family_id: str,
    commitment_id: str,
    payload: CommitmentStatusUpdateRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    cid = str(parse_uuid(commitment_id, field_name="commitment_id"))
    gw = DataGateway(settings)

    existing = await gw.select_rows(
        user,
        "commitments",
        sql=(
            "SELECT id, status FROM public.commitments "
            "WHERE family_id = $1::uuid AND id = $2::uuid"
        ),
        sql_params=(fid, cid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{cid}"},
        rest_select="id,status",
    )
    if not existing:
        raise ApiAppError(code="NOT_FOUND", message="Commitment not found.", status_code=404)
    current_status = str(existing[0].get("status", "pending"))
    if payload.status not in _ALLOWED_COMMITMENT_TRANSITIONS.get(current_status, frozenset()):
        raise ApiAppError(
            code="INVALID_STATE_TRANSITION",
            message=f"Cannot move commitment from '{current_status}' to '{payload.status}'.",
            status_code=409,
        )

    completed_at_iso = datetime.now(UTC).isoformat() if payload.status == "completed" else None
    updated = await gw.update_rows(
        user,
        "commitments",
        sql=(
            "UPDATE public.commitments SET status = $3, "
            "completed_at = CASE WHEN $3 = 'completed' THEN timezone('utc', now()) ELSE NULL END "
            "WHERE family_id = $1::uuid AND id = $2::uuid "
            "RETURNING id, family_id, title, status, completed_at, updated_at"
        ),
        sql_params=(fid, cid, payload.status),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{cid}"},
        rest_body={"status": payload.status, "completed_at": completed_at_iso},
        rest_select="id,family_id,title,status,completed_at,updated_at",
    )
    if updated is None:
        raise ApiAppError(
            code="NOT_FOUND",
            message="Commitment not found or unauthorized.",
            status_code=404,
        )
    ev_type = (
        "reopened"
        if (current_status in ("completed", "cancelled") and payload.status == "pending")
        else payload.status
    )
    if ev_type in ("created", "updated", "rescheduled", "completed", "cancelled", "reopened"):
        try:
            await gw.insert_row(
                user,
                "commitment_events",
                sql=(
                    "INSERT INTO public.commitment_events "
                    "(commitment_id, actor_user_id, event_type, note) "
                    "VALUES ($1::uuid, $2::uuid, $3, $4)"
                ),
                sql_params=(cid, user.user_id, ev_type, f"{current_status} -> {payload.status}"),
                rest_body={
                    "commitment_id": cid,
                    "actor_user_id": user.user_id,
                    "event_type": ev_type,
                    "note": f"{current_status} -> {payload.status}",
                },
                rest_select="id",
            )
        except Exception:
            pass
    return updated


@router.delete("/families/{family_id}/commitments/{commitment_id}")
async def delete_commitment(
    family_id: str,
    commitment_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    cid = str(parse_uuid(commitment_id, field_name="commitment_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "commitments",
        sql="DELETE FROM public.commitments WHERE family_id = $1::uuid AND id = $2::uuid",
        sql_params=(fid, cid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{cid}"},
    )
    if not deleted:
        raise ApiAppError(
            code="NOT_FOUND", message="Commitment not found or unauthorized.", status_code=404
        )
    return {"deleted": True, "id": cid}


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
            "next_trigger_at FROM public.reminders "
            "WHERE family_id = $1::uuid AND owner_user_id = $2::uuid "
            "ORDER BY next_trigger_at ASC NULLS LAST LIMIT 50"
        ),
        sql_params=(fid, user.user_id),
        rest_params={
            "family_id": f"eq.{fid}",
            "owner_user_id": f"eq.{user.user_id}",
            "order": "next_trigger_at.asc.nullslast",
            "limit": "50",
        },
        rest_select=_REMINDER_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/reminders", status_code=201)
async def create_reminder(
    family_id: str,
    payload: CreateReminderRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "reminders",
        sql=(
            "INSERT INTO public.reminders ("
            "family_id, owner_user_id, title, schedule_label, channel, category, enabled, "
            "next_trigger_at) VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8) "
            "RETURNING id, family_id, title, schedule_label, channel, category, enabled, "
            "next_trigger_at"
        ),
        sql_params=(
            fid,
            user.user_id,
            payload.title,
            payload.schedule_label,
            payload.channel,
            payload.category,
            payload.enabled,
            payload.next_trigger_at,
        ),
        rest_body={
            "family_id": fid,
            "owner_user_id": user.user_id,
            "title": payload.title,
            "schedule_label": payload.schedule_label,
            "channel": payload.channel,
            "category": payload.category,
            "enabled": payload.enabled,
            **(
                {"next_trigger_at": payload.next_trigger_at.isoformat()}
                if payload.next_trigger_at
                else {}
            ),
        },
        rest_select=_REMINDER_COLS,
    )


@router.delete("/families/{family_id}/reminders/{reminder_id}")
async def delete_reminder(
    family_id: str,
    reminder_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    rid = str(parse_uuid(reminder_id, field_name="reminder_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "reminders",
        sql=(
            "DELETE FROM public.reminders "
            "WHERE family_id = $1::uuid AND id = $2::uuid AND owner_user_id = $3::uuid"
        ),
        sql_params=(fid, rid, user.user_id),
        rest_params={
            "family_id": f"eq.{fid}",
            "id": f"eq.{rid}",
            "owner_user_id": f"eq.{user.user_id}",
        },
    )
    if not deleted:
        raise ApiAppError(code="NOT_FOUND", message="Reminder not found.", status_code=404)
    return {"deleted": True, "id": rid}


@router.post("/families/{family_id}/reminders/{reminder_id}/deliver", status_code=201)
async def deliver_reminder_in_app(
    family_id: str,
    reminder_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Deliver a reminder strictly as an in-app notification (no external SMS/WhatsApp)."""
    fid = str(parse_uuid(family_id, field_name="family_id"))
    rid = str(parse_uuid(reminder_id, field_name="reminder_id"))
    gw = DataGateway(settings)
    rows = await gw.select_rows(
        user,
        "reminders",
        sql=(
            "SELECT id, title, schedule_label, category FROM public.reminders "
            "WHERE family_id = $1::uuid AND id = $2::uuid AND owner_user_id = $3::uuid"
        ),
        sql_params=(fid, rid, user.user_id),
        rest_params={
            "family_id": f"eq.{fid}",
            "id": f"eq.{rid}",
            "owner_user_id": f"eq.{user.user_id}",
        },
        rest_select="id,title,schedule_label,category",
    )
    if not rows:
        raise ApiAppError(code="NOT_FOUND", message="Reminder not found.", status_code=404)
    rem = rows[0]
    notif = await gw.insert_row(
        user,
        "notifications",
        sql=(
            "INSERT INTO public.notifications (user_id, family_id, category, title, detail, href) "
            "VALUES ($1::uuid, $2::uuid, 'reminders', $3, $4, '/app/care') "
            "RETURNING id, category, title, detail, href, created_at"
        ),
        sql_params=(
            user.user_id,
            fid,
            f"Reminder: {rem.get('title', 'Family reminder')}",
            (
                f"Schedule: {rem.get('schedule_label', 'Once')} · "
                f"Category: {rem.get('category', 'general')}"
            ),
        ),
        rest_body={
            "user_id": user.user_id,
            "family_id": fid,
            "category": "reminders",
            "title": f"Reminder: {rem.get('title', 'Family reminder')}",
            "detail": (
                f"Schedule: {rem.get('schedule_label', 'Once')} · "
                f"Category: {rem.get('category', 'general')}"
            ),
            "href": "/app/care",
        },
        rest_select="id,category,title,detail,href,created_at",
    )
    return {"delivered": True, "channel": "in-app", "notification": notif}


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
            "FROM public.family_events WHERE family_id = $1::uuid "
            "ORDER BY event_date ASC LIMIT 50"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "event_date.asc", "limit": "50"},
        rest_select=_EVENT_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/events", status_code=201)
async def create_event(
    family_id: str,
    payload: CreateEventRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "family_events",
        sql=(
            "INSERT INTO public.family_events ("
            "family_id, owner_user_id, title, event_date, date_label, category, visibility, notes) "
            "VALUES ($1::uuid, $2::uuid, $3, $4::date, $5, $6, $7, $8) "
            "RETURNING id, family_id, title, event_date, date_label, category, visibility, notes"
        ),
        sql_params=(
            fid,
            user.user_id,
            payload.title,
            payload.event_date,
            payload.date_label,
            payload.category,
            payload.visibility,
            payload.notes,
        ),
        rest_body={
            "family_id": fid,
            "owner_user_id": user.user_id,
            "title": payload.title,
            "event_date": payload.event_date,
            "date_label": payload.date_label,
            "category": payload.category,
            "visibility": payload.visibility,
            **({"notes": payload.notes} if payload.notes else {}),
        },
        rest_select=_EVENT_COLS,
    )


@router.delete("/families/{family_id}/events/{event_id}")
async def delete_event(
    family_id: str,
    event_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    eid = str(parse_uuid(event_id, field_name="event_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "family_events",
        sql="DELETE FROM public.family_events WHERE family_id = $1::uuid AND id = $2::uuid",
        sql_params=(fid, eid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{eid}"},
    )
    if not deleted:
        raise ApiAppError(
            code="NOT_FOUND", message="Event not found or unauthorized.", status_code=404
        )
    return {"deleted": True, "id": eid}


@router.get("/families/{family_id}/briefing")
async def get_pre_call_briefing(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"briefing:{user.user_id}", limit=settings.rate_limit_default_per_min)
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)

    prefs = await gw.select_rows(
        user,
        "user_preferences",
        sql="SELECT allow_pre_call_context FROM public.user_preferences WHERE user_id = $1::uuid",
        sql_params=(user.user_id,),
        rest_params={"user_id": f"eq.{user.user_id}"},
        rest_select="allow_pre_call_context",
    )
    if prefs and prefs[0].get("allow_pre_call_context") is False:
        return {
            "familyId": fid,
            "items": [],
            "grounded": True,
            "disabledByPreference": True,
            "adapter": gw.active_mode,
        }

    commitments = await gw.select_rows(
        user,
        "commitments",
        sql=(
            "SELECT id, title, due_label, requested_by, status, source_label "
            "FROM public.commitments WHERE family_id = $1::uuid LIMIT 25"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "limit": "25"},
        rest_select="id,title,due_label,requested_by,status,source_label",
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
        rest_select="id,title,event_date,date_label,category",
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
        rest_select="id,kind,original_content,translated_content",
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
        rest_select="id,title,narrator_name",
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
