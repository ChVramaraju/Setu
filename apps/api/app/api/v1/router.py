from fastapi import APIRouter

from app.api.v1 import (
    assistant,
    care,
    documents,
    extended,
    families,
    me,
    notifications,
    safety,
    vault,
)

api_v1_router = APIRouter()
api_v1_router.include_router(me.router)
api_v1_router.include_router(families.router)
api_v1_router.include_router(care.router)
api_v1_router.include_router(assistant.router)
api_v1_router.include_router(vault.router)
api_v1_router.include_router(safety.router)
api_v1_router.include_router(documents.router)
api_v1_router.include_router(notifications.router)
api_v1_router.include_router(extended.router)
