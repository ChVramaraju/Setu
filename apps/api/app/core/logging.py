import json
import logging
import re
from datetime import UTC, datetime
from typing import Any

# Redact credential-like keys and bearer/token substrings before anything hits logs.
_SENSITIVE_KEYS: frozenset[str] = frozenset(
    {
        "password",
        "otp",
        "pin",
        "cvv",
        "token",
        "access_token",
        "refresh_token",
        "authorization",
        "api_key",
        "apikey",
        "api-subscription-key",
        "secret",
        "client_secret",
        "database_url",
        "raw_audio",
    }
)
_BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9._\-]+", re.IGNORECASE)
_SECRET_PREFIX_RE = re.compile(r"(sb_secret_|sk-|ghp_|AIza)[A-Za-z0-9_\-]+")


def sanitize_value(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            k: "[REDACTED]" if k.lower() in _SENSITIVE_KEYS else sanitize_value(v)
            for k, v in value.items()
        }
    if isinstance(value, list):
        return [sanitize_value(item) for item in value]
    if isinstance(value, str):
        masked = _BEARER_RE.sub(r"\1[REDACTED]", value)
        return _SECRET_PREFIX_RE.sub("[REDACTED]", masked)
    return value


class JsonLogFormatter(logging.Formatter):
    """Structured JSON log formatter with mandatory secret/PII redaction."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": sanitize_value(record.getMessage()),
        }
        extra = getattr(record, "context", None)
        if isinstance(extra, dict):
            payload["context"] = sanitize_value(extra)
        if record.exc_info:
            payload["errorType"] = record.exc_info[0].__name__ if record.exc_info[0] else "Error"
        return json.dumps(payload, default=str)


def configure_logging(level: str = "INFO") -> None:
    root = logging.getLogger("setu")
    if root.handlers:
        return
    handler = logging.StreamHandler()
    handler.setFormatter(JsonLogFormatter())
    root.addHandler(handler)
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    root.propagate = False


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(f"setu.{name}")
