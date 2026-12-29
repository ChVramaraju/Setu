import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.rate_limit import rate_limiter
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    AcceptInvitationRequest,
    CreateFamilyRequest,
    CreateInvitationRequest,
    CreateMessageRequest,
    UpdateFamilyRequest,
    UpdateInvitationStatusRequest,
    UpdateMemberPermissionsRequest,
)

router = APIRouter(tags=["families"])

_FAMILY_COLS = "id,name,description,symbol,default_language,admin_user_id,created_at"
_MEMBER_COLS = (
    "id,family_id,user_id,display_name,relationship_label,role,preferred_language,"
    "contact_preference,status,can_view_shared_memories,can_include_in_briefings,"
    "can_receive_safety_alerts,can_manage_care_events,can_view_shared_documents,joined_at"
)
# Never expose token_hash over API responses.
_INVITE_COLS = (
    "id,family_id,recipient_name,recipient_email,relationship_label,"
    "role,status,expires_at,created_at"
)
_MSG_COLS = (
    "id,conversation_id,family_id,sender_user_id,sender_role,kind,"
    "original_language,original_content,translated_content,created_at"
)
_ADULT_ONLY_PERMISSIONS = (
    "can_manage_care_events",
    "can_view_shared_documents",
    "can_receive_safety_alerts",
)


@router.get("/families")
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
            "f.admin_user_id, f.created_at FROM public.families f "
            "ORDER BY f.created_at DESC LIMIT 50"
        ),
        rest_params={"order": "created_at.desc", "limit": "50"},
        rest_select=_FAMILY_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families", status_code=201)
async def create_family(
    payload: CreateFamilyRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"family_create:{user.user_id}", limit=10, window_seconds=3600)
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
    return {
        "id": str(family_id),
        "name": payload.name,
        "description": payload.description,
        "symbol": payload.symbol,
        "defaultLanguage": payload.default_language,
        "adminUserId": user.user_id,
    }


@router.patch("/families/{family_id}")
async def update_family(
    family_id: str,
    payload: UpdateFamilyRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    rest_body: dict[str, object] = {}
    for field_name in ("name", "description", "symbol", "default_language"):
        val = getattr(payload, field_name)
        if val is not None:
            rest_body[field_name] = val
    gw = DataGateway(settings)
    if not rest_body:
        rows = await gw.select_rows(
            user,
            "families",
            sql=(
                "SELECT id, name, description, symbol, default_language, admin_user_id, created_at "
                "FROM public.families WHERE id = $1::uuid"
            ),
            sql_params=(fid,),
            rest_params={"id": f"eq.{fid}"},
            rest_select=_FAMILY_COLS,
        )
        if not rows:
            raise ApiAppError(code="NOT_FOUND", message="Family not found.", status_code=404)
        return rows[0]

    updated = await gw.update_rows(
        user,
        "families",
        sql=(
            "UPDATE public.families SET name = COALESCE($2, name), "
            "description = COALESCE($3, description), symbol = COALESCE($4, symbol), "
            "default_language = COALESCE($5, default_language) "
            "WHERE id = $1::uuid "
            "RETURNING id, name, description, symbol, default_language, admin_user_id, created_at"
        ),
        sql_params=(
            fid,
            payload.name,
            payload.description,
            payload.symbol,
            payload.default_language,
        ),
        rest_params={"id": f"eq.{fid}"},
        rest_body=rest_body,
        rest_select=_FAMILY_COLS,
    )
    if updated is None:
        raise ApiAppError(
            code="FORBIDDEN_OR_NOT_FOUND",
            message="Family not found or caller lacks admin permission.",
            status_code=403,
        )
    return updated


@router.get("/families/{family_id}/members")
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
            "FROM public.family_memberships WHERE family_id = $1::uuid "
            "ORDER BY joined_at ASC LIMIT 100"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "joined_at.asc", "limit": "100"},
        rest_select=_MEMBER_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.delete("/families/{family_id}/members/{member_id}")
