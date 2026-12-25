from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Setu API",
    description="API foundation for the Setu family companion.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)


@app.get("/health/live", tags=["health"])
async def liveness() -> dict[str, str]:
    return {"status": "ok", "service": "setu-api"}


@app.get("/health/ready", tags=["health"])
async def readiness() -> dict[str, str]:
    # Database and queue readiness checks will be added with their adapters.
    return {"status": "ready", "service": "setu-api"}
