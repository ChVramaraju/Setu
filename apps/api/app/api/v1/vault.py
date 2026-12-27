from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.logging import get_logger
from app.domain.storyworld import initial_story_steps
from app.repositories.base import clamp_limit, parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    CreateMemoryRequest,
    CreateStoryRequest,
    UpdateMemoryRequest,
    UpdateStoryRequest,
)

router = APIRouter(tags=["vault"])
logger = get_logger("vault")

_MEMORY_COLS = (
    "id,family_id,title,category,creator_name,original_language,original_text,"
    "translated_text,visibility,favorite,tags,memory_year,created_at"
)
_STORY_COLS = (
    "id,family_id,title,narrator_name,original_language,original_transcript,"
    "english_translation,consent_recorded,storyboard_approved,overall_status,"
    "visibility,created_at"
)


@router.get("/families/{family_id}/memories")
async def list_memories(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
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
        rest_select=_MEMORY_COLS,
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
    clean_tags = [t.strip()[:48] for t in payload.tags if t.strip()][:20]
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "memories",
        sql=(
            "INSERT INTO public.memories ("
            "family_id, owner_user_id, title, category, creator_name, original_language, "
            "original_text, translated_text, visibility, tags) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10) "
            "RETURNING id, family_id, title, category, creator_name, original_language, "
            "original_text, translated_text, visibility, favorite, tags, memory_year, created_at"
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
            clean_tags,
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
            "tags": clean_tags,
        },
        rest_select=_MEMORY_COLS,
    )


