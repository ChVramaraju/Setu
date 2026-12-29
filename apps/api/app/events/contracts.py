from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, Field


class DomainEventEnvelope(BaseModel):
    """Canonical Setu domain event contract (aligned with docs/API_CONTRACTS.md)."""

    event_id: str = Field(default_factory=lambda: str(uuid4()))
    event_type: str
    schema_version: str = "1.0"
    occurred_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    actor_user_id: str | None = None
    family_id: str | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
