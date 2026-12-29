from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from app.core.errors import ApiAppError


def parse_uuid(raw: str, *, field_name: str = "id") -> UUID:
    try:
        return UUID(raw)
    except ValueError as exc:
        raise ApiAppError(
            code="INVALID_UUID",
            message=f"Parameter '{field_name}' must be a valid UUID.",
            status_code=400,
        ) from exc


def serialize_row(row: Any) -> dict[str, Any]:
    """Convert asyncpg Record / mapping values into JSON-safe Python primitives."""
    out: dict[str, Any] = {}
    for k, v in dict(row).items():
        if isinstance(v, UUID):
            out[k] = str(v)
        elif isinstance(v, (datetime, date)):
            out[k] = v.isoformat()
        elif isinstance(v, Decimal):
            out[k] = float(v)
        else:
            out[k] = v
    return out


def clamp_limit(limit: int, *, default: int = 25, maximum: int = 100) -> int:
    if limit <= 0:
        return default
    return min(limit, maximum)
