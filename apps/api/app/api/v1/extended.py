"""Domain endpoints covering the remaining 13 schema tables with full RLS + authz.

Tables covered here:
  family_relationships, conversations, conversation_members, voice_assets, transcripts,
  translation_versions, commitment_events, memory_assets, story_scenes,
  document_extraction_jobs, document_questions, audit_events, provider_usage_records.
"""

from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.rate_limit import rate_limiter
from app.integrations.storage import build_private_storage_key, validate_upload_metadata
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    AddConversationMemberRequest,
    CreateCommitmentEventNoteRequest,
    CreateConversationRequest,
    CreateMemoryAssetRequest,
    CreateMessageRequest,
    CreateRelationshipRequest,
    CreateStorySceneRequest,
    CreateTranscriptRequest,
    CreateTranslationVersionRequest,
    CreateVoiceAssetRequest,
    UpdateStorySceneRequest,
)
from app.services.audit import record_audit_event

router = APIRouter(tags=["extended-domain"])

_CONV_COLS = "id,family_id,owner_user_id,kind,title,visibility,created_at,updated_at"
_MSG_COLS = (
    "id,conversation_id,family_id,sender_user_id,sender_role,kind,"
    "original_language,original_content,translated_content,created_at"
)
_REL_COLS = "id,family_id,from_member_id,to_member_id,relation_type,created_at"
_VOICE_ASSET_COLS = (
    "id,family_id,owner_user_id,storage_bucket,storage_key,mime_type,"
    "size_bytes,duration_ms,retention_state,consent_confirmed,created_at"
)
_TRANSCRIPT_COLS = (
    "id,voice_asset_id,provider,model_version,detected_language,text,confidence,created_at"
)
_TRANSLATION_COLS = (
    "id,source_table,source_id,target_language,translated_text,provider,model_version,created_at"
)
_MEM_ASSET_COLS = (
    "id,memory_id,family_id,owner_user_id,asset_kind,storage_bucket,"
    "storage_key,mime_type,size_bytes,retention_state,created_at"
)
_SCENE_COLS = (
    "id,story_id,scene_order,title,caption,image_storage_key,"
    "narration_audio_key,ai_labelled,approved,created_at"
)


# 1. family_relationships --------------------------------------------------------------


