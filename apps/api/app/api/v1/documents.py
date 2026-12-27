from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.domain.documents import answer_document_question_locally, extract_document_locally
from app.integrations.storage import (
    PrivateStorageAdapter,
    build_private_storage_key,
    validate_upload_metadata,
)
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import DocumentUploadRequest

router = APIRouter(prefix="/documents", tags=["documents"])


@router.get("")
async def list_documents(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    gw = DataGateway(settings)
    items = await gw.select_rows(
        user,
        "documents",
        sql=(
            "SELECT id, file_name, mime_type, size_bytes, category, visibility, status, "
            "created_at, updated_at FROM public.documents ORDER BY created_at DESC LIMIT 50"
        ),
        rest_params={"order": "created_at.desc", "limit": "50"},
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/uploads", status_code=201)
async def create_document_upload(
    payload: DocumentUploadRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    validate_upload_metadata(
        bucket="setu-documents",
        mime_type=payload.mime_type,
        size_bytes=payload.size_bytes,
        max_bytes=settings.storage_max_upload_bytes,
    )
    object_id = str(uuid4())
    storage_key = build_private_storage_key(
        scope_id="personal",
        owner_user_id=user.user_id,
        file_name=payload.file_name,
        object_id=object_id,
    )
    gw = DataGateway(settings)
    row = await gw.insert_row(
        user,
        "documents",
        sql=(
            "INSERT INTO public.documents ("
            "owner_user_id, file_name, mime_type, size_bytes, storage_bucket, storage_key, "
            "category, visibility, status) "
            "VALUES ($1::uuid, $2, $3, $4, 'setu-documents', $5, $6, $7, 'ready') "
            "RETURNING id, file_name, mime_type, size_bytes, storage_key, category, visibility, "
            "status, created_at"
        ),
        sql_params=(
            user.user_id,
            payload.file_name,
            payload.mime_type,
            payload.size_bytes,
            storage_key,
            payload.category,
            payload.visibility,
        ),
        rest_body={
            "owner_user_id": user.user_id,
            "file_name": payload.file_name,
            "mime_type": payload.mime_type,
            "size_bytes": payload.size_bytes,
            "storage_bucket": "setu-documents",
            "storage_key": storage_key,
            "category": payload.category,
            "visibility": payload.visibility,
            "status": "ready",
        },
    )
    storage = PrivateStorageAdapter(settings)
    signed_url = await storage.create_signed_upload_url("setu-documents", storage_key)
    return {
        "uploadId": str(row.get("id", object_id)),
        "document": row,
        "storageBucket": "setu-documents",
        "storageKey": storage_key,
        "signedUploadUrl": signed_url,
        "note": (
            None
            if signed_url
            else "Signed Supabase Storage URL awaits SUPABASE_SERVICE_ROLE_KEY server-side."
        ),
    }


@router.get("/{document_id}/extraction")
async def get_document_extraction(
    document_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    rows = await gw.select_rows(
        user,
        "document_extractions",
        sql=(
            "SELECT document_id, summary, summary_language, detected_dates, detected_amounts, "
            "important_clauses, questions_for_professional, page_references, source, updated_at "
            "FROM public.document_extractions WHERE document_id = $1::uuid"
        ),
        sql_params=(did,),
        rest_params={"document_id": f"eq.{did}"},
    )
    if not rows:
        raise ApiAppError(
            code="NOT_FOUND",
            message="Document extraction not available yet.",
            status_code=404,
        )
    return rows[0]


@router.post("/{document_id}/extract-local")
async def extract_document_local_preview(
    document_id: str,
    text: str,
    file_name: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
) -> dict[str, object]:
    _ = user
    did = str(parse_uuid(document_id, field_name="document_id"))
    return {"documentId": did, **extract_document_locally(file_name, text)}


@router.post("/{document_id}/ask")
async def ask_document_question(
    document_id: str,
    question: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    docs = await gw.select_rows(
        user,
        "documents",
        sql="SELECT id, file_name FROM public.documents WHERE id = $1::uuid",
        sql_params=(did,),
        rest_params={"id": f"eq.{did}"},
    )
    if not docs:
        raise ApiAppError(code="NOT_FOUND", message="Document not found.", status_code=404)
    extractions = await gw.select_rows(
        user,
        "document_extractions",
        sql=(
            "SELECT summary, detected_dates, detected_amounts "
            "FROM public.document_extractions WHERE document_id = $1::uuid"
        ),
        sql_params=(did,),
        rest_params={"document_id": f"eq.{did}"},
    )
    ext = extractions[0] if extractions else {}
    return answer_document_question_locally(
        question,
        file_name=str(docs[0].get("file_name", "document")),
        summary=str(ext.get("summary", "No text extraction stored yet.")),
        detected_dates=list(ext.get("detected_dates") or []),
        detected_amounts=list(ext.get("detected_amounts") or []),
    )
