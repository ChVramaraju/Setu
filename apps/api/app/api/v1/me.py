from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.rate_limit import rate_limiter
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    LOCKED_CONSENT_PURPOSES,
    ConsentPurposeKey,
    ConsentUpdateRequest,
    CreateTrustedContactRequest,
    DeletionRequestBody,
    PrivacyPreferencesRequest,
    UpdateProfileRequest,
)

router = APIRouter(prefix="/me", tags=["me"])

_PROFILE_COLS = (
    "id,display_name,email,preferred_language,time_zone,theme,"
    "large_text,simplified_mode,reduced_motion,high_contrast,profile_visibility,updated_at"
)
_PRIVACY_COLS = (
    "user_id,allow_authorized_search,allow_pre_call_context,"
    "share_safety_alerts_with_trusted,approved_location_reminders,updated_at"
)


@router.get("/profile")
async def get_my_profile(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    rows = await gw.select_rows(
        user,
        "profiles",
        sql=(
            "SELECT id, display_name, email, preferred_language, time_zone, theme, "
            "large_text, simplified_mode, reduced_motion, high_contrast, profile_visibility, "
            "updated_at FROM public.profiles WHERE id = $1::uuid"
        ),
        sql_params=(user.user_id,),
        rest_params={"id": f"eq.{user.user_id}"},
        rest_select=_PROFILE_COLS,
    )
    if not rows:
        raise ApiAppError(code="NOT_FOUND", message="Profile not found.", status_code=404)
    return rows[0]


@router.patch("/profile")
async def update_my_profile(
    payload: UpdateProfileRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    rest_body: dict[str, object] = {}
    if payload.display_name is not None:
        rest_body["display_name"] = payload.display_name
    if payload.preferred_language is not None:
        rest_body["preferred_language"] = payload.preferred_language
    if payload.time_zone is not None:
        rest_body["time_zone"] = payload.time_zone
    if payload.theme is not None:
        rest_body["theme"] = payload.theme
    if payload.accessibility is not None:
        rest_body["large_text"] = payload.accessibility.large_text
        rest_body["simplified_mode"] = payload.accessibility.simplified_mode
        rest_body["reduced_motion"] = payload.accessibility.reduced_motion
        rest_body["high_contrast"] = payload.accessibility.high_contrast

    if not rest_body:
        return await get_my_profile(user=user, settings=settings)

    updated = await gw.update_rows(
        user,
        "profiles",
        sql=(
            "UPDATE public.profiles "
            "SET display_name = COALESCE($2, display_name), "
            "preferred_language = COALESCE($3, preferred_language), "
            "time_zone = COALESCE($4, time_zone), "
            "theme = COALESCE($5, theme), "
            "large_text = COALESCE($6, large_text), "
            "simplified_mode = COALESCE($7, simplified_mode), "
            "reduced_motion = COALESCE($8, reduced_motion), "
            "high_contrast = COALESCE($9, high_contrast) "
            "WHERE id = $1::uuid "
            "RETURNING id, display_name, email, preferred_language, time_zone, theme, "
            "large_text, simplified_mode, reduced_motion, high_contrast, profile_visibility, "
            "updated_at"
        ),
        sql_params=(
            user.user_id,
            payload.display_name,
            payload.preferred_language,
            payload.time_zone,
            payload.theme,
            payload.accessibility.large_text if payload.accessibility else None,
            payload.accessibility.simplified_mode if payload.accessibility else None,
            payload.accessibility.reduced_motion if payload.accessibility else None,
            payload.accessibility.high_contrast if payload.accessibility else None,
        ),
        rest_params={"id": f"eq.{user.user_id}"},
        rest_body=rest_body,
        rest_select=_PROFILE_COLS,
    )
    if updated is None:
        raise ApiAppError(code="NOT_FOUND", message="Profile not found.", status_code=404)
    return updated


@router.get("/consents")
async def list_my_consents(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "consent_records",
        sql=(
            "SELECT purpose, granted, capability_locked, lock_reason, policy_version, updated_at "
            "FROM public.consent_records WHERE user_id = $1::uuid ORDER BY purpose ASC"
        ),
        sql_params=(user.user_id,),
        rest_params={"user_id": f"eq.{user.user_id}", "order": "purpose.asc"},
        rest_select="purpose,granted,capability_locked,lock_reason,policy_version,updated_at",
    )
    return {"items": items, "adapter": gw.active_mode}


@router.get("/invitations")
async def list_my_invitations(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Return pending non-expired invitations addressed strictly to caller's verified email."""
    gw = DataGateway(settings)
    if gw.active_mode == "asyncpg":
        items = await gw.select_rows(
            user,
            "family_invitations",
            sql="SELECT * FROM public.get_my_pending_invitations()",
            sql_params=(),
        )
        return {"items": items, "adapter": gw.active_mode}
    result = await gw.call_rpc(
        user,
        "get_my_pending_invitations",
        sql="SELECT * FROM public.get_my_pending_invitations()",
        sql_params=(),
        rest_body={},
    )
    items = list(result) if isinstance(result, list) else []
    return {"items": items, "adapter": gw.active_mode}


@router.post("/invitations/{invitation_id}/accept")
async def accept_my_invitation(
    invitation_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Accept a pending invitation addressed strictly to caller's verified email."""
    rate_limiter.check(f"invite_accept:{user.user_id}", limit=15, window_seconds=3600)
    iid = str(parse_uuid(invitation_id, field_name="invitation_id"))
    gw = DataGateway(settings)
    result = await gw.call_rpc(
        user,
        "accept_my_invitation",
        sql="SELECT public.accept_my_invitation($1::uuid)",
        sql_params=(iid,),
        rest_body={"p_invitation_id": iid},
    )
    if isinstance(result, dict):
        return result
    return {"accepted": True, "invitation_id": iid, "result": result}


@router.post("/invitations/{invitation_id}/decline")
async def decline_my_invitation(
    invitation_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Decline a pending invitation addressed strictly to caller's verified email."""
    rate_limiter.check(f"invite_decline:{user.user_id}", limit=20, window_seconds=3600)
    iid = str(parse_uuid(invitation_id, field_name="invitation_id"))
    gw = DataGateway(settings)
    result = await gw.call_rpc(
        user,
        "decline_my_invitation",
        sql="SELECT public.decline_my_invitation($1::uuid)",
        sql_params=(iid,),
        rest_body={"p_invitation_id": iid},
    )
    if isinstance(result, dict):
        return result
    return {"declined": True, "invitation_id": iid, "result": result}


@router.get("/privacy")
async def get_privacy_preferences(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    prefs = await gw.select_rows(
        user,
        "user_preferences",
        sql=(
            "SELECT user_id, allow_authorized_search, allow_pre_call_context, "
            "share_safety_alerts_with_trusted, approved_location_reminders, updated_at "
            "FROM public.user_preferences WHERE user_id = $1::uuid"
        ),
        sql_params=(user.user_id,),
        rest_params={"user_id": f"eq.{user.user_id}"},
        rest_select=_PRIVACY_COLS,
    )
    if not prefs:
        raise ApiAppError(
            code="NOT_FOUND", message="Privacy preferences not found.", status_code=404
        )
    return prefs[0]


@router.patch("/privacy")
async def update_privacy_preferences(
    payload: PrivacyPreferencesRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    if payload.profile_visibility is not None:
        await gw.update_rows(
            user,
            "profiles",
            sql=(
                "UPDATE public.profiles SET profile_visibility = $2 "
                "WHERE id = $1::uuid RETURNING id"
            ),
            sql_params=(user.user_id, payload.profile_visibility),
            rest_params={"id": f"eq.{user.user_id}"},
            rest_body={"profile_visibility": payload.profile_visibility},
            rest_select="id",
        )
    rest_body: dict[str, object] = {}
    for field_name in (
        "allow_authorized_search",
        "allow_pre_call_context",
        "share_safety_alerts_with_trusted",
        "approved_location_reminders",
    ):
        val = getattr(payload, field_name)
        if val is not None:
            rest_body[field_name] = val

    if not rest_body:
        prefs = await get_privacy_preferences(user=user, settings=settings)
        if payload.profile_visibility is not None:
            prefs["profile_visibility"] = payload.profile_visibility
        return prefs

    updated = await gw.update_rows(
        user,
        "user_preferences",
        sql=(
            "UPDATE public.user_preferences "
            "SET allow_authorized_search = COALESCE($2, allow_authorized_search), "
            "allow_pre_call_context = COALESCE($3, allow_pre_call_context), "
            "share_safety_alerts_with_trusted = COALESCE($4, share_safety_alerts_with_trusted), "
            "approved_location_reminders = COALESCE($5, approved_location_reminders) "
            "WHERE user_id = $1::uuid "
            "RETURNING user_id, allow_authorized_search, allow_pre_call_context, "
            "share_safety_alerts_with_trusted, approved_location_reminders, updated_at"
        ),
        sql_params=(
            user.user_id,
            payload.allow_authorized_search,
            payload.allow_pre_call_context,
            payload.share_safety_alerts_with_trusted,
            payload.approved_location_reminders,
        ),
        rest_params={"user_id": f"eq.{user.user_id}"},
        rest_body=rest_body,
        rest_select=_PRIVACY_COLS,
    )
    if updated is None:
        raise ApiAppError(
            code="NOT_FOUND", message="Privacy preferences not found.", status_code=404
        )
    return updated


@router.patch("/consents/{purpose}")
async def update_consent(
    purpose: ConsentPurposeKey,
    payload: ConsentUpdateRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    if purpose in LOCKED_CONSENT_PURPOSES:
        raise ApiAppError(
            code="CAPABILITY_LOCKED",
            message=(
                f"Consent purpose '{purpose}' is locked off by default and requires "
                "provider verification and explicit policy approval."
            ),
            status_code=403,
            retryable=False,
        )

    now_iso = datetime.now(UTC).isoformat()
    rest_body: dict[str, object] = {"granted": payload.granted, "source": "api"}
    if payload.granted:
        rest_body["granted_at"] = now_iso
        rest_body["revoked_at"] = None
    else:
        rest_body["revoked_at"] = now_iso

    gw = DataGateway(settings)
    updated = await gw.update_rows(
        user,
        "consent_records",
        sql=(
            "UPDATE public.consent_records "
            "SET granted = $3, "
            "granted_at = CASE WHEN $3 THEN timezone('utc', now()) ELSE granted_at END, "
            "revoked_at = CASE WHEN NOT $3 THEN timezone('utc', now()) ELSE NULL END, "
            "source = 'api' "
            "WHERE user_id = $1::uuid AND purpose = $2 AND capability_locked = false "
            "RETURNING purpose, granted, capability_locked, updated_at"
        ),
        sql_params=(user.user_id, purpose, payload.granted),
        rest_params={
            "user_id": f"eq.{user.user_id}",
            "purpose": f"eq.{purpose}",
            "capability_locked": "eq.false",
        },
        rest_body=rest_body,
        rest_select="purpose,granted,capability_locked,updated_at",
    )
    if updated is None:
        raise ApiAppError(
            code="CONSENT_NOT_FOUND",
            message=f"Consent purpose '{purpose}' was not found or is locked.",
            status_code=404,
        )
    return updated


@router.post("/export-requests", status_code=202)
async def request_data_export(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"export:{user.user_id}", limit=5, window_seconds=3600)
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "privacy_export_requests",
        sql=(
            "INSERT INTO public.privacy_export_requests (user_id, status) "
            "VALUES ($1::uuid, 'queued') RETURNING id, status, created_at"
        ),
        sql_params=(user.user_id,),
        rest_body={"user_id": user.user_id, "status": "queued"},
        rest_select="id,status,created_at",
    )


@router.post("/deletion-requests", status_code=202)
async def request_deletion(
    payload: DeletionRequestBody,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"deletion:{user.user_id}", limit=5, window_seconds=3600)
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "deletion_requests",
        sql=(
            "INSERT INTO public.deletion_requests (user_id, scope, status, reason) "
            "VALUES ($1::uuid, $2, 'requested', $3) RETURNING id, scope, status, created_at"
        ),
        sql_params=(user.user_id, payload.scope, payload.reason),
        rest_body={
            "user_id": user.user_id,
            "scope": payload.scope,
            "status": "requested",
            **({"reason": payload.reason} if payload.reason else {}),
        },
        rest_select="id,scope,status,created_at",
    )


@router.get("/trusted-contacts")
async def list_trusted_contacts(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "trusted_contacts",
        sql=(
            "SELECT id, contact_name, relation_label, phone_number, is_emergency_ref, created_at "
            "FROM public.trusted_contacts WHERE owner_user_id = $1::uuid "
            "ORDER BY created_at DESC LIMIT 50"
        ),
        sql_params=(user.user_id,),
        rest_params={
            "owner_user_id": f"eq.{user.user_id}",
            "order": "created_at.desc",
            "limit": "50",
        },
        rest_select="id,contact_name,relation_label,phone_number,is_emergency_ref,created_at",
    )
    return {"items": items, "note": "Reference contacts only — no automatic emergency dispatch."}


@router.post("/trusted-contacts", status_code=201)
async def create_trusted_contact(
    payload: CreateTrustedContactRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"contacts:{user.user_id}", limit=30)
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "trusted_contacts",
        sql=(
            "INSERT INTO public.trusted_contacts ("
            "owner_user_id, contact_name, relation_label, phone_number, is_emergency_ref) "
            "VALUES ($1::uuid, $2, $3, $4, $5) "
            "RETURNING id, contact_name, relation_label, phone_number, is_emergency_ref, created_at"
        ),
        sql_params=(
            user.user_id,
            payload.contact_name,
            payload.relation_label,
            payload.phone_number,
            payload.is_emergency_ref,
        ),
        rest_body={
            "owner_user_id": user.user_id,
            "contact_name": payload.contact_name,
            "relation_label": payload.relation_label,
            "phone_number": payload.phone_number,
            "is_emergency_ref": payload.is_emergency_ref,
        },
        rest_select="id,contact_name,relation_label,phone_number,is_emergency_ref,created_at",
    )


@router.delete("/trusted-contacts/{contact_id}")
async def delete_trusted_contact(
    contact_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    cid = str(parse_uuid(contact_id, field_name="contact_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "trusted_contacts",
        sql="DELETE FROM public.trusted_contacts WHERE id = $1::uuid AND owner_user_id = $2::uuid",
        sql_params=(cid, user.user_id),
        rest_params={"id": f"eq.{cid}", "owner_user_id": f"eq.{user.user_id}"},
    )
    if not deleted:
        raise ApiAppError(code="NOT_FOUND", message="Trusted contact not found.", status_code=404)
    return {"deleted": True, "id": cid}
