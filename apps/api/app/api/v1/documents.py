from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.rate_limit import rate_limiter
from app.domain.documents import answer_document_question_locally, extract_document_locally
from app.integrations.storage import (
    PrivateStorageAdapter,
    build_private_storage_key,
    validate_upload_metadata,
)
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    DocumentExtractLocalRequest,
    DocumentQuestionRequest,
    DocumentUploadRequest,
)

router = APIRouter(prefix="/documents", tags=["documents"])

_DOC_COLS = (
    "id,family_id,file_name,mime_type,size_bytes,category,visibility,status,created_at,updated_at"
)


def _as_list(val: object) -> list[object]:
    return list(val) if isinstance(val, list) else []
_EXT_COLS = (
    "document_id,summary,summary_language,detected_dates,detected_amounts,"
    "important_clauses,questions_for_professional,page_references,source,updated_at"
)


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
            "SELECT id, family_id, file_name, mime_type, size_bytes, category, visibility, status, "
            "created_at, updated_at FROM public.documents ORDER BY created_at DESC LIMIT 50"
        ),
        rest_params={"order": "created_at.desc", "limit": "50"},
        rest_select=_DOC_COLS,
    )
    return {"items": items, "adapter": gw.active_mode}


@router.post("/uploads", status_code=201)
async def create_document_upload(
    payload: DocumentUploadRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"doc_upload:{user.user_id}", limit=30)
    validate_upload_metadata(
        bucket="setu-documents",
        mime_type=payload.mime_type,
        size_bytes=payload.size_bytes,
        max_bytes=settings.storage_max_upload_bytes,
    )
    fid = str(parse_uuid(payload.family_id, field_name="familyId")) if payload.family_id else None
    object_id = str(uuid4())
    scope_id = fid if (fid and payload.visibility == "family") else "personal"
    storage_key = build_private_storage_key(
        scope_id=scope_id,
        owner_user_id=user.user_id,
        file_name=payload.file_name,
        object_id=object_id,
    )
    storage = PrivateStorageAdapter(settings)
    signed_url = await storage.create_signed_upload_url("setu-documents", storage_key)
    initial_status = "uploading" if signed_url else "ready"

    gw = DataGateway(settings)
    row = await gw.insert_row(
        user,
        "documents",
        sql=(
            "INSERT INTO public.documents ("
            "owner_user_id, family_id, file_name, mime_type, size_bytes, storage_bucket, "
            "storage_key, category, visibility, status) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'setu-documents', $6, $7, $8, $9) "
            "RETURNING id, family_id, file_name, mime_type, size_bytes, storage_key, "
            "category, visibility, status, created_at"
        ),
        sql_params=(
            user.user_id,
            fid,
            payload.file_name,
            payload.mime_type,
            payload.size_bytes,
            storage_key,
            payload.category,
            payload.visibility,
            initial_status,
        ),
        rest_body={
            "owner_user_id": user.user_id,
            **({"family_id": fid} if fid else {}),
            "file_name": payload.file_name,
            "mime_type": payload.mime_type,
            "size_bytes": payload.size_bytes,
            "storage_bucket": "setu-documents",
            "storage_key": storage_key,
            "category": payload.category,
            "visibility": payload.visibility,
            "status": initial_status,
        },
        rest_select=(
            "id,family_id,file_name,mime_type,size_bytes,storage_key,"
            "category,visibility,status,created_at"
        ),
    )
    return {
        "uploadId": str(row.get("id", object_id)),
        "document": row,
        "storageBucket": "setu-documents",
        "storageKey": storage_key,
        "signedUploadUrl": signed_url,
        "status": initial_status,
        "note": (
            None
            if signed_url
            else "Signed Supabase Storage URL awaits SUPABASE_SERVICE_ROLE_KEY server-side."
        ),
    }


