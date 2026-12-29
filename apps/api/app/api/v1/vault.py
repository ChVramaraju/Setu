import base64
import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, UploadFile
from pydantic import BaseModel, Field

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.logging import get_logger
from app.domain.storyworld import (
    STORYWORLD_PIPELINE_STEPS,
    build_faithful_storyboard_draft,
    initial_story_steps,
)
from app.integrations.jobs import JobDispatcher
from app.integrations.sarvam import BULBUL_MODEL, SarvamProvider
from app.integrations.storage import (
    PrivateStorageAdapter,
    build_private_storage_key,
    is_private_family_object_key,
    validate_upload_metadata,
)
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


class StorageCleanupRetryRequest(BaseModel):
    keys: list[str] = Field(min_length=1, max_length=20)

_ALLOWED_STORY_STEPS = frozenset(k for k, _ in STORYWORLD_PIPELINE_STEPS)
_MANUAL_STORY_STEPS = frozenset({"audio_received", "final_published"})
_NARRATION_BUCKET = "setu-storyworld"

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
    if items and (settings.db_configured or settings.postgrest_configured):
        try:
            assets = await gw.select_rows(
                user,
                "memory_assets",
                sql=(
                    "SELECT id, memory_id, asset_kind, mime_type, created_at "
                    "FROM public.memory_assets "
                    "WHERE family_id = $1::uuid AND asset_kind = 'audio' "
                    "ORDER BY created_at DESC LIMIT 200"
                ),
                sql_params=(fid,),
                rest_params={
                    "family_id": f"eq.{fid}",
                    "asset_kind": "eq.audio",
                    "order": "created_at.desc",
                    "limit": "200",
                },
                rest_select="id,memory_id,asset_kind,mime_type,created_at",
            )
            audio_by_mem: dict[str, dict[str, object]] = {}
            for asset in assets:
                mid_key = str(asset.get("memory_id", ""))
                if mid_key and mid_key not in audio_by_mem:
                    audio_by_mem[mid_key] = asset
            for item in items:
                hit = audio_by_mem.get(str(item.get("id", "")))
                if hit:
                    item["has_audio"] = True
                    item["audio_asset_id"] = str(hit.get("id", ""))
                    item["audio_mime_type"] = str(hit.get("mime_type", "audio/webm"))
        except Exception as exc:
            logger.warning(
                "memory audio enrichment skipped",
                extra={"context": {"errorType": type(exc).__name__}},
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


@router.post("/families/{family_id}/memories/{memory_id}/audio", status_code=201)
async def upload_memory_audio(
    family_id: str,
    memory_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File()],
) -> dict[str, object]:
    """Upload a memory audio clip directly to private `setu-memories` under caller JWT & RLS."""
    fid = str(parse_uuid(family_id, field_name="family_id"))
    mid = str(parse_uuid(memory_id, field_name="memory_id"))
    raw_bytes = await file.read(settings.storage_max_upload_bytes + 1)
    file_name = (file.filename or "memory-voice.webm")[:255]
    mime = (file.content_type or "audio/webm").split(";")[0].strip().lower()
    if mime == "application/octet-stream" and file_name.lower().endswith(".webm"):
        mime = "audio/webm"
    validate_upload_metadata(
        bucket="setu-memories",
        mime_type=mime,
        size_bytes=len(raw_bytes),
        max_bytes=settings.storage_max_upload_bytes,
    )
    gw = DataGateway(settings)
    owned = await gw.select_rows(
        user,
        "memories",
        sql=(
            "SELECT id, family_id, owner_user_id FROM public.memories "
            "WHERE family_id = $1::uuid AND id = $2::uuid AND owner_user_id = $3::uuid"
        ),
        sql_params=(fid, mid, user.user_id),
        rest_params={
            "family_id": f"eq.{fid}",
            "id": f"eq.{mid}",
            "owner_user_id": f"eq.{user.user_id}",
        },
        rest_select="id,family_id,owner_user_id",
    )
    if not owned:
        raise ApiAppError(
            code="NOT_FOUND", message="Memory not found or unauthorized.", status_code=404
        )
    if not (settings.postgrest_configured and user.raw_token):
        raise ApiAppError(
            code="STORAGE_NOT_CONFIGURED",
            message="Supabase Storage URL and publishable key are required.",
            status_code=503,
        )
    storage_key = build_private_storage_key(
        scope_id=fid,
        owner_user_id=user.user_id,
        file_name=file_name,
        object_id=str(uuid.uuid4()),
    )
    storage = PrivateStorageAdapter(settings)
    await storage.upload_object_as_user(
        "setu-memories",
        storage_key,
        raw_bytes,
        mime_type=mime,
        user_jwt=user.raw_token,
    )
    try:
        asset_row = await gw.insert_row(
            user,
            "memory_assets",
            sql=(
                "INSERT INTO public.memory_assets ("
                "memory_id, family_id, owner_user_id, asset_kind, storage_bucket, "
                "storage_key, mime_type, size_bytes) "
                "VALUES ($1::uuid, $2::uuid, $3::uuid, 'audio', 'setu-memories', $4, $5, $6) "
                "RETURNING id, memory_id, family_id, owner_user_id, asset_kind, storage_bucket, "
                "storage_key, mime_type, size_bytes, created_at"
            ),
            sql_params=(mid, fid, user.user_id, storage_key, mime, len(raw_bytes)),
            rest_body={
                "memory_id": mid,
                "family_id": fid,
                "owner_user_id": user.user_id,
                "asset_kind": "audio",
                "storage_bucket": "setu-memories",
                "storage_key": storage_key,
                "mime_type": mime,
                "size_bytes": len(raw_bytes),
            },
            rest_select=(
                "id,memory_id,family_id,owner_user_id,asset_kind,storage_bucket,"
                "storage_key,mime_type,size_bytes,created_at"
            ),
        )
    except Exception:
        # Avoid orphaned storage object if metadata insert fails.
        try:
            await storage.delete_object_as_user(
                "setu-memories", storage_key, user_jwt=user.raw_token
            )
        except Exception:
            pass
        raise
    signed_url = await storage.create_signed_download_url_as_user(
        "setu-memories", storage_key, user_jwt=user.raw_token, expires_in_seconds=600
    )
    return {
        "asset": asset_row,
        "signedUrl": signed_url,
        "mimeType": mime,
        "bucket": "setu-memories",
        "expiresInSeconds": 600 if signed_url else None,
    }


