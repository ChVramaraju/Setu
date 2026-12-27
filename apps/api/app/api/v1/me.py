from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    LOCKED_CONSENT_PURPOSES,
    ConsentUpdateRequest,
    PrivacyPreferencesRequest,
    UpdateProfileRequest,
)

router = APIRouter(prefix="/me", tags=["me"])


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
            "RETURNING id, display_name, email, preferred_language, time_zone, theme, updated_at"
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
    )
    return {"items": items, "adapter": gw.active_mode}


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

    updated = await gw.update_rows(
        user,
        "user_preferences",
        sql=(
            "UPDATE public.user_preferences "
            "SET allow_authorized_search = COALESCE($2, allow_authorized_search), "
            "allow_pre_call_context = COALESCE($3, allow_pre_call_context), "
            "share_safety_alerts_with_trusted = COALESCE($4, share_safety_alerts_with_trusted), "
            "approved_location_reminders = COALESCE($5, approved_location_reminders) "
            "WHERE user_id = $1::uuid RETURNING *"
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
    )
    return updated or {}


@router.patch("/consents/{purpose}")
async def update_consent(
    purpose: str,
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
        rest_body={"granted": payload.granted, "source": "api"},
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
    )


@router.post("/deletion-requests", status_code=202)
async def request_deletion(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    scope: str = "account",
    reason: str | None = None,
) -> dict[str, object]:
    if scope not in ("account", "family_data", "voice_assets", "documents"):
        raise ApiAppError(
            code="INVALID_SCOPE",
            message="Unsupported deletion scope.",
            status_code=400,
        )
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "deletion_requests",
        sql=(
            "INSERT INTO public.deletion_requests (user_id, scope, status, reason) "
            "VALUES ($1::uuid, $2, 'requested', $3) RETURNING id, scope, status, created_at"
        ),
        sql_params=(user.user_id, scope, reason),
        rest_body={
            "user_id": user.user_id,
            "scope": scope,
            "status": "requested",
            **({"reason": reason} if reason else {}),
        },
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
            "FROM public.trusted_contacts WHERE owner_user_id = $1::uuid ORDER BY created_at DESC"
        ),
        sql_params=(user.user_id,),
        rest_params={"owner_user_id": f"eq.{user.user_id}", "order": "created_at.desc"},
    )
    return {"items": items, "note": "Reference contacts only — no automatic emergency dispatch."}


@router.delete("/trusted-contacts/{contact_id}")
async def delete_trusted_contact(
    contact_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    cid = str(parse_uuid(contact_id, field_name="contact_id"))
    gw = DataGateway(settings)
    await gw.delete_rows(
        user,
        "trusted_contacts",
        sql="DELETE FROM public.trusted_contacts WHERE id = $1::uuid AND owner_user_id = $2::uuid",
        sql_params=(cid, user.user_id),
        rest_params={"id": f"eq.{cid}", "owner_user_id": f"eq.{user.user_id}"},
    )
    return {"deleted": True, "id": cid}
