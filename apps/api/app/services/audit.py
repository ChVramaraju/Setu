"""Thin, RLS-enforced audit and provider-usage recording helpers.

Never store OTPs, passwords, raw audio, or full document contents inside metadata.
"""

from typing import Any

from app.core.auth import AuthenticatedUser
from app.core.logging import get_logger, sanitize_value
from app.repositories.data_gateway import DataGateway

logger = get_logger("audit")


async def record_audit_event(
    gw: DataGateway,
    user: AuthenticatedUser,
    *,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    family_id: str | None = None,
    request_id: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Best-effort minimized audit event (does not break primary action if unconfigured)."""
    if gw.active_mode == "unconfigured":
        return
    safe_meta = sanitize_value(metadata or {})
    try:
        await gw.insert_row(
            user,
            "audit_events",
            sql=(
                "INSERT INTO public.audit_events ("
                "actor_user_id, family_id, action, resource_type, resource_id, "
                "request_id, metadata) VALUES ($1::uuid, $2::uuid, $3, $4, $5::uuid, $6, $7::jsonb)"
            ),
            sql_params=(
                user.user_id,
                family_id,
                action,
                resource_type,
                resource_id,
                request_id,
                safe_meta,
            ),
            rest_body={
                "actor_user_id": user.user_id,
                **({"family_id": family_id} if family_id else {}),
                "action": action,
                "resource_type": resource_type,
                **({"resource_id": resource_id} if resource_id else {}),
                **({"request_id": request_id} if request_id else {}),
                "metadata": safe_meta,
            },
            rest_select="id",
        )
    except Exception as exc:
        logger.warning(
            "audit_event write skipped",
            extra={"context": {"action": action, "errorType": type(exc).__name__}},
        )


async def record_provider_usage(
    gw: DataGateway,
    user: AuthenticatedUser,
    *,
    provider: str,
    model_name: str,
    capability: str,
    status: str,
    family_id: str | None = None,
    input_units: int = 0,
    output_units: int = 0,
    latency_ms: int | None = None,
    request_id: str | None = None,
) -> None:
    """Best-effort provider metering without logging prompts, audio, or document text."""
    if gw.active_mode == "unconfigured":
        return
    try:
        await gw.insert_row(
            user,
            "provider_usage_records",
            sql=(
                "INSERT INTO public.provider_usage_records ("
                "user_id, family_id, provider, model_name, capability, "
                "input_units, output_units, latency_ms, status, request_id) "
                "VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10)"
            ),
            sql_params=(
                user.user_id,
                family_id,
                provider,
                model_name,
                capability,
                max(0, input_units),
                max(0, output_units),
                latency_ms,
                status,
                request_id,
            ),
            rest_body={
                "user_id": user.user_id,
                **({"family_id": family_id} if family_id else {}),
                "provider": provider,
                "model_name": model_name,
                "capability": capability,
                "input_units": max(0, input_units),
                "output_units": max(0, output_units),
                **({"latency_ms": latency_ms} if latency_ms is not None else {}),
                "status": status,
                **({"request_id": request_id} if request_id else {}),
            },
            rest_select="id",
        )
    except Exception as exc:
        logger.warning(
            "provider_usage write skipped",
            extra={"context": {"provider": provider, "errorType": type(exc).__name__}},
        )
