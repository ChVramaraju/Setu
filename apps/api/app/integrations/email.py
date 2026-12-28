"""Server-side transactional email adapter (Resend HTTPS REST API).

Safety rule:
  - Never sends live email unless `RESEND_API_KEY` + `EMAIL_FROM` are configured
    AND caller explicitly sets `approved_to_send=True`.
"""

import html
from dataclasses import dataclass

import httpx

from app.core.config import Settings

RESEND_API_URL = "https://api.resend.com/emails"


@dataclass(frozen=True)
class EmailDispatchResult:
    sent: bool
    provider: str
    status: str
    message_id: str | None = None


class EmailAdapter:
    """Resend transactional email adapter with explicit send approval guard."""

    def __init__(
        self,
        settings: Settings,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._settings = settings
        self._transport = transport

    async def send_invitation_email(
        self,
        *,
        to_email: str,
        recipient_name: str,
        family_name: str,
        invite_link: str,
        approved_to_send: bool = False,
    ) -> EmailDispatchResult:
        if not self._settings.email_configured:
            return EmailDispatchResult(
                sent=False,
                provider="unconfigured",
                status="delivery_pending_provider",
            )
        if not approved_to_send:
            return EmailDispatchResult(
                sent=False,
                provider="resend",
                status="awaiting_explicit_send_approval",
            )

        safe_name = html.escape(recipient_name)
        safe_family = html.escape(family_name)
        safe_link = html.escape(invite_link, quote=True)
        body = {
            "from": self._settings.email_from,
            "to": [to_email],
            "subject": f"You are invited to join {family_name} on Setu",
            "html": (
                f"<p>Hello {safe_name},</p>"
                f"<p>You have been invited to join <strong>{safe_family}</strong> on Setu.</p>"
                f'<p><a href="{safe_link}">Accept invitation</a></p>'
                "<p>If you were not expecting this invitation, you can ignore this email.</p>"
            ),
        }
        try:
            async with httpx.AsyncClient(timeout=10.0, transport=self._transport) as client:
                resp = await client.post(
                    RESEND_API_URL,
                    headers={
                        "Authorization": f"Bearer {self._settings.resend_api_key}",
                        "Content-Type": "application/json",
                    },
                    json=body,
                )
        except httpx.RequestError:
            return EmailDispatchResult(sent=False, provider="resend", status="network_error")
        if resp.status_code >= 400:
            return EmailDispatchResult(
                sent=False, provider="resend", status=f"http_{resp.status_code}"
            )
        data = resp.json()
        return EmailDispatchResult(
            sent=True,
            provider="resend",
            status="sent",
            message_id=str(data.get("id")) if data.get("id") else None,
        )