@router.patch("/families/{family_id}/memories/{memory_id}")
async def update_memory(
    family_id: str,
    memory_id: str,
    payload: UpdateMemoryRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    mid = str(parse_uuid(memory_id, field_name="memory_id"))
    clean_tags = (
        [t.strip()[:48] for t in payload.tags if t.strip()][:20]
        if payload.tags is not None
        else None
    )
    rest_body: dict[str, object] = {}
    if payload.title is not None:
        rest_body["title"] = payload.title
    if payload.translated_text is not None:
        rest_body["translated_text"] = payload.translated_text
    if payload.visibility is not None:
        rest_body["visibility"] = payload.visibility
    if payload.favorite is not None:
        rest_body["favorite"] = payload.favorite
    if clean_tags is not None:
        rest_body["tags"] = clean_tags
    gw = DataGateway(settings)
    if not rest_body:
        rows = await gw.select_rows(
            user,
            "memories",
            sql=(
                "SELECT id, family_id, title, category, creator_name, original_language, "
                "original_text, translated_text, visibility, favorite, tags, memory_year, "
                "created_at FROM public.memories WHERE family_id = $1::uuid AND id = $2::uuid"
            ),
            sql_params=(fid, mid),
            rest_params={"family_id": f"eq.{fid}", "id": f"eq.{mid}"},
            rest_select=_MEMORY_COLS,
        )
        if not rows:
            raise ApiAppError(code="NOT_FOUND", message="Memory not found.", status_code=404)
        return rows[0]

    updated = await gw.update_rows(
        user,
        "memories",
        sql=(
            "UPDATE public.memories SET title = COALESCE($3, title), "
            "translated_text = COALESCE($4, translated_text), "
            "visibility = COALESCE($5, visibility), favorite = COALESCE($6, favorite), "
            "tags = COALESCE($7, tags) WHERE family_id = $1::uuid AND id = $2::uuid "
            "RETURNING id, family_id, title, category, creator_name, original_language, "
            "original_text, translated_text, visibility, favorite, tags, memory_year, created_at"
        ),
        sql_params=(
            fid,
            mid,
            payload.title,
            payload.translated_text,
            payload.visibility,
            payload.favorite,
            clean_tags,
        ),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{mid}"},
        rest_body=rest_body,
        rest_select=_MEMORY_COLS,
    )
    if updated is None:
        raise ApiAppError(
            code="NOT_FOUND", message="Memory not found or unauthorized.", status_code=404
        )
    return updated


@router.delete("/families/{family_id}/memories/{memory_id}")
async def delete_memory(
    family_id: str,
    memory_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    mid = str(parse_uuid(memory_id, field_name="memory_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "memories",
        sql="DELETE FROM public.memories WHERE family_id = $1::uuid AND id = $2::uuid",
        sql_params=(fid, mid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{mid}"},
    )
    if not deleted:
        raise ApiAppError(
            code="NOT_FOUND", message="Memory not found or unauthorized.", status_code=404
        )
    return {"deleted": True, "id": mid}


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
            "ORDER BY created_at DESC LIMIT 50"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "50"},
        rest_select=_STORY_COLS,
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
            "RETURNING id, family_id, title, narrator_name, original_language, "
            "original_transcript, english_translation, consent_recorded, storyboard_approved, "
            "overall_status, visibility, created_at"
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
        rest_select=_STORY_COLS,
    )
    steps = initial_story_steps(
        has_audio=False,
        has_transcript=bool(payload.original_transcript.strip()),
        has_translation=bool(payload.english_translation and payload.english_translation.strip()),
    )
    story_id = str(row.get("id", ""))
    if story_id and (settings.db_configured or settings.postgrest_configured):
        for step in steps:
            try:
                await gw.insert_row(
                    user,
                    "story_processing_jobs",
                    sql=(
                        "INSERT INTO public.story_processing_jobs "
                        "(story_id, family_id, step_key, status) "
                        "VALUES ($1::uuid, $2::uuid, $3, $4) "
                        "ON CONFLICT (story_id, step_key) DO NOTHING"
                    ),
                    sql_params=(story_id, fid, str(step["step_key"]), str(step["status"])),
                    rest_body={
                        "story_id": story_id,
                        "family_id": fid,
                        "step_key": str(step["step_key"]),
                        "status": str(step["status"]),
                    },
                    rest_select="id",
                )
            except Exception as exc:
                logger.warning(
                    "story_processing_jobs insert skipped",
                    extra={
                        "context": {
                            "storyId": story_id,
                            "stepKey": str(step["step_key"]),
                            "errorType": type(exc).__name__,
                        }
                    },
                )
                break
    row["steps"] = steps
    return row


@router.patch("/families/{family_id}/stories/{story_id}")
async def update_story(
    family_id: str,
    story_id: str,
    payload: UpdateStoryRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    sid = str(parse_uuid(story_id, field_name="story_id"))
    rest_body: dict[str, object] = {}
    if payload.title is not None:
        rest_body["title"] = payload.title
    if payload.english_translation is not None:
        rest_body["english_translation"] = payload.english_translation
    if payload.storyboard_approved is not None:
        rest_body["storyboard_approved"] = payload.storyboard_approved
    if payload.visibility is not None:
        rest_body["visibility"] = payload.visibility
    gw = DataGateway(settings)
    if not rest_body:
        rows = await gw.select_rows(
            user,
            "stories",
            sql=(
                "SELECT id, family_id, title, narrator_name, original_language, "
                "original_transcript, english_translation, consent_recorded, storyboard_approved, "
                "overall_status, visibility, created_at FROM public.stories "
                "WHERE family_id = $1::uuid AND id = $2::uuid"
            ),
            sql_params=(fid, sid),
            rest_params={"family_id": f"eq.{fid}", "id": f"eq.{sid}"},
            rest_select=_STORY_COLS,
        )
        if not rows:
            raise ApiAppError(code="NOT_FOUND", message="Story not found.", status_code=404)
        return rows[0]

    updated = await gw.update_rows(
        user,
        "stories",
        sql=(
            "UPDATE public.stories SET title = COALESCE($3, title), "
            "english_translation = COALESCE($4, english_translation), "
            "storyboard_approved = COALESCE($5, storyboard_approved), "
            "visibility = COALESCE($6, visibility) "
            "WHERE family_id = $1::uuid AND id = $2::uuid "
            "RETURNING id, family_id, title, narrator_name, original_language, "
            "original_transcript, english_translation, consent_recorded, storyboard_approved, "
            "overall_status, visibility, created_at"
        ),
        sql_params=(
            fid,
            sid,
            payload.title,
            payload.english_translation,
            payload.storyboard_approved,
            payload.visibility,
        ),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{sid}"},
        rest_body=rest_body,
        rest_select=_STORY_COLS,
    )
    if updated is None:
        raise ApiAppError(
            code="NOT_FOUND", message="Story not found or unauthorized.", status_code=404
        )
    return updated


@router.delete("/families/{family_id}/stories/{story_id}")
async def delete_story(
    family_id: str,
    story_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    sid = str(parse_uuid(story_id, field_name="story_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "stories",
        sql="DELETE FROM public.stories WHERE family_id = $1::uuid AND id = $2::uuid",
        sql_params=(fid, sid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{sid}"},
    )
    if not deleted:
        raise ApiAppError(
            code="NOT_FOUND", message="Story not found or unauthorized.", status_code=404
        )
    return {"deleted": True, "id": sid}


@router.get("/stories/{story_id}/jobs")
async def get_story_jobs(
    story_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    sid = str(parse_uuid(story_id, field_name="story_id"))
    gw = DataGateway(settings)
    # Prove caller can access parent story before returning step status (no fabricated 200).
    stories = await gw.select_rows(
        user,
        "stories",
        sql=(
            "SELECT id, original_transcript, english_translation, consent_recorded "
            "FROM public.stories WHERE id = $1::uuid"
        ),
        sql_params=(sid,),
        rest_params={"id": f"eq.{sid}"},
        rest_select="id,original_transcript,english_translation,consent_recorded",
    )
    if not stories:
        raise ApiAppError(code="NOT_FOUND", message="Story not found.", status_code=404)

    story = stories[0]
    steps = await gw.select_rows(
        user,
        "story_processing_jobs",
        sql=(
            "SELECT step_key, status, provider, error_code, updated_at "
            "FROM public.story_processing_jobs WHERE story_id = $1::uuid ORDER BY created_at ASC"
        ),
        sql_params=(sid,),
        rest_params={"story_id": f"eq.{sid}", "order": "created_at.asc"},
        rest_select="step_key,status,provider,error_code,updated_at",
    )
    if not steps:
        steps = initial_story_steps(
            has_audio=False,
            has_transcript=bool(str(story.get("original_transcript") or "").strip()),
            has_translation=bool(str(story.get("english_translation") or "").strip()),
        )
    return {
        "storyId": sid,
        "consentVerified": bool(story.get("consent_recorded")),
        "steps": steps,
        "adapter": gw.active_mode,
    }
