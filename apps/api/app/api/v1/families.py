import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    CreateFamilyRequest,
    CreateInvitationRequest,
    UpdateMemberPermissionsRequest,
)

router = APIRouter(prefix="/families", tags=["families"])


@router.get("")
async def list_families(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "families",
        sql=(
            "SELECT f.id, f.name, f.description, f.symbol, f.default_language, "
            "f.admin_user_id, f.created_at FROM public.families f ORDER BY f.created_at DESC"
        ),
        rest_params={"order": "created_at.desc"},
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("", status_code=201)
async def create_family(
    payload: CreateFamilyRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    family_id = await gw.call_rpc(
        user,
        "create_family_with_admin",
        sql="SELECT public.create_family_with_admin($1, $2, $3, $4)",
        sql_params=(payload.name, payload.symbol, payload.default_language, payload.description),
        rest_body={
            "p_name": payload.name,
            "p_symbol": payload.symbol,
            "p_default_language": payload.default_language,
            "p_description": payload.description,
        },
    )
    return {"id": str(family_id), "name": payload.name, "symbol": payload.symbol}


@router.get("/{family_id}/members")
async def list_members(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "family_memberships",
        sql=(
            "SELECT id, family_id, user_id, display_name, relationship_label, role, "
            "preferred_language, contact_preference, status, "
            "can_view_shared_memories, can_include_in_briefings, "
            "can_receive_safety_alerts, can_manage_care_events, "
            "can_view_shared_documents, joined_at "
            "FROM public.family_memberships WHERE family_id = $1::uuid ORDER BY joined_at ASC"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "joined_at.asc"},
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/{family_id}/invitations", status_code=201)
async def create_invitation(
    family_id: str,
    payload: CreateInvitationRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    raw_token = secrets.token_urlsafe(24)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    expires_at = datetime.now(UTC) + timedelta(days=payload.expires_in_days)

    gw = DataGateway(settings)
    row = await gw.insert_row(
        user,
        "family_invitations",
        sql=(
            "INSERT INTO public.family_invitations ("
            "family_id, invited_by_user_id, recipient_name, recipient_email, "
            "relationship_label, role, token_hash, expires_at) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8) "
            "RETURNING id, family_id, recipient_name, recipient_email, relationship_label, "
            "role, status, expires_at, created_at"
        ),
        sql_params=(
            fid,
            user.user_id,
            payload.recipient_name,
            payload.recipient_email,
            payload.relationship,
            payload.role,
            token_hash,
            expires_at,
        ),
        rest_body={
            "family_id": fid,
            "invited_by_user_id": user.user_id,
            "recipient_name": payload.recipient_name,
            "recipient_email": payload.recipient_email,
            "relationship_label": payload.relationship,
            "role": payload.role,
            "token_hash": token_hash,
            "expires_at": expires_at.isoformat(),
        },
    )
    # Token is returned ONLY once at creation; only SHA-256 digest is stored in DB.
    row["inviteToken"] = raw_token
    row["deliveryConfirmedByBackend"] = False
    return row


@router.patch("/{family_id}/members/{member_id}/permissions")
async def update_member_permissions(
    family_id: str,
    member_id: str,
    payload: UpdateMemberPermissionsRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    mid = str(parse_uuid(member_id, field_name="member_id"))
    rest_body: dict[str, object] = {}
    for field_name in (
        "can_view_shared_memories",
        "can_include_in_briefings",
        "can_receive_safety_alerts",
        "can_manage_care_events",
        "can_view_shared_documents",
    ):
        val = getattr(payload, field_name)
        if val is not None:
            rest_body[field_name] = val

    gw = DataGateway(settings)
    updated = await gw.update_rows(
        user,
        "family_memberships",
        sql=(
            "UPDATE public.family_memberships "
            "SET can_view_shared_memories = COALESCE($3, can_view_shared_memories), "
            "can_include_in_briefings = COALESCE($4, can_include_in_briefings), "
            "can_receive_safety_alerts = COALESCE($5, can_receive_safety_alerts), "
            "can_manage_care_events = COALESCE($6, can_manage_care_events), "
            "can_view_shared_documents = COALESCE($7, can_view_shared_documents) "
            "WHERE family_id = $1::uuid AND id = $2::uuid "
            "RETURNING id, family_id, role, can_view_shared_memories, "
            "can_include_in_briefings, can_receive_safety_alerts, "
            "can_manage_care_events, can_view_shared_documents"
        ),
        sql_params=(
            fid,
            mid,
            payload.can_view_shared_memories,
            payload.can_include_in_briefings,
            payload.can_receive_safety_alerts,
            payload.can_manage_care_events,
            payload.can_view_shared_documents,
        ),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{mid}"},
        rest_body=rest_body,
    )
    if updated is None:
        raise ApiAppError(
            code="FORBIDDEN_OR_NOT_FOUND",
            message="Member not found or caller lacks admin permission.",
            status_code=403,
        )
    return updated


@router.get("/{family_id}/activity")
async def list_family_activity(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "activity_events",
        sql=(
            "SELECT id, event_type, schema_version, payload, occurred_at "
            "FROM public.activity_events WHERE family_id = $1::uuid "
            "ORDER BY occurred_at DESC LIMIT 30"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "occurred_at.desc", "limit": "30"},
    )
    return {"items": items, "adapter": gw.active_mode}