@router.get("/families/{family_id}/memories/{memory_id}/audio-url")
async def get_memory_audio_url(
    family_id: str,
    memory_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Mint a short-lived signed playback URL for an authorized memory audio clip."""
    fid = str(parse_uuid(family_id, field_name="family_id"))
    mid = str(parse_uuid(memory_id, field_name="memory_id"))
    gw = DataGateway(settings)
    assets = await gw.select_rows(
        user,
        "memory_assets",
        sql=(
            "SELECT id, storage_bucket, storage_key, mime_type "
            "FROM public.memory_assets "
            "WHERE family_id = $1::uuid AND memory_id = $2::uuid AND asset_kind = 'audio' "
            "ORDER BY created_at DESC LIMIT 1"
        ),
        sql_params=(fid, mid),
        rest_params={
            "family_id": f"eq.{fid}",
            "memory_id": f"eq.{mid}",
            "asset_kind": "eq.audio",
            "order": "created_at.desc",
            "limit": "1",
        },
        rest_select="id,storage_bucket,storage_key,mime_type",
    )
    if not assets:
        raise ApiAppError(
            code="NOT_FOUND",
            message="No audio attached to this memory.",
            status_code=404,
        )
    asset = assets[0]
    bucket = str(asset.get("storage_bucket") or "setu-memories")
    key = str(asset.get("storage_key") or "")
    mime_type = str(asset.get("mime_type") or "audio/webm")
    if not (settings.postgrest_configured and user.raw_token):
        raise ApiAppError(
            code="STORAGE_NOT_CONFIGURED",
            message="Supabase Storage is not configured.",
            status_code=503,
        )
    storage = PrivateStorageAdapter(settings)
    signed_url = await storage.create_signed_download_url_as_user(
        bucket, key, user_jwt=user.raw_token, expires_in_seconds=600
    )
    if not signed_url:
        raise ApiAppError(
            code="AUDIO_UNAVAILABLE",
            message="Could not generate a playback URL for this memory audio.",
            status_code=404,
        )
    return {
        "assetId": str(asset.get("id", "")),
        "signedUrl": signed_url,
        "mimeType": mime_type,
        "bucket": bucket,
        "expiresInSeconds": 600,
    }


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
    # Capture owner-scoped storage keys before ON DELETE CASCADE removes memory_assets.
    assets = await gw.select_rows(
        user,
        "memory_assets",
        sql=(
            "SELECT storage_bucket, storage_key FROM public.memory_assets "
            "WHERE family_id = $1::uuid AND memory_id = $2::uuid AND owner_user_id = $3::uuid"
        ),
        sql_params=(fid, mid, user.user_id),
        rest_params={
            "family_id": f"eq.{fid}",
            "memory_id": f"eq.{mid}",
            "owner_user_id": f"eq.{user.user_id}",
        },
        rest_select="storage_bucket,storage_key",
    )
    keys_to_clean = [
        str(a["storage_key"])
        for a in assets
        if isinstance(a.get("storage_key"), str)
        and is_private_family_object_key(
            str(a["storage_key"]), family_id=fid, owner_user_id=user.user_id
        )
    ]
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
    storage_cleanup: dict[str, object] = {"status": "none", "deletedKeys": [], "failedKeys": []}
    if keys_to_clean and settings.postgrest_configured and user.raw_token:
        storage_cleanup = await PrivateStorageAdapter(settings).delete_objects_as_user(
            "setu-memories", keys_to_clean, user_jwt=user.raw_token
        )
    return {"deleted": True, "id": mid, "storageCleanup": storage_cleanup}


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
    if items and (settings.db_configured or settings.postgrest_configured):
        try:
            all_scenes = await gw.select_rows(
                user,
                "story_scenes",
                sql=(
                    "SELECT id, story_id, scene_order, title, caption, image_storage_key, "
                    "narration_audio_key, ai_labelled, approved, created_at "
                    "FROM public.story_scenes ORDER BY scene_order ASC LIMIT 200"
                ),
                rest_params={"order": "scene_order.asc", "limit": "200"},
                rest_select=(
                    "id,story_id,scene_order,title,caption,image_storage_key,"
                    "narration_audio_key,ai_labelled,approved,created_at"
                ),
            )
            scenes_by_story: dict[str, list[dict[str, object]]] = {}
            for sc in all_scenes:
                scenes_by_story.setdefault(str(sc.get("story_id", "")), []).append(sc)
            all_jobs = await gw.select_rows(
                user,
                "story_processing_jobs",
                sql=(
                    "SELECT story_id, step_key, status, provider, error_code, updated_at "
                    "FROM public.story_processing_jobs ORDER BY created_at ASC LIMIT 400"
                ),
                rest_params={"order": "created_at.asc", "limit": "400"},
                rest_select="story_id,step_key,status,provider,error_code,updated_at",
            )
            jobs_by_story: dict[str, list[dict[str, object]]] = {}
            for jb in all_jobs:
                jobs_by_story.setdefault(str(jb.get("story_id", "")), []).append(jb)
            for item in items:
                sid = str(item.get("id", ""))
                item["scenes"] = scenes_by_story.get(sid, [])
                item["steps"] = jobs_by_story.get(sid, [])
        except Exception as exc:
            logger.warning(
                "story enrichment skipped",
                extra={"context": {"errorType": type(exc).__name__}},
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
    """Delete a story first under RLS, then clean up its private Storage objects."""
    fid = str(parse_uuid(family_id, field_name="family_id"))
    sid = str(parse_uuid(story_id, field_name="story_id"))
    gw = DataGateway(settings)

    # 1. Collect candidate private storage keys strictly from the target story BEFORE deleting DB.
    stories = await gw.select_rows(
        user,
        "stories",
        sql=(
            "SELECT id, family_id, owner_user_id, original_audio_key "
            "FROM public.stories WHERE family_id = $1::uuid AND id = $2::uuid"
        ),
        sql_params=(fid, sid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{sid}"},
        rest_select="id,family_id,owner_user_id,original_audio_key",
    )
    if not stories:
        raise ApiAppError(
            code="NOT_FOUND", message="Story not found or unauthorized.", status_code=404
        )
    scenes = await gw.select_rows(
        user,
        "story_scenes",
        sql=(
            "SELECT id, image_storage_key, narration_audio_key "
            "FROM public.story_scenes WHERE story_id = $1::uuid"
        ),
        sql_params=(sid,),
        rest_params={"story_id": f"eq.{sid}"},
        rest_select="id,image_storage_key,narration_audio_key",
    )
    raw_keys: list[str] = []
    orig_audio = stories[0].get("original_audio_key")
    if isinstance(orig_audio, str):
        raw_keys.append(orig_audio)
    for sc in scenes:
        for field in ("image_storage_key", "narration_audio_key"):
            val = sc.get(field)
            if isinstance(val, str):
                raw_keys.append(val)
    candidate_keys = list(
        dict.fromkeys(k for k in raw_keys if is_private_family_object_key(k, family_id=fid))
    )

    # 2. Commit DB deletion FIRST via caller JWT & RLS. Never delete storage if DB delete fails.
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

    # 3. Clean up only the deleted story's private objects via caller-JWT Storage RLS.
    storage = PrivateStorageAdapter(settings)
    cleanup = await storage.delete_objects_as_user(
        _NARRATION_BUCKET, candidate_keys, user_jwt=user.raw_token
    )
    if cleanup["status"] == "partial_failure":
        logger.warning(
            "story storage cleanup partial failure",
            extra={
                "context": {
                    "storyId": sid,
                    "deletedCount": len(cleanup["deletedKeys"]),
                    "missingCount": len(cleanup["missingKeys"]),
                    "failedCount": len(cleanup["failedKeys"]),
                }
            },
        )
    else:
        logger.info(
            "story deleted",
            extra={
                "context": {
                    "storyId": sid,
                    "deletedCount": len(cleanup["deletedKeys"]),
                    "missingCount": len(cleanup["missingKeys"]),
                }
            },
        )
    return {"deleted": True, "id": sid, "storageCleanup": cleanup}


@router.post("/families/{family_id}/storage/cleanup-retry")
async def retry_story_storage_cleanup(
    family_id: str,
    payload: StorageCleanupRetryRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Idempotently retry cleanup of caller-owned unreferenced story storage objects."""
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)

    # Confirm active family membership under RLS.
    fams = await gw.select_rows(
        user,
        "families",
        sql="SELECT id FROM public.families WHERE id = $1::uuid",
        sql_params=(fid,),
        rest_params={"id": f"eq.{fid}"},
        rest_select="id",
    )
    if not fams:
        raise ApiAppError(code="NOT_FOUND", message="Family not found.", status_code=404)

    # Enforce strict caller-owned prefix (`<family_id>/<auth.uid()>/...`).
    clean_keys: list[str] = []
    for key in payload.keys:
        if not is_private_family_object_key(key, family_id=fid, owner_user_id=user.user_id):
            raise ApiAppError(
                code="INVALID_STORAGE_KEY",
                message="Cleanup key must belong to your own path inside this family.",
                status_code=400,
            )
        clean_keys.append(key)

    # Refuse to delete ANY object still referenced by an active story or scene in this family.
    active_stories = await gw.select_rows(
        user,
        "stories",
        sql="SELECT id, original_audio_key FROM public.stories WHERE family_id = $1::uuid",
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}"},
        rest_select="id,original_audio_key",
    )
    referenced: set[str] = {
        str(st["original_audio_key"]) for st in active_stories if st.get("original_audio_key")
    }
    if active_stories:
        active_scenes = await gw.select_rows(
            user,
            "story_scenes",
            sql=(
                "SELECT story_id, image_storage_key, narration_audio_key "
                "FROM public.story_scenes"
            ),
            rest_params={"limit": "500"},
            rest_select="story_id,image_storage_key,narration_audio_key",
        )
        for sc in active_scenes:
            for field in ("image_storage_key", "narration_audio_key"):
                val = sc.get(field)
                if isinstance(val, str) and val:
                    referenced.add(val)

    skipped_referenced = [k for k in dict.fromkeys(clean_keys) if k in referenced]
    safe_to_delete = [k for k in dict.fromkeys(clean_keys) if k not in referenced]

    storage = PrivateStorageAdapter(settings)
    cleanup = await storage.delete_objects_as_user(
        _NARRATION_BUCKET, safe_to_delete, user_jwt=user.raw_token
    )
    return {
        "familyId": fid,
        "skippedReferencedKeys": skipped_referenced,
        **cleanup,
    }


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