@router.delete("/{document_id}")
async def delete_document(
    document_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    deleted = await gw.delete_rows(
        user,
        "documents",
        sql="DELETE FROM public.documents WHERE id = $1::uuid AND owner_user_id = $2::uuid",
        sql_params=(did, user.user_id),
        rest_params={"id": f"eq.{did}", "owner_user_id": f"eq.{user.user_id}"},
    )
    if not deleted:
        raise ApiAppError(code="NOT_FOUND", message="Document not found.", status_code=404)
    return {"deleted": True, "id": did}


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
        rest_select=_EXT_COLS,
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
    payload: DocumentExtractLocalRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"doc_extract:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    docs = await gw.select_rows(
        user,
        "documents",
        sql="SELECT id, file_name FROM public.documents WHERE id = $1::uuid",
        sql_params=(did,),
        rest_params={"id": f"eq.{did}"},
        rest_select="id,file_name",
    )
    if not docs:
        raise ApiAppError(code="NOT_FOUND", message="Document not found.", status_code=404)
    extracted = extract_document_locally(payload.file_name, payload.text)
    if settings.db_configured or settings.postgrest_configured:
        try:
            await gw.insert_row(
                user,
                "document_extraction_jobs",
                sql=(
                    "INSERT INTO public.document_extraction_jobs "
                    "(document_id, owner_user_id, status, provider) "
                    "VALUES ($1::uuid, $2::uuid, 'succeeded', 'local-extraction')"
                ),
                sql_params=(did, user.user_id),
                rest_body={
                    "document_id": did,
                    "owner_user_id": user.user_id,
                    "status": "succeeded",
                    "provider": "local-extraction",
                },
                rest_select="id",
            )
            await gw.insert_row(
                user,
                "document_extractions",
                sql=(
                    "INSERT INTO public.document_extractions ("
                    "document_id, summary, detected_dates, detected_amounts, "
                    "important_clauses, questions_for_professional, page_references, source) "
                    "VALUES ($1::uuid, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, "
                    "$7::jsonb, 'local-extraction') "
                    "ON CONFLICT (document_id) DO UPDATE SET summary = EXCLUDED.summary"
                ),
                sql_params=(
                    did,
                    str(extracted.get("summary", "")),
                    _as_list(extracted.get("detectedDates")),
                    _as_list(extracted.get("detectedAmounts")),
                    _as_list(extracted.get("importantClauses")),
                    _as_list(extracted.get("questionsForProfessional")),
                    _as_list(extracted.get("pageReferences")),
                ),
                rest_body={
                    "document_id": did,
                    "summary": str(extracted.get("summary", "")),
                    "detected_dates": _as_list(extracted.get("detectedDates")),
                    "detected_amounts": _as_list(extracted.get("detectedAmounts")),
                    "important_clauses": _as_list(extracted.get("importantClauses")),
                    "questions_for_professional": _as_list(
                        extracted.get("questionsForProfessional")
                    ),
                    "page_references": _as_list(extracted.get("pageReferences")),
                    "source": "local-extraction",
                },
                rest_select="id",
                on_conflict="document_id",
            )
        except Exception:
            pass
    return {"documentId": did, **extracted}


@router.post("/{document_id}/ask")
async def ask_document_question(
    document_id: str,
    payload: DocumentQuestionRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    rate_limiter.check(f"doc_ask:{user.user_id}", limit=settings.rate_limit_ai_per_min)
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    docs = await gw.select_rows(
        user,
        "documents",
        sql="SELECT id, file_name FROM public.documents WHERE id = $1::uuid",
        sql_params=(did,),
        rest_params={"id": f"eq.{did}"},
        rest_select="id,file_name",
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
        rest_select="summary,detected_dates,detected_amounts",
    )
    ext = extractions[0] if extractions else {}
    ans = answer_document_question_locally(
        payload.question,
        file_name=str(docs[0].get("file_name", "document")),
        summary=str(ext.get("summary", "No text extraction stored yet.")),
        detected_dates=list(ext.get("detected_dates") or []),
        detected_amounts=list(ext.get("detected_amounts") or []),
    )
    if settings.db_configured or settings.postgrest_configured:
        try:
            await gw.insert_row(
                user,
                "document_questions",
                sql=(
                    "INSERT INTO public.document_questions ("
                    "document_id, asked_by_user_id, question, answer, evidence_pages, source) "
                    "VALUES ($1::uuid, $2::uuid, $3, $4, $5::jsonb, $6)"
                ),
                sql_params=(
                    did,
                    user.user_id,
                    payload.question,
                    str(ans.get("answer", "")),
                    _as_list(ans.get("evidencePages")),
                    str(ans.get("source", "local-extraction")),
                ),
                rest_body={
                    "document_id": did,
                    "asked_by_user_id": user.user_id,
                    "question": payload.question,
                    "answer": str(ans.get("answer", "")),
                    "evidence_pages": _as_list(ans.get("evidencePages")),
                    "source": str(ans.get("source", "local-extraction")),
                },
                rest_select="id",
            )
        except Exception:
            pass
    return ans
