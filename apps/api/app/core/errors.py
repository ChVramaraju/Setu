from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiAppError(Exception):
    """Structured domain/application error aligned with ApiErrorEnvelope."""

    def __init__(
        self,
        *,
        code: str,
        message: str,
        status_code: int = 400,
        retryable: bool = False,
        details: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.retryable = retryable
        self.details = details


def error_response(
    *,
    code: str,
    message: str,
    status_code: int,
    retryable: bool = False,
    details: dict[str, str] | None = None,
    request_id: str | None = None,
) -> JSONResponse:
    envelope: dict[str, Any] = {
        "code": code,
        "message": message,
        "status": status_code,
        "retryable": retryable,
    }
    if details:
        envelope["details"] = details
    if request_id:
        envelope["requestId"] = request_id
    return JSONResponse(status_code=status_code, content=envelope)


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiAppError)
    async def handle_api_error(request: Request, exc: ApiAppError) -> JSONResponse:
        req_id = getattr(request.state, "request_id", None)
        return error_response(
            code=exc.code,
            message=exc.message,
            status_code=exc.status_code,
            retryable=exc.retryable,
            details=exc.details,
            request_id=req_id,
        )

    @app.exception_handler(HTTPException)
    async def handle_http_exception(request: Request, exc: HTTPException) -> JSONResponse:
        req_id = getattr(request.state, "request_id", None)
        return error_response(
            code=f"HTTP_{exc.status_code}",
            message=str(exc.detail),
            status_code=exc.status_code,
            retryable=exc.status_code >= 500 or exc.status_code == 429,
            request_id=req_id,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        req_id = getattr(request.state, "request_id", None)
        field_errors = {
            ".".join(str(p) for p in err.get("loc", [])): err.get("msg", "Invalid value")
            for err in exc.errors()
        }
        return error_response(
            code="VALIDATION_ERROR",
            message="One or more request fields failed validation.",
            status_code=422,
            retryable=False,
            details=field_errors,
            request_id=req_id,
        )