@router.post("/families/{family_id}/stories/{story_id}/process")
async def process_story_pipeline(
    family_id: str,
    story_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Run the honest StoryWorld 7-step pipeline (motion-illustrated fallback, NOT video gen)."""
    fid = str(parse_uuid(family_id, field_name="family_id"))
    sid = str(parse_uuid(story_id, field_name="story_id"))
    gw = DataGateway(settings)
    rows = await gw.select_rows(
        user,
        "stories",
        sql=(
            "SELECT id, family_id, title, narrator_name, original_language, "
            "original_transcript, english_translation, consent_recorded "
            "FROM public.stories WHERE family_id = $1::uuid AND id = $2::uuid"
        ),
        sql_params=(fid, sid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{sid}"},
        rest_select=(
            "id,family_id,title,narrator_name,original_language,"
            "original_transcript,english_translation,consent_recorded"
        ),
    )
    if not rows:
        raise ApiAppError(code="NOT_FOUND", message="Story not found.", status_code=404)
    story = rows[0]
    if not story.get("consent_recorded"):
        raise ApiAppError(
            code="CONSENT_REQUIRED",
            message="Explicit narrator consent is required before processing a story.",
            status_code=403,
        )

    original_lang = str(story.get("original_language") or "en-IN")
    transcript = str(story.get("original_transcript") or "")
    translation = str(story.get("english_translation") or "").strip()

    dispatcher = JobDispatcher(settings)
    job_info = await dispatcher.enqueue(
        "story_processing",
        {
            "storyId": sid,
            "familyId": fid,
            "title": str(story.get("title") or "Family Story"),
            "narratorName": str(story.get("narrator_name") or "Family Elder"),
            "transcript": transcript[:4000],
            "translation": translation[:4000] if translation != transcript else "",
        },
    )
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)

    translated_by_sarvam = False
    needs_translation = not translation or translation == transcript
    if needs_translation and original_lang != "en-IN" and sarvam.configured:
        try:
            tr_out = await sarvam.translate(
                transcript,
                source_language=original_lang,
                target_language="en-IN",
                mode="formal",
                model="mayura:v1",
            )
            new_tr = str(tr_out.get("translatedText") or "").strip()
            if new_tr:
                translation = new_tr
                translated_by_sarvam = True
                await gw.update_rows(
                    user,
                    "stories",
                    sql=(
                        "UPDATE public.stories SET english_translation = $3 "
                        "WHERE family_id = $1::uuid AND id = $2::uuid RETURNING id"
                    ),
                    sql_params=(fid, sid, translation),
                    rest_params={"family_id": f"eq.{fid}", "id": f"eq.{sid}"},
                    rest_body={"english_translation": translation},
                    rest_select="id",
                )
        except Exception as exc:
            logger.warning(
                "mayura story translation fallback",
                extra={"context": {"storyId": sid, "errorType": type(exc).__name__}},
            )

    existing_scenes = await gw.select_rows(
        user,
        "story_scenes",
        sql=(
            "SELECT id, story_id, scene_order, title, caption, image_storage_key, "
            "narration_audio_key, ai_labelled, approved, created_at "
            "FROM public.story_scenes WHERE story_id = $1::uuid ORDER BY scene_order ASC"
        ),
        sql_params=(sid,),
        rest_params={"story_id": f"eq.{sid}", "order": "scene_order.asc"},
        rest_select=(
            "id,story_id,scene_order,title,caption,image_storage_key,"
            "narration_audio_key,ai_labelled,approved,created_at"
        ),
    )

    created_scenes = existing_scenes
    if not existing_scenes:
        drafts = build_faithful_storyboard_draft(
            title=str(story.get("title") or "Family Story"),
            narrator_name=str(story.get("narrator_name") or "Family Elder"),
            original_transcript=transcript,
            english_translation=translation or None,
        )
        created_scenes = []
        for draft in drafts:
            try:
                saved = await gw.insert_row(
                    user,
                    "story_scenes",
                    sql=(
                        "INSERT INTO public.story_scenes ("
                        "story_id, scene_order, title, caption, image_storage_key, ai_labelled, "
                        "approved) VALUES ($1::uuid, $2, $3, $4, $5, $6, false) "
                        "RETURNING id, story_id, scene_order, title, caption, image_storage_key, "
                        "narration_audio_key, ai_labelled, approved, created_at"
                    ),
                    sql_params=(
                        sid,
                        int(str(draft["scene_order"])),
                        str(draft["title"]),
                        str(draft["caption"]),
                        str(draft["image_storage_key"]),
                        bool(draft["ai_labelled"]),
                    ),
                    rest_body={
                        "story_id": sid,
                        "scene_order": int(str(draft["scene_order"])),
                        "title": str(draft["title"]),
                        "caption": str(draft["caption"]),
                        "image_storage_key": str(draft["image_storage_key"]),
                        "ai_labelled": True,
                        "approved": False,
                    },
                    rest_select=(
                        "id,story_id,scene_order,title,caption,image_storage_key,"
                        "narration_audio_key,ai_labelled,approved,created_at"
                    ),
                )
                created_scenes.append(saved)
            except Exception as exc:
                logger.warning(
                    "story_scenes insert skipped",
                    extra={"context": {"storyId": sid, "errorType": type(exc).__name__}},
                )

    step_status_updates = {
        "speech_transcription": ("completed" if transcript.strip() else "awaiting_backend", "text"),
        "language_translation": (
            "completed" if (translated_by_sarvam or bool(translation)) else "awaiting_backend",
            "mayura:v1" if translated_by_sarvam else "user-provided",
        ),
        "story_understanding": (
            "completed" if created_scenes else "awaiting_backend",
            "sarvam-105b" if sarvam.configured else "local-draft",
        ),
        "scene_generation": ("completed" if created_scenes else "pending", "motion-illustrated"),
        "narration_generation": (
            "awaiting_backend",
            "bulbul:v4-flash" if sarvam.configured else "awaiting-key",
        ),
    }
    for step_key, (status_val, provider_val) in step_status_updates.items():
        try:
            await gw.update_rows(
                user,
                "story_processing_jobs",
                sql=(
                    "UPDATE public.story_processing_jobs SET status = $3, provider = $4 "
                    "WHERE story_id = $1::uuid AND step_key = $2 RETURNING id"
                ),
                sql_params=(sid, step_key, status_val, provider_val),
                rest_params={"story_id": f"eq.{sid}", "step_key": f"eq.{step_key}"},
                rest_body={"status": status_val, "provider": provider_val},
                rest_select="id",
            )
        except Exception:
            pass

    updated_steps = await gw.select_rows(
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
    return {
        "storyId": sid,
        "jobMode": job_info.mode,
        "mediaMode": "motion-illustrated-fallback",
        "isGeneratedVideo": False,
        "scenes": created_scenes,
        "steps": updated_steps,
        "translationUpdated": translated_by_sarvam,
    }


async def _set_story_job_state(
    gw: DataGateway,
    user: AuthenticatedUser,
    *,
    story_id: str,
    step_key: str,
    status: str,
    provider: str | None = None,
    error_code: str | None = None,
) -> dict[str, object] | None:
    rest_body: dict[str, object] = {"status": status, "error_code": error_code}
    if provider is not None:
        rest_body["provider"] = provider
        sql = (
            "UPDATE public.story_processing_jobs "
            "SET status = $3, provider = $4, error_code = $5 "
            "WHERE story_id = $1::uuid AND step_key = $2 "
            "RETURNING step_key, status, provider, error_code, updated_at"
        )
        sql_params: tuple[object, ...] = (story_id, step_key, status, provider, error_code)
    else:
        sql = (
            "UPDATE public.story_processing_jobs "
            "SET status = $3, error_code = $4 "
            "WHERE story_id = $1::uuid AND step_key = $2 "
            "RETURNING step_key, status, provider, error_code, updated_at"
        )
        sql_params = (story_id, step_key, status, error_code)
    return await gw.update_rows(
        user,
        "story_processing_jobs",
        sql=sql,
        sql_params=sql_params,
        rest_params={"story_id": f"eq.{story_id}", "step_key": f"eq.{step_key}"},
        rest_body=rest_body,
        rest_select="step_key,status,provider,error_code,updated_at",
    )


@router.get("/stories/{story_id}/narration-audio")
async def get_story_narration_audio(
    story_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Mint a short-lived private signed download URL for persisted Bulbul narration."""
    sid = str(parse_uuid(story_id, field_name="story_id"))
    gw = DataGateway(settings)
    stories = await gw.select_rows(
        user,
        "stories",
        sql=(
            "SELECT id, family_id, visibility, original_language "
            "FROM public.stories WHERE id = $1::uuid"
        ),
        sql_params=(sid,),
        rest_params={"id": f"eq.{sid}"},
        rest_select="id,family_id,visibility,original_language",
    )
    if not stories:
        raise ApiAppError(code="NOT_FOUND", message="Story not found.", status_code=404)
    scenes = await gw.select_rows(
        user,
        "story_scenes",
        sql=(
            "SELECT id, scene_order, narration_audio_key FROM public.story_scenes "
            "WHERE story_id = $1::uuid ORDER BY scene_order ASC"
        ),
        sql_params=(sid,),
        rest_params={"story_id": f"eq.{sid}", "order": "scene_order.asc"},
        rest_select="id,scene_order,narration_audio_key",
    )
    audio_key = next(
        (str(sc["narration_audio_key"]) for sc in scenes if sc.get("narration_audio_key")),
        None,
    )
    if not audio_key:
        raise ApiAppError(
            code="NARRATION_NOT_FOUND",
            message="No persisted narration audio exists for this story yet.",
            status_code=404,
        )
    storage = PrivateStorageAdapter(settings)
    signed_url = await storage.create_signed_download_url_as_user(
        _NARRATION_BUCKET,
        audio_key,
        user_jwt=user.raw_token,
        expires_in_seconds=300,
    )
    if not signed_url:
        raise ApiAppError(
            code="STORAGE_SIGN_FAILED",
            message="Could not generate a signed download URL for the narration audio.",
            status_code=502,
            retryable=True,
        )
    return {
        "storyId": sid,
        "bucket": _NARRATION_BUCKET,
        "storageKey": audio_key,
        "signedUrl": signed_url,
        "mimeType": "audio/wav",
        "provider": BULBUL_MODEL,
        "language": str(stories[0].get("original_language") or "en-IN"),
        "expiresInSeconds": 300,
    }


@router.post("/stories/{story_id}/jobs/{step_key}/retry")
async def retry_story_job_step(
    story_id: str,
    step_key: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Retry a StoryWorld pipeline step by genuinely enqueueing work on Redis."""
    sid = str(parse_uuid(story_id, field_name="story_id"))
    if step_key not in _ALLOWED_STORY_STEPS:
        raise ApiAppError(
            code="INVALID_STEP_KEY",
            message=f"Unknown StoryWorld step key '{step_key}'.",
            status_code=400,
        )
    gw = DataGateway(settings)

    stories = await gw.select_rows(
        user,
        "stories",
        sql=(
            "SELECT id, family_id, title, narrator_name, original_language, "
            "original_transcript, english_translation, consent_recorded "
            "FROM public.stories WHERE id = $1::uuid"
        ),
        sql_params=(sid,),
        rest_params={"id": f"eq.{sid}"},
        rest_select=(
            "id,family_id,title,narrator_name,original_language,"
            "original_transcript,english_translation,consent_recorded"
        ),
    )
    if not stories:
        raise ApiAppError(code="NOT_FOUND", message="Story not found.", status_code=404)
    story = stories[0]
    if not story.get("consent_recorded"):
        raise ApiAppError(
            code="CONSENT_REQUIRED",
            message="Explicit narrator consent is required before retrying story jobs.",
            status_code=403,
        )
    fid = str(story.get("family_id") or "")

    existing_steps = await gw.select_rows(
        user,
        "story_processing_jobs",
        sql=(
            "SELECT step_key, status, provider, error_code, updated_at "
            "FROM public.story_processing_jobs WHERE story_id = $1::uuid AND step_key = $2"
        ),
        sql_params=(sid, step_key),
        rest_params={"story_id": f"eq.{sid}", "step_key": f"eq.{step_key}"},
        rest_select="step_key,status,provider,error_code,updated_at",
    )
    if not existing_steps:
        raise ApiAppError(code="NOT_FOUND", message="Story job step not found.", status_code=404)

    if step_key in _MANUAL_STORY_STEPS:
        updated = await _set_story_job_state(
            gw, user, story_id=sid, step_key=step_key, status="pending", error_code=None
        )
        if updated is None:
            raise ApiAppError(
                code="FORBIDDEN", message="Not authorized to retry this step.", status_code=403
            )
        return {
            "storyId": sid,
            "step": updated,
            "queued": False,
            "jobMode": "manual-step",
            "persisted": False,
        }

    dispatcher = JobDispatcher(settings)

    if step_key != "narration_generation":
        pending = await _set_story_job_state(
            gw, user, story_id=sid, step_key=step_key, status="pending", error_code=None
        )
        if pending is None:
            raise ApiAppError(
                code="FORBIDDEN", message="Not authorized to retry this step.", status_code=403
            )
        job_info = await dispatcher.enqueue(
            "story_processing",
            {
                "storyId": sid,
                "familyId": fid,
                "stepKey": step_key,
                "title": str(story.get("title") or "Family Story"),
                "narratorName": str(story.get("narrator_name") or "Family Elder"),
                "transcript": str(story.get("original_transcript") or "")[:4000],
                "translation": str(story.get("english_translation") or "")[:4000],
            },
        )
        return {
            "storyId": sid,
            "step": pending,
            "queued": job_info.mode == "redis-queue",
            "jobId": job_info.job_id,
            "jobMode": job_info.mode,
            "persisted": False,
        }

    # --- narration_generation: real Redis enqueue -> worker Bulbul TTS -> private Storage ---
    scenes = await gw.select_rows(
        user,
        "story_scenes",
        sql=(
            "SELECT id, scene_order, title, caption FROM public.story_scenes "
            "WHERE story_id = $1::uuid ORDER BY scene_order ASC"
        ),
        sql_params=(sid,),
        rest_params={"story_id": f"eq.{sid}", "order": "scene_order.asc"},
        rest_select="id,scene_order,title,caption",
    )
    if not scenes:
        await _set_story_job_state(
            gw,
            user,
            story_id=sid,
            step_key=step_key,
            status="failed",
            provider=BULBUL_MODEL,
            error_code="NO_SCENES_FOR_NARRATION",
        )
        raise ApiAppError(
            code="NO_SCENES_FOR_NARRATION",
            message="Generate the storyboard scenes before retrying narration generation.",
            status_code=409,
            retryable=False,
        )

    narration_text = str(story.get("original_transcript") or "").strip()[:2400]
    narration_lang = str(story.get("original_language") or "en-IN").strip() or "en-IN"
    if not narration_text:
        await _set_story_job_state(
            gw,
            user,
            story_id=sid,
            step_key=step_key,
            status="failed",
            provider=BULBUL_MODEL,
            error_code="EMPTY_TTS_TEXT",
        )
        raise ApiAppError(
            code="EMPTY_TTS_TEXT",
            message="Story transcript is empty; cannot generate narration.",
            status_code=400,
        )

    if not settings.sarvam_configured:
        await _set_story_job_state(
            gw,
            user,
            story_id=sid,
            step_key=step_key,
            status="failed",
            provider=BULBUL_MODEL,
            error_code="PROVIDER_NOT_CONFIGURED",
        )
        raise ApiAppError(
            code="PROVIDER_NOT_CONFIGURED",
            message="SARVAM_API_KEY is required for Bulbul narration generation.",
            status_code=503,
            retryable=False,
        )

    if not dispatcher.redis_ready:
        await _set_story_job_state(
            gw,
            user,
            story_id=sid,
            step_key=step_key,
            status="failed",
            provider=BULBUL_MODEL,
            error_code="QUEUE_UNAVAILABLE",
        )
        raise ApiAppError(
            code="QUEUE_UNAVAILABLE",
            message="Redis job queue is unavailable; narration retry was not queued.",
            status_code=503,
            retryable=True,
        )

    lock_key = f"setu:jobs:lock:story:{sid}:{step_key}"
    lock_token = str(uuid.uuid4())
    acquired = await dispatcher.acquire_lock(lock_key, lock_token, ttl_seconds=120)
    if not acquired:
        raise ApiAppError(
            code="JOB_ALREADY_IN_PROGRESS",
            message="A narration retry is already running for this story.",
            status_code=409,
            retryable=True,
        )

    keep_lock = False
    try:
        # Prove caller is allowed to update this story job before enqueueing paid TTS work.
        pending = await _set_story_job_state(
            gw,
            user,
            story_id=sid,
            step_key=step_key,
            status="pending",
            provider=BULBUL_MODEL,
            error_code=None,
        )
        if pending is None:
            raise ApiAppError(
                code="FORBIDDEN",
                message="Not authorized to update this story processing job.",
                status_code=403,
            )

        target_scene_id = str(scenes[0].get("id") or "")
        job_info = await dispatcher.enqueue(
            "narration_generation",
            {
                "storyId": sid,
                "familyId": fid,
                "sceneId": target_scene_id,
                "language": narration_lang,
                "text": narration_text,
                "outputAudioCodec": "wav",
                "consentRecorded": True,
            },
        )
        if job_info.mode != "redis-queue":
            await _set_story_job_state(
                gw,
                user,
                story_id=sid,
                step_key=step_key,
                status="failed",
                provider=BULBUL_MODEL,
                error_code="QUEUE_ENQUEUE_FAILED",
            )
            raise ApiAppError(
                code="QUEUE_ENQUEUE_FAILED",
                message="Could not enqueue narration generation job to Redis.",
                status_code=503,
                retryable=True,
            )

        result = await dispatcher.wait_for_result(job_info.job_id, timeout_seconds=25.0)
        if result is None:
            # Worker has not finished within the bounded poll window; keep lock until TTL
            # so duplicate clicks do not enqueue concurrent Bulbul jobs, and leave DB 'pending'.
            keep_lock = True
            return {
                "storyId": sid,
                "step": pending,
                "queued": True,
                "jobId": job_info.job_id,
                "jobMode": job_info.mode,
                "persisted": False,
                "status": "pending",
            }

        if result.get("status") == "failed":
            raw_err = str(result.get("errorCode") or result.get("errorType") or "FAILED")
            err_code = f"NARRATION_{raw_err}"[:64]
            await _set_story_job_state(
                gw,
                user,
                story_id=sid,
                step_key=step_key,
                status="failed",
                provider=BULBUL_MODEL,
                error_code=err_code,
            )
            raise ApiAppError(
                code=err_code,
                message="Narration generation failed in the background worker.",
                status_code=502,
                retryable=True,
            )

        ephemeral = await dispatcher.consume_ephemeral_audio(job_info.job_id)
        if not ephemeral or not ephemeral.get("audioBase64"):
            await _set_story_job_state(
                gw,
                user,
                story_id=sid,
                step_key=step_key,
                status="failed",
                provider=BULBUL_MODEL,
                error_code="EPHEMERAL_AUDIO_MISSING",
            )
            raise ApiAppError(
                code="EPHEMERAL_AUDIO_MISSING",
                message="Worker finished narration, but audio payload could not be retrieved.",
                status_code=502,
                retryable=True,
            )

        audio_bytes = base64.b64decode(str(ephemeral["audioBase64"]), validate=True)
        mime_type = str(ephemeral.get("mimeType") or "audio/wav")
        provider_name = str(ephemeral.get("provider") or BULBUL_MODEL)
        storage_key = build_private_storage_key(
            scope_id=fid,
            owner_user_id=user.user_id,
            file_name="narration.wav",
            object_id=f"{sid[:8]}-{job_info.job_id[:8]}",
        )
        storage = PrivateStorageAdapter(settings)
        try:
            await storage.upload_object_as_user(
                _NARRATION_BUCKET,
                storage_key,
                audio_bytes,
                mime_type=mime_type,
                user_jwt=user.raw_token,
                upsert=True,
            )
        except ApiAppError as exc:
            await _set_story_job_state(
                gw,
                user,
                story_id=sid,
                step_key=step_key,
                status="failed",
                provider=provider_name,
                error_code=exc.code[:64],
            )
            await dispatcher.update_job_result(
                job_info.job_id,
                {
                    "jobId": job_info.job_id,
                    "jobType": "narration_generation",
                    "status": "failed",
                    "audioGenerated": True,
                    "persisted": False,
                    "errorCode": exc.code,
                    "failedAt": datetime.now(UTC).isoformat(),
                },
            )
            raise

        # Persist audio key on the target scene row (caller JWT + story_scenes RLS).
        scene_updated = await gw.update_rows(
            user,
            "story_scenes",
            sql=(
                "UPDATE public.story_scenes SET narration_audio_key = $3 "
                "WHERE id = $1::uuid AND story_id = $2::uuid RETURNING id, narration_audio_key"
            ),
            sql_params=(target_scene_id, sid, storage_key),
            rest_params={"id": f"eq.{target_scene_id}", "story_id": f"eq.{sid}"},
            rest_body={"narration_audio_key": storage_key},
            rest_select="id,narration_audio_key",
        )
        if scene_updated is None:
            await _set_story_job_state(
                gw,
                user,
                story_id=sid,
                step_key=step_key,
                status="failed",
                provider=provider_name,
                error_code="SCENE_LINK_FAILED",
            )
            raise ApiAppError(
                code="SCENE_LINK_FAILED",
                message="Audio uploaded, but linking narration to the story scene failed.",
                status_code=502,
                retryable=True,
            )

        completed_step = await _set_story_job_state(
            gw,
            user,
            story_id=sid,
            step_key=step_key,
            status="completed",
            provider=provider_name,
            error_code=None,
        )
        await dispatcher.update_job_result(
            job_info.job_id,
            {
                "jobId": job_info.job_id,
                "jobType": "narration_generation",
                "status": "completed",
                "audioGenerated": True,
                "persisted": True,
                "bucket": _NARRATION_BUCKET,
                "storageKey": storage_key,
                "byteLength": len(audio_bytes),
                "provider": provider_name,
                "requestId": ephemeral.get("requestId"),
                "completedAt": datetime.now(UTC).isoformat(),
            },
        )
        signed_url = await storage.create_signed_download_url_as_user(
            _NARRATION_BUCKET,
            storage_key,
            user_jwt=user.raw_token,
            expires_in_seconds=300,
        )
        return {
            "storyId": sid,
            "step": completed_step or pending,
            "queued": True,
            "jobId": job_info.job_id,
            "jobMode": job_info.mode,
            "audioGenerated": True,
            "persisted": True,
            "bucket": _NARRATION_BUCKET,
            "storageKey": storage_key,
            "sceneId": target_scene_id,
            "byteLength": len(audio_bytes),
            "mimeType": mime_type,
            "signedUrl": signed_url,
            "provider": provider_name,
            "requestId": ephemeral.get("requestId"),
            "latencyMs": ephemeral.get("latencyMs"),
        }
    finally:
        if not keep_lock:
            await dispatcher.release_lock(lock_key, lock_token)
