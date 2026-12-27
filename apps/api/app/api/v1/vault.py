from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.domain.storyworld import initial_story_steps
from app.repositories.base import clamp_limit, parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import CreateMemoryRequest, CreateStoryRequest

router = APIRouter(tags=["vault"])


@router.get("/families/{family_id}/memories")
async def list_memories(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    limit: int = 50,
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    cap = clamp_limit(limit)
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "memories",
        sql=(
            "SELECT id, family_id, title, category, creator_name, original_language, "
            "original_text, translated_text, visibility, favorite, tags, memory_year, created_at "
            "FROM public.memories WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT $2"
        ),
        sql_params=(fid, cap),
        rest_params={
            "family_id": f"eq.{fid}",
            "order": "created_at.desc",
            "limit": str(cap),
        },
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/memories", status_code=201)
async def create_memory(
    family_id: str,
    payload: CreateMemoryRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "memories",
        sql=(
            "INSERT INTO public.memories ("
            "family_id, owner_user_id, title, category, creator_name, original_language, "
            "original_text, translated_text, visibility, tags) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10) "
            "RETURNING id, family_id, title, category, visibility, created_at"
        ),
        sql_params=(
            fid,
            user.user_id,
            payload.title,
            payload.category,
            payload.creator_name,
            payload.original_language,
            payload.original_text,
            payload.translated_text,
            payload.visibility,
            payload.tags,
        ),
        rest_body={
            "family_id": fid,
            "owner_user_id": user.user_id,
            "title": payload.title,
            "category": payload.category,
            "creator_name": payload.creator_name,
            "original_language": payload.original_language,
            "original_text": payload.original_text,
            "translated_text": payload.translated_text,
            "visibility": payload.visibility,
            "tags": payload.tags,
        },
    )


@router.get("/families/{family_id}/stories")
async def list_stories(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "stories",
        sql=(
            "SELECT id, family_id, title, narrator_name, original_language, original_transcript, "
            "english_translation, consent_recorded, storyboard_approved, overall_status, "
            "visibility, created_at FROM public.stories WHERE family_id = $1::uuid "
            "ORDER BY created_at DESC"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc"},
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/stories", status_code=201)
async def create_story(
    family_id: str,
    payload: CreateStoryRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    row = await gw.insert_row(
        user,
        "stories",
        sql=(
            "INSERT INTO public.stories ("
            "family_id, owner_user_id, title, narrator_name, original_language, "
            "original_transcript, english_translation, consent_recorded, visibility) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9) "
            "RETURNING id, family_id, title, consent_recorded, overall_status, created_at"
        ),
        sql_params=(
            fid,
            user.user_id,
            payload.title,
            payload.narrator_name,
            payload.original_language,
            payload.original_transcript,
            payload.english_translation,
            payload.consent_recorded,
            payload.visibility,
        ),
        rest_body={
            "family_id": fid,
            "owner_user_id": user.user_id,
            "title": payload.title,
            "narrator_name": payload.narrator_name,
            "original_language": payload.original_language,
            "original_transcript": payload.original_transcript,
            "english_translation": payload.english_translation,
            "consent_recorded": True,
            "visibility": payload.visibility,
        },
    )
    row["steps"] = initial_story_steps(
        has_audio=False,
        has_transcript=bool(payload.original_transcript.strip()),
        has_translation=bool(payload.english_translation and payload.english_translation.strip()),
    )
    return row


@router.get("/stories/{story_id}/jobs")
async def get_story_jobs(
    story_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    sid = str(parse_uuid(story_id, field_name="story_id"))
    gw = DataGateway(settings)
    steps = await gw.select_rows(
        user,
        "story_processing_jobs",
        sql=(
            "SELECT step_key, status, provider, error_code, updated_at "
            "FROM public.story_processing_jobs WHERE story_id = $1::uuid ORDER BY created_at ASC"
        ),
        sql_params=(sid,),
        rest_params={"story_id": f"eq.{sid}", "order": "created_at.asc"},
    )
    if not steps:
        steps = initial_story_steps(has_audio=False, has_transcript=True, has_translation=False)
    return {"storyId": sid, "steps": steps, "adapter": gw.active_mode}
