from dataclasses import dataclass

from app.core.config import Settings


@dataclass(frozen=True)
class EmailDispatchResult:
    sent: bool
    provider: str
    status: str


class EmailAdapter:
    """Server-side transactional email boundary (Resend once configured)."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def send_invitation_email(
        self,
        *,
        to_email: str,
        recipient_name: str,
        family_name: str,
        invite_link: str,
    ) -> EmailDispatchResult:
        _ = (to_email, recipient_name, family_name, invite_link)
        if not self._settings.email_configured:
            return EmailDispatchResult(
                sent=False,
                provider="unconfigured",
                status="delivery_pending_provider",
            )
        return EmailDispatchResult(
            sent=False,
            provider="resend",
            status="not_implemented_in_dev",
        )