async def remove_member(
    family_id: str,
    member_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    mid = str(parse_uuid(member_id, field_name="member_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "family_memberships",
        sql="DELETE FROM public.family_memberships WHERE family_id = $1::uuid AND id = $2::uuid",
        sql_params=(fid, mid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{mid}"},
    )
    if not deleted:
        raise ApiAppError(
            code="FORBIDDEN_OR_NOT_FOUND",
            message="Member not found or cannot be removed (sole admins cannot leave).",
            status_code=403,
        )
    return {"deleted": True, "id": mid}


@router.get("/families/{family_id}/invitations")
async def list_invitations(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "family_invitations",
        sql=(
            "SELECT id, family_id, recipient_name, recipient_email, relationship_label, "
            "role, status, expires_at, created_at FROM public.family_invitations "
            "WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT 50"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "50"},
        rest_select=_INVITE_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/invitations", status_code=201)
async def create_invitation(
    family_id: str,
    payload: CreateInvitationRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"invite:{user.user_id}", limit=20, window_seconds=3600)
    fid = str(parse_uuid(family_id, field_name="family_id"))
    raw_token = secrets.token_urlsafe(24)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    expires_at = datetime.now(UTC) + timedelta(days=payload.expires_in_days)

    normalized_email = str(payload.recipient_email).strip().lower()
    gw = DataGateway(settings)

    # Guard against accidental duplicate pending invitations for the same normalized email.
    existing_pending = await gw.select_rows(
        user,
        "family_invitations",
        sql=(
            "SELECT id, status, expires_at FROM public.family_invitations "
            "WHERE family_id = $1::uuid AND lower(recipient_email) = $2 "
            "AND status = 'pending' LIMIT 5"
        ),
        sql_params=(fid, normalized_email),
        rest_params={
            "family_id": f"eq.{fid}",
            "recipient_email": f"ilike.{normalized_email}",
            "status": "eq.pending",
        },
        rest_select="id,status,expires_at",
    )
    now_utc = datetime.now(UTC)
    for ex in existing_pending:
        raw_exp = str(ex.get("expires_at") or "")
        try:
            exp_dt = datetime.fromisoformat(raw_exp.replace("Z", "+00:00"))
        except ValueError:
            exp_dt = now_utc + timedelta(days=1)
        if exp_dt > now_utc:
            raise ApiAppError(
                code="INVITATION_ALREADY_PENDING",
                message="A pending invitation already exists for this email in your family.",
                status_code=409,
                retryable=False,
            )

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
            normalized_email,
            payload.relationship,
            payload.role,
            token_hash,
            expires_at,
        ),
        rest_body={
            "family_id": fid,
            "invited_by_user_id": user.user_id,
            "recipient_name": payload.recipient_name,
            "recipient_email": normalized_email,
            "relationship_label": payload.relationship,
            "role": payload.role,
            "token_hash": token_hash,
            "expires_at": expires_at.isoformat(),
        },
        rest_select=_INVITE_COLS,
    )
    row.pop("token_hash", None)
    # Token is returned ONLY once at creation; only SHA-256 digest is stored in DB.
    row["inviteToken"] = raw_token
    row["emailSent"] = False
    row["emailDeliveryStatus"] = (
        "awaiting_explicit_send_approval"
        if settings.email_configured
        else "email_provider_not_configured"
    )
    row["deliveryConfirmedByBackend"] = False
    return row


@router.post("/families/{family_id}/invitations/{invitation_id}/resend")
async def resend_invitation(
    family_id: str,
    invitation_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Rotate token_hash and extend expiry for a pending/expired/rejected invitation."""
    rate_limiter.check(f"invite_resend:{user.user_id}", limit=20, window_seconds=3600)
    fid = str(parse_uuid(family_id, field_name="family_id"))
    iid = str(parse_uuid(invitation_id, field_name="invitation_id"))
    raw_token = secrets.token_urlsafe(24)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    expires_at = datetime.now(UTC) + timedelta(days=7)
    gw = DataGateway(settings)
    updated = await gw.update_rows(
        user,
        "family_invitations",
        sql=(
            "UPDATE public.family_invitations "
            "SET token_hash = $3, expires_at = $4, status = 'pending' "
            "WHERE family_id = $1::uuid AND id = $2::uuid AND status <> 'accepted' "
            "RETURNING id, family_id, recipient_name, recipient_email, relationship_label, "
            "role, status, expires_at, created_at"
        ),
        sql_params=(fid, iid, token_hash, expires_at),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{iid}", "status": "neq.accepted"},
        rest_body={
            "token_hash": token_hash,
            "expires_at": expires_at.isoformat(),
            "status": "pending",
        },
        rest_select=_INVITE_COLS,
    )
    if updated is None:
        raise ApiAppError(
            code="FORBIDDEN_OR_NOT_FOUND",
            message="Invitation not found, already accepted, or caller lacks admin permission.",
            status_code=404,
        )
    updated.pop("token_hash", None)
    updated["inviteToken"] = raw_token
    updated["emailSent"] = False
    updated["emailDeliveryStatus"] = (
        "awaiting_explicit_send_approval"
        if settings.email_configured
        else "email_provider_not_configured"
    )
    updated["deliveryConfirmedByBackend"] = False
    return updated


@router.patch("/families/{family_id}/invitations/{invitation_id}")
async def revoke_invitation(
    family_id: str,
    invitation_id: str,
    payload: UpdateInvitationStatusRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    iid = str(parse_uuid(invitation_id, field_name="invitation_id"))
    gw = DataGateway(settings)
    updated = await gw.update_rows(
        user,
        "family_invitations",
        sql=(
            "UPDATE public.family_invitations SET status = $3 "
            "WHERE family_id = $1::uuid AND id = $2::uuid AND status = 'pending' "
            "RETURNING id, family_id, recipient_name, recipient_email, relationship_label, "
            "role, status, expires_at, created_at"
        ),
        sql_params=(fid, iid, payload.status),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{iid}", "status": "eq.pending"},
        rest_body={"status": payload.status},
        rest_select=_INVITE_COLS,
    )
    if updated is None:
        raise ApiAppError(
            code="FORBIDDEN_OR_NOT_FOUND",
            message="Pending invitation not found or caller lacks admin permission.",
            status_code=404,
        )
    return updated


@router.post("/invitations/accept")
async def accept_invitation(
    payload: AcceptInvitationRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"invite_accept:{user.user_id}", limit=15, window_seconds=3600)
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    gw = DataGateway(settings)
    result = await gw.call_rpc(
        user,
        "accept_family_invitation",
        sql="SELECT public.accept_family_invitation($1)",
        sql_params=(token_hash,),
        rest_body={"p_token_hash": token_hash},
    )
    if isinstance(result, dict):
        return result
    return {"accepted": True, "result": result}


@router.patch("/families/{family_id}/members/{member_id}/permissions")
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
    members = await gw.select_rows(
        user,
        "family_memberships",
        sql=(
            "SELECT id, family_id, role, can_view_shared_memories, can_include_in_briefings, "
            "can_receive_safety_alerts, can_manage_care_events, can_view_shared_documents "
            "FROM public.family_memberships WHERE family_id = $1::uuid AND id = $2::uuid"
        ),
        sql_params=(fid, mid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{mid}"},
        rest_select=(
            "id,family_id,role,can_view_shared_memories,can_include_in_briefings,"
            "can_receive_safety_alerts,can_manage_care_events,can_view_shared_documents"
        ),
    )
    if not members:
        raise ApiAppError(code="NOT_FOUND", message="Member not found.", status_code=404)
    if members[0].get("role") == "child":
        for perm in _ADULT_ONLY_PERMISSIONS:
            if rest_body.get(perm) is True:
                raise ApiAppError(
                    code="CHILD_SAFETY_POLICY",
                    message=f"Permission '{perm}' cannot be granted to a child profile.",
                    status_code=400,
                )

    if not rest_body:
        return members[0]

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
        rest_select=(
            "id,family_id,role,can_view_shared_memories,can_include_in_briefings,"
            "can_receive_safety_alerts,can_manage_care_events,can_view_shared_documents"
        ),
    )
    if updated is None:
        raise ApiAppError(
            code="FORBIDDEN_OR_NOT_FOUND",
            message="Member not found or caller lacks admin permission.",
            status_code=403,
        )
    return updated


@router.get("/families/{family_id}/messages")
async def list_family_messages(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "messages",
        sql=(
            "SELECT id, family_id, sender_user_id, sender_role, kind, original_language, "
            "original_content, translated_content, created_at FROM public.messages "
            "WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT 50"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "50"},
        rest_select=_MSG_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/messages", status_code=201)
async def post_family_message(
    family_id: str,
    payload: CreateMessageRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"msg:{user.user_id}", limit=60)
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)

    # Ensure a family_channel conversation exists (messages.conversation_id is NOT NULL).
    existing = await gw.select_rows(
        user,
        "conversations",
        sql=(
            "SELECT id FROM public.conversations "
            "WHERE family_id = $1::uuid AND kind = 'family_channel' "
            "ORDER BY created_at ASC LIMIT 1"
        ),
        sql_params=(fid,),
        rest_params={
            "family_id": f"eq.{fid}",
            "kind": "eq.family_channel",
            "order": "created_at.asc",
            "limit": "1",
        },
        rest_select="id",
    )
    if existing and existing[0].get("id"):
        conversation_id = str(existing[0]["id"])
    else:
        created_conv = await gw.insert_row(
            user,
            "conversations",
            sql=(
                "INSERT INTO public.conversations "
                "(family_id, owner_user_id, kind, title, visibility) "
                "VALUES ($1::uuid, $2::uuid, 'family_channel', 'Family Channel', 'family') "
                "RETURNING id"
            ),
            sql_params=(fid, user.user_id),
            rest_body={
                "family_id": fid,
                "owner_user_id": user.user_id,
                "kind": "family_channel",
                "title": "Family Channel",
                "visibility": "family",
            },
            rest_select="id",
        )
        conversation_id = str(created_conv.get("id", ""))
    if not conversation_id:
        raise ApiAppError(
            code="CONVERSATION_CREATE_FAILED",
            message="Could not initialize family message channel.",
            status_code=500,
        )

    return await gw.insert_row(
        user,
        "messages",
        sql=(
            "INSERT INTO public.messages ("
            "conversation_id, family_id, sender_user_id, sender_role, kind, original_language, "
            "original_content, translated_content) "
            "VALUES ($1::uuid, $2::uuid, $3::uuid, 'user', $4, $5, $6, $7) "
            "RETURNING id, conversation_id, family_id, sender_user_id, sender_role, kind, "
            "original_language, original_content, translated_content, created_at"
        ),
        sql_params=(
            conversation_id,
            fid,
            user.user_id,
            payload.kind,
            payload.original_language,
            payload.original_content,
            payload.translated_content,
        ),
        rest_body={
            "conversation_id": conversation_id,
            "family_id": fid,
            "sender_user_id": user.user_id,
            "sender_role": "user",
            "kind": payload.kind,
            "original_language": payload.original_language,
            "original_content": payload.original_content,
            **(
                {"translated_content": payload.translated_content}
                if payload.translated_content
                else {}
            ),
        },
        rest_select=_MSG_COLS,
    )


@router.get("/families/{family_id}/activity")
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
        rest_select="id,event_type,schema_version,payload,occurred_at",
    )
    return {"items": items, "adapter": gw.active_mode}