@router.get("/families/{family_id}/relationships")
async def list_relationships(
    family_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "family_relationships",
        sql=(
            "SELECT id, family_id, from_member_id, to_member_id, relation_type, created_at "
            "FROM public.family_relationships WHERE family_id = $1::uuid "
            "ORDER BY created_at ASC LIMIT 200"
        ),
        sql_params=(fid,),
        rest_params={"family_id": f"eq.{fid}", "order": "created_at.asc", "limit": "200"},
        rest_select=_REL_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/relationships", status_code=201)
async def create_relationship(
    family_id: str,
    payload: CreateRelationshipRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    from_id = str(parse_uuid(payload.from_member_id, field_name="fromMemberId"))
    to_id = str(parse_uuid(payload.to_member_id, field_name="toMemberId"))
    if from_id == to_id:
        raise ApiAppError(
            code="VALIDATION_ERROR",
            message="A member cannot have a relationship to themselves.",
            status_code=400,
        )
    gw = DataGateway(settings)
    row = await gw.insert_row(
        user,
        "family_relationships",
        sql=(
            "INSERT INTO public.family_relationships ("
            "family_id, from_member_id, to_member_id, relation_type) "
            "VALUES ($1::uuid, $2::uuid, $3::uuid, $4) "
            "RETURNING id, family_id, from_member_id, to_member_id, relation_type, created_at"
        ),
        sql_params=(fid, from_id, to_id, payload.relation_type),
        rest_body={
            "family_id": fid,
            "from_member_id": from_id,
            "to_member_id": to_id,
            "relation_type": payload.relation_type,
        },
        rest_select=_REL_COLS,
    )
    await record_audit_event(
        gw,
        user,
        action="relationship.created",
        resource_type="family_relationships",
        resource_id=str(row.get("id")) if row.get("id") else None,
        family_id=fid,
    )
    return row


@router.delete("/families/{family_id}/relationships/{relationship_id}")
async def delete_relationship(
    family_id: str,
    relationship_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    rid = str(parse_uuid(relationship_id, field_name="relationship_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "family_relationships",
        sql=(
            "DELETE FROM public.family_relationships "
            "WHERE family_id = $1::uuid AND id = $2::uuid"
        ),
        sql_params=(fid, rid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{rid}"},
    )
    if not deleted:
        raise ApiAppError(code="NOT_FOUND", message="Relationship not found.", status_code=404)
    return {"deleted": True, "id": rid}


# 2. conversations & conversation_members ----------------------------------------------


@router.get("/conversations")
async def list_conversations(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    family_id: str | None = None,
) -> dict[str, object]:
    gw = DataGateway(settings)
    if family_id:
        fid = str(parse_uuid(family_id, field_name="family_id"))
        items = await gw.select_rows(
            user,
            "conversations",
            sql=(
                "SELECT id, family_id, owner_user_id, kind, title, visibility, "
                "created_at, updated_at FROM public.conversations "
                "WHERE family_id = $1::uuid ORDER BY updated_at DESC LIMIT 50"
            ),
            sql_params=(fid,),
            rest_params={"family_id": f"eq.{fid}", "order": "updated_at.desc", "limit": "50"},
            rest_select=_CONV_COLS,
        )
    else:
        items = await gw.select_rows(
            user,
            "conversations",
            sql=(
                "SELECT id, family_id, owner_user_id, kind, title, visibility, "
                "created_at, updated_at FROM public.conversations "
                "ORDER BY updated_at DESC LIMIT 50"
            ),
            rest_params={"order": "updated_at.desc", "limit": "50"},
            rest_select=_CONV_COLS,
        )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/conversations", status_code=201)
async def create_conversation(
    payload: CreateConversationRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(payload.family_id, field_name="familyId")) if payload.family_id else None
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "conversations",
        sql=(
            "INSERT INTO public.conversations (family_id, owner_user_id, kind, title, visibility) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, $5) "
            "RETURNING id, family_id, owner_user_id, kind, title, visibility, "
            "created_at, updated_at"
        ),
        sql_params=(fid, user.user_id, payload.kind, payload.title, payload.visibility),
        rest_body={
            **({"family_id": fid} if fid else {}),
            "owner_user_id": user.user_id,
            "kind": payload.kind,
            **({"title": payload.title} if payload.title else {}),
            "visibility": payload.visibility,
        },
        rest_select=_CONV_COLS,
    )


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(
    conversation_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    cid = str(parse_uuid(conversation_id, field_name="conversation_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "conversations",
        sql="DELETE FROM public.conversations WHERE id = $1::uuid AND owner_user_id = $2::uuid",
        sql_params=(cid, user.user_id),
        rest_params={"id": f"eq.{cid}", "owner_user_id": f"eq.{user.user_id}"},
    )
    if not deleted:
        raise ApiAppError(code="NOT_FOUND", message="Conversation not found.", status_code=404)
    return {"deleted": True, "id": cid}


@router.get("/conversations/{conversation_id}/members")
async def list_conversation_members(
    conversation_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    cid = str(parse_uuid(conversation_id, field_name="conversation_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "conversation_members",
        sql=(
            "SELECT conversation_id, user_id, joined_at FROM public.conversation_members "
            "WHERE conversation_id = $1::uuid ORDER BY joined_at ASC LIMIT 100"
        ),
        sql_params=(cid,),
        rest_params={"conversation_id": f"eq.{cid}", "order": "joined_at.asc", "limit": "100"},
        rest_select="conversation_id,user_id,joined_at",
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/conversations/{conversation_id}/members", status_code=201)
async def add_conversation_member(
    conversation_id: str,
    payload: AddConversationMemberRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    cid = str(parse_uuid(conversation_id, field_name="conversation_id"))
    target_uid = str(parse_uuid(payload.user_id, field_name="userId"))
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "conversation_members",
        sql=(
            "INSERT INTO public.conversation_members (conversation_id, user_id) "
            "VALUES ($1::uuid, $2::uuid) "
            "ON CONFLICT (conversation_id, user_id) DO UPDATE "
            "SET joined_at = conversation_members.joined_at "
            "RETURNING conversation_id, user_id, joined_at"
        ),
        sql_params=(cid, target_uid),
        rest_body={"conversation_id": cid, "user_id": target_uid},
        rest_select="conversation_id,user_id,joined_at",
        on_conflict="conversation_id,user_id",
    )


@router.get("/conversations/{conversation_id}/messages")
async def list_conversation_messages(
    conversation_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    cid = str(parse_uuid(conversation_id, field_name="conversation_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "messages",
        sql=(
            "SELECT id, conversation_id, family_id, sender_user_id, sender_role, kind, "
            "original_language, original_content, translated_content, created_at "
            "FROM public.messages WHERE conversation_id = $1::uuid "
            "ORDER BY created_at ASC LIMIT 100"
        ),
        sql_params=(cid,),
        rest_params={"conversation_id": f"eq.{cid}", "order": "created_at.asc", "limit": "100"},
        rest_select=_MSG_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/conversations/{conversation_id}/messages", status_code=201)
async def post_conversation_message(
    conversation_id: str,
    payload: CreateMessageRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"msg:{user.user_id}", limit=60)
    cid = str(parse_uuid(conversation_id, field_name="conversation_id"))
    gw = DataGateway(settings)
    convs = await gw.select_rows(
        user,
        "conversations",
        sql="SELECT id, family_id FROM public.conversations WHERE id = $1::uuid",
        sql_params=(cid,),
        rest_params={"id": f"eq.{cid}"},
        rest_select="id,family_id",
    )
    if not convs:
        raise ApiAppError(code="NOT_FOUND", message="Conversation not found.", status_code=404)
    fid = convs[0].get("family_id")
    return await gw.insert_row(
        user,
        "messages",
        sql=(
            "INSERT INTO public.messages ("
            "conversation_id, family_id, sender_user_id, sender_role, kind, "
            "original_language, original_content, translated_content) "
            "VALUES ($1::uuid, $2::uuid, $3::uuid, 'user', $4, $5, $6, $7) "
            "RETURNING id, conversation_id, family_id, sender_user_id, sender_role, kind, "
            "original_language, original_content, translated_content, created_at"
        ),
        sql_params=(
            cid,
            str(fid) if fid else None,
            user.user_id,
            payload.kind,
            payload.original_language,
            payload.original_content,
            payload.translated_content,
        ),
        rest_body={
            "conversation_id": cid,
            **({"family_id": str(fid)} if fid else {}),
            "sender_user_id": user.user_id,
            "sender_role": "user",
            "kind": payload.kind,
            "original_language": payload.original_language,
            "original_content": payload.original_content,
            **(
                {"translated_content": payload.translated_content}
                if payload.translated_content
                else {}
            ),
        },
        rest_select=_MSG_COLS,
    )


# 3. voice_assets & transcripts --------------------------------------------------------


@router.get("/voice/assets")
async def list_voice_assets(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "voice_assets",
        sql=(
            "SELECT id, family_id, owner_user_id, storage_bucket, storage_key, mime_type, "
            "size_bytes, duration_ms, retention_state, consent_confirmed, created_at "
            "FROM public.voice_assets ORDER BY created_at DESC LIMIT 50"
        ),
        rest_params={"order": "created_at.desc", "limit": "50"},
        rest_select=_VOICE_ASSET_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/voice/assets", status_code=201)
async def create_voice_asset(
    payload: CreateVoiceAssetRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    validate_upload_metadata(
        bucket="setu-voice",
        mime_type=payload.mime_type,
        size_bytes=payload.size_bytes,
        max_bytes=settings.storage_max_upload_bytes,
    )
    fid = str(parse_uuid(payload.family_id, field_name="familyId")) if payload.family_id else None
    key = build_private_storage_key(
        scope_id=fid or "personal",
        owner_user_id=user.user_id,
        file_name=payload.file_name,
        object_id=str(uuid4()),
    )
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "voice_assets",
        sql=(
            "INSERT INTO public.voice_assets ("
            "family_id, owner_user_id, storage_bucket, storage_key, mime_type, "
            "size_bytes, duration_ms, consent_confirmed) "
            "VALUES ($1::uuid, $2::uuid, 'setu-voice', $3, $4, $5, $6, $7) "
            "RETURNING id, family_id, owner_user_id, storage_bucket, storage_key, mime_type, "
            "size_bytes, duration_ms, retention_state, consent_confirmed, created_at"
        ),
        sql_params=(
            fid,
            user.user_id,
            key,
            payload.mime_type,
            payload.size_bytes,
            payload.duration_ms,
            True,
        ),
        rest_body={
            **({"family_id": fid} if fid else {}),
            "owner_user_id": user.user_id,
            "storage_bucket": "setu-voice",
            "storage_key": key,
            "mime_type": payload.mime_type,
            "size_bytes": payload.size_bytes,
            **({"duration_ms": payload.duration_ms} if payload.duration_ms is not None else {}),
            "consent_confirmed": True,
        },
        rest_select=_VOICE_ASSET_COLS,
    )


@router.get("/voice/assets/{asset_id}/transcripts")
async def list_transcripts(
    asset_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    aid = str(parse_uuid(asset_id, field_name="asset_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "transcripts",
        sql=(
            "SELECT id, voice_asset_id, provider, model_version, detected_language, "
            "text, confidence, created_at FROM public.transcripts "
            "WHERE voice_asset_id = $1::uuid ORDER BY created_at DESC LIMIT 20"
        ),
        sql_params=(aid,),
        rest_params={"voice_asset_id": f"eq.{aid}", "order": "created_at.desc", "limit": "20"},
        rest_select=_TRANSCRIPT_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/voice/assets/{asset_id}/transcripts", status_code=201)
async def create_transcript(
    asset_id: str,
    payload: CreateTranscriptRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    aid = str(parse_uuid(asset_id, field_name="asset_id"))
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "transcripts",
        sql=(
            "INSERT INTO public.transcripts ("
            "voice_asset_id, provider, model_version, detected_language, text, confidence) "
            "VALUES ($1::uuid, $2, $3, $4, $5, $6) "
            "RETURNING id, voice_asset_id, provider, model_version, detected_language, "
            "text, confidence, created_at"
        ),
        sql_params=(
            aid,
            payload.provider,
            payload.model_version,
            payload.detected_language,
            payload.text,
            payload.confidence,
        ),
        rest_body={
            "voice_asset_id": aid,
            "provider": payload.provider,
            **({"model_version": payload.model_version} if payload.model_version else {}),
            "detected_language": payload.detected_language,
            "text": payload.text,
            **({"confidence": payload.confidence} if payload.confidence is not None else {}),
        },
        rest_select=_TRANSCRIPT_COLS,
    )


# 4. translation_versions --------------------------------------------------------------


@router.get("/translations")
async def list_translations(
    source_table: str,
    source_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    if source_table not in ("messages", "memories", "stories", "documents"):
        raise ApiAppError(
            code="INVALID_SOURCE_TABLE",
            message="Unsupported source table.",
            status_code=400,
        )
    sid = str(parse_uuid(source_id, field_name="source_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "translation_versions",
        sql=(
            "SELECT id, source_table, source_id, target_language, translated_text, "
            "provider, model_version, created_at FROM public.translation_versions "
            "WHERE source_table = $1 AND source_id = $2::uuid ORDER BY created_at DESC LIMIT 20"
        ),
        sql_params=(source_table, sid),
        rest_params={
            "source_table": f"eq.{source_table}",
            "source_id": f"eq.{sid}",
            "order": "created_at.desc",
            "limit": "20",
        },
        rest_select=_TRANSLATION_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/translations", status_code=201)
async def upsert_translation_version(
    payload: CreateTranslationVersionRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    sid = str(parse_uuid(payload.source_id, field_name="sourceId"))
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "translation_versions",
        sql=(
            "INSERT INTO public.translation_versions ("
            "source_table, source_id, target_language, translated_text, provider, model_version) "
            "VALUES ($1, $2::uuid, $3, $4, $5, $6) "
            "ON CONFLICT (source_table, source_id, target_language, provider) "
            "DO UPDATE SET translated_text = EXCLUDED.translated_text "
            "RETURNING id, source_table, source_id, target_language, translated_text, "
            "provider, model_version, created_at"
        ),
        sql_params=(
            payload.source_table,
            sid,
            payload.target_language,
            payload.translated_text,
            payload.provider,
            payload.model_version,
        ),
        rest_body={
            "source_table": payload.source_table,
            "source_id": sid,
            "target_language": payload.target_language,
            "translated_text": payload.translated_text,
            "provider": payload.provider,
            **({"model_version": payload.model_version} if payload.model_version else {}),
        },
        rest_select=_TRANSLATION_COLS,
        on_conflict="source_table,source_id,target_language,provider",
    )


# 5. commitment_events -----------------------------------------------------------------


@router.get("/families/{family_id}/commitments/{commitment_id}/events")
async def list_commitment_events(
    family_id: str,
    commitment_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    cid = str(parse_uuid(commitment_id, field_name="commitment_id"))
    gw = DataGateway(settings)
    parent = await gw.select_rows(
        user,
        "commitments",
        sql="SELECT id FROM public.commitments WHERE family_id = $1::uuid AND id = $2::uuid",
        sql_params=(fid, cid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{cid}"},
        rest_select="id",
    )
    if not parent:
        raise ApiAppError(code="NOT_FOUND", message="Commitment not found.", status_code=404)
    items = await gw.select_rows(
        user,
        "commitment_events",
        sql=(
            "SELECT id, commitment_id, actor_user_id, event_type, note, created_at "
            "FROM public.commitment_events WHERE commitment_id = $1::uuid "
            "ORDER BY created_at DESC LIMIT 50"
        ),
        sql_params=(cid,),
        rest_params={"commitment_id": f"eq.{cid}", "order": "created_at.desc", "limit": "50"},
        rest_select="id,commitment_id,actor_user_id,event_type,note,created_at",
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/commitments/{commitment_id}/events", status_code=201)
async def add_commitment_event(
    family_id: str,
    commitment_id: str,
    payload: CreateCommitmentEventNoteRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    cid = str(parse_uuid(commitment_id, field_name="commitment_id"))
    gw = DataGateway(settings)
    parent = await gw.select_rows(
        user,
        "commitments",
        sql="SELECT id FROM public.commitments WHERE family_id = $1::uuid AND id = $2::uuid",
        sql_params=(fid, cid),
        rest_params={"family_id": f"eq.{fid}", "id": f"eq.{cid}"},
        rest_select="id",
    )
    if not parent:
        raise ApiAppError(code="NOT_FOUND", message="Commitment not found.", status_code=404)
    return await gw.insert_row(
        user,
        "commitment_events",
        sql=(
            "INSERT INTO public.commitment_events (commitment_id, actor_user_id, event_type, note) "
            "VALUES ($1::uuid, $2::uuid, $3, $4) "
            "RETURNING id, commitment_id, actor_user_id, event_type, note, created_at"
        ),
        sql_params=(cid, user.user_id, payload.event_type, payload.note),
        rest_body={
            "commitment_id": cid,
            "actor_user_id": user.user_id,
            "event_type": payload.event_type,
            **({"note": payload.note} if payload.note else {}),
        },
        rest_select="id,commitment_id,actor_user_id,event_type,note,created_at",
    )


# 6. memory_assets ---------------------------------------------------------------------


@router.get("/families/{family_id}/memories/{memory_id}/assets")
async def list_memory_assets(
    family_id: str,
    memory_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    mid = str(parse_uuid(memory_id, field_name="memory_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "memory_assets",
        sql=(
            "SELECT id, memory_id, family_id, owner_user_id, asset_kind, storage_bucket, "
            "storage_key, mime_type, size_bytes, retention_state, created_at "
            "FROM public.memory_assets WHERE family_id = $1::uuid AND memory_id = $2::uuid "
            "ORDER BY created_at ASC LIMIT 30"
        ),
        sql_params=(fid, mid),
        rest_params={
            "family_id": f"eq.{fid}",
            "memory_id": f"eq.{mid}",
            "order": "created_at.asc",
            "limit": "30",
        },
        rest_select=_MEM_ASSET_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/families/{family_id}/memories/{memory_id}/assets", status_code=201)
async def create_memory_asset(
    family_id: str,
    memory_id: str,
    payload: CreateMemoryAssetRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    fid = str(parse_uuid(family_id, field_name="family_id"))
    mid = str(parse_uuid(memory_id, field_name="memory_id"))
    validate_upload_metadata(
        bucket="setu-memories",
        mime_type=payload.mime_type,
        size_bytes=payload.size_bytes,
        max_bytes=settings.storage_max_upload_bytes,
    )
    key = build_private_storage_key(
        scope_id=fid,
        owner_user_id=user.user_id,
        file_name=payload.file_name,
        object_id=str(uuid4()),
    )
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "memory_assets",
        sql=(
            "INSERT INTO public.memory_assets ("
            "memory_id, family_id, owner_user_id, asset_kind, storage_bucket, "
            "storage_key, mime_type, size_bytes) "
            "VALUES ($1::uuid, $2::uuid, $3::uuid, $4, 'setu-memories', $5, $6, $7) "
            "RETURNING id, memory_id, family_id, owner_user_id, asset_kind, storage_bucket, "
            "storage_key, mime_type, size_bytes, retention_state, created_at"
        ),
        sql_params=(
            mid,
            fid,
            user.user_id,
            payload.asset_kind,
            key,
            payload.mime_type,
            payload.size_bytes,
        ),
        rest_body={
            "memory_id": mid,
            "family_id": fid,
            "owner_user_id": user.user_id,
            "asset_kind": payload.asset_kind,
            "storage_bucket": "setu-memories",
            "storage_key": key,
            "mime_type": payload.mime_type,
            "size_bytes": payload.size_bytes,
        },
        rest_select=_MEM_ASSET_COLS,
    )


# 7. story_scenes ----------------------------------------------------------------------


@router.get("/stories/{story_id}/scenes")
async def list_story_scenes(
    story_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    sid = str(parse_uuid(story_id, field_name="story_id"))
    gw = DataGateway(settings)
    parent = await gw.select_rows(
        user,
        "stories",
        sql="SELECT id FROM public.stories WHERE id = $1::uuid",
        sql_params=(sid,),
        rest_params={"id": f"eq.{sid}"},
        rest_select="id",
    )
    if not parent:
        raise ApiAppError(code="NOT_FOUND", message="Story not found.", status_code=404)
    items = await gw.select_rows(
        user,
        "story_scenes",
        sql=(
            "SELECT id, story_id, scene_order, title, caption, image_storage_key, "
            "narration_audio_key, ai_labelled, approved, created_at FROM public.story_scenes "
            "WHERE story_id = $1::uuid ORDER BY scene_order ASC LIMIT 40"
        ),
        sql_params=(sid,),
        rest_params={"story_id": f"eq.{sid}", "order": "scene_order.asc", "limit": "40"},
        rest_select=_SCENE_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/stories/{story_id}/scenes", status_code=201)
async def create_story_scene(
    story_id: str,
    payload: CreateStorySceneRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    sid = str(parse_uuid(story_id, field_name="story_id"))
    gw = DataGateway(settings)
    return await gw.insert_row(
        user,
        "story_scenes",
        sql=(
            "INSERT INTO public.story_scenes (story_id, scene_order, title, caption, ai_labelled) "
            "VALUES ($1::uuid, $2, $3, $4, $5) "
            "RETURNING id, story_id, scene_order, title, caption, image_storage_key, "
            "narration_audio_key, ai_labelled, approved, created_at"
        ),
        sql_params=(sid, payload.scene_order, payload.title, payload.caption, payload.ai_labelled),
        rest_body={
            "story_id": sid,
            "scene_order": payload.scene_order,
            "title": payload.title,
            "caption": payload.caption,
            "ai_labelled": payload.ai_labelled,
        },
        rest_select=_SCENE_COLS,
    )


@router.patch("/stories/{story_id}/scenes/{scene_id}")
async def update_story_scene(
    story_id: str,
    scene_id: str,
    payload: UpdateStorySceneRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    sid = str(parse_uuid(story_id, field_name="story_id"))
    scid = str(parse_uuid(scene_id, field_name="scene_id"))
    rest_body: dict[str, object] = {}
    if payload.title is not None:
        rest_body["title"] = payload.title
    if payload.caption is not None:
        rest_body["caption"] = payload.caption
    if payload.approved is not None:
        rest_body["approved"] = payload.approved
    if not rest_body:
        raise ApiAppError(
            code="VALIDATION_ERROR",
            message="Provide fields to update.",
            status_code=400,
        )
    gw = DataGateway(settings)
    updated = await gw.update_rows(
        user,
        "story_scenes",
        sql=(
            "UPDATE public.story_scenes SET title = COALESCE($3, title), "
            "caption = COALESCE($4, caption), approved = COALESCE($5, approved) "
            "WHERE story_id = $1::uuid AND id = $2::uuid "
            "RETURNING id, story_id, scene_order, title, caption, image_storage_key, "
            "narration_audio_key, ai_labelled, approved, created_at"
        ),
        sql_params=(sid, scid, payload.title, payload.caption, payload.approved),
        rest_params={"story_id": f"eq.{sid}", "id": f"eq.{scid}"},
        rest_body=rest_body,
        rest_select=_SCENE_COLS,
    )
    if updated is None:
        raise ApiAppError(code="NOT_FOUND", message="Story scene not found.", status_code=404)
    return updated


# 8. document_extraction_jobs & document_questions -------------------------------------


@router.get("/documents/{document_id}/jobs")
async def list_document_jobs(
    document_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "document_extraction_jobs",
        sql=(
            "SELECT id, document_id, status, provider, error_code, created_at, updated_at "
            "FROM public.document_extraction_jobs WHERE document_id = $1::uuid "
            "ORDER BY created_at DESC LIMIT 20"
        ),
        sql_params=(did,),
        rest_params={"document_id": f"eq.{did}", "order": "created_at.desc", "limit": "20"},
        rest_select="id,document_id,status,provider,error_code,created_at,updated_at",
    )
    return {"items": items, "adapter": gw.active_mode}


@router.get("/documents/{document_id}/questions")
async def list_document_questions(
    document_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "document_questions",
        sql=(
            "SELECT id, document_id, asked_by_user_id, question, answer, evidence_pages, "
            "source, created_at FROM public.document_questions WHERE document_id = $1::uuid "
            "ORDER BY created_at DESC LIMIT 50"
        ),
        sql_params=(did,),
        rest_params={"document_id": f"eq.{did}", "order": "created_at.desc", "limit": "50"},
        rest_select=(
            "id,document_id,asked_by_user_id,question,answer,"
            "evidence_pages,source,created_at"
        ),
    )
    return {"items": items, "adapter": gw.active_mode}


# 9. audit_events & provider_usage_records ---------------------------------------------


@router.get("/audit/events")
async def list_audit_events(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    family_id: str | None = None,
) -> dict[str, object]:
    gw = DataGateway(settings)
    if family_id:
        fid = str(parse_uuid(family_id, field_name="family_id"))
        items = await gw.select_rows(
            user,
            "audit_events",
            sql=(
                "SELECT id, actor_user_id, family_id, action, resource_type, resource_id, "
                "request_id, metadata, created_at FROM public.audit_events "
                "WHERE family_id = $1::uuid ORDER BY created_at DESC LIMIT 50"
            ),
            sql_params=(fid,),
            rest_params={"family_id": f"eq.{fid}", "order": "created_at.desc", "limit": "50"},
            rest_select=(
                "id,actor_user_id,family_id,action,resource_type,resource_id,"
                "request_id,metadata,created_at"
            ),
        )
    else:
        items = await gw.select_rows(
            user,
            "audit_events",
            sql=(
                "SELECT id, actor_user_id, family_id, action, resource_type, resource_id, "
                "request_id, metadata, created_at FROM public.audit_events "
                "WHERE actor_user_id = $1::uuid ORDER BY created_at DESC LIMIT 50"
            ),
            sql_params=(user.user_id,),
            rest_params={
                "actor_user_id": f"eq.{user.user_id}",
                "order": "created_at.desc",
                "limit": "50",
            },
            rest_select=(
                "id,actor_user_id,family_id,action,resource_type,resource_id,"
                "request_id,metadata,created_at"
            ),
        )
    return {"items": items, "adapter": gw.active_mode}


@router.get("/me/provider-usage")
async def list_my_provider_usage(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "provider_usage_records",
        sql=(
            "SELECT id, family_id, provider, model_name, capability, input_units, "
            "output_units, latency_ms, status, request_id, created_at "
            "FROM public.provider_usage_records WHERE user_id = $1::uuid "
            "ORDER BY created_at DESC LIMIT 50"
        ),
        sql_params=(user.user_id,),
        rest_params={"user_id": f"eq.{user.user_id}", "order": "created_at.desc", "limit": "50"},
        rest_select=(
            "id,family_id,provider,model_name,capability,input_units,"
            "output_units,latency_ms,status,request_id,created_at"
        ),
    )
    return {"items": items, "adapter": gw.active_mode}
