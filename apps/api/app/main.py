import time
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.db import db_pool
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging, get_logger
from app.repositories.supabase_rest import close_shared_rest_client

logger = get_logger("http")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.log_level)
    await db_pool.connect(settings)
    try:
        yield
    finally:
        await close_shared_rest_client()
        await db_pool.close()


settings = get_settings()

app = FastAPI(
    title="Setu API",
    description="Modular, RLS-enforced API foundation for the Setu family companion.",
    version="0.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID", "Idempotency-Key"],
)


@app.middleware("http")
async def attach_request_id_and_log(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    request.state.request_id = req_id
    started = time.perf_counter()
    response: Response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
    response.headers["X-Request-ID"] = req_id
    logger.info(
        "request completed",
        extra={
            "context": {
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "durationMs": elapsed_ms,
                "requestId": req_id,
            }
        },
    )
    return response


register_exception_handlers(app)
app.include_router(api_v1_router, prefix=settings.api_v1_prefix)


@app.get("/health/live", tags=["health"])
async def liveness() -> dict[str, str]:
    return {"status": "ok", "service": "setu-api"}


@app.get("/health/ready", tags=["health"])
async def readiness() -> JSONResponse:
    cfg = get_settings()
    db_ok = await db_pool.ping() if db_pool.is_connected else False
    data_backend_ready = (cfg.db_configured and db_ok) or cfg.postgrest_configured
    is_ready = data_backend_ready and (not cfg.db_configured or db_ok)
    status_label = "ready" if is_ready else "degraded"
    body = {
        "status": status_label,
        "service": "setu-api",
        "databaseConfigured": cfg.db_configured,
        "databaseConnected": db_ok,
        "ormReady": db_pool.orm_ready,
        "postgrestConfigured": cfg.postgrest_configured,
        "authConfigured": cfg.auth_configured,
        "sarvamConfigured": cfg.sarvam_configured,
        "storageSigningConfigured": cfg.storage_signing_configured,
    }
    return JSONResponse(status_code=200 if status_label == "ready" else 503, content=body)
