from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.core.auth import AuthenticatedUser, require_auth
from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.logging import get_logger
from app.core.rate_limit import rate_limiter
from app.domain.documents import (
    answer_document_question_locally,
    compare_document_extractions,
    extract_document_locally,
    extract_text_from_upload_bytes,
)
from app.integrations.jobs import JobDispatcher
from app.integrations.sarvam import SarvamProvider
from app.integrations.storage import (
    PrivateStorageAdapter,
    build_private_storage_key,
    validate_upload_metadata,
)
from app.repositories.base import parse_uuid
from app.repositories.data_gateway import DataGateway
from app.schemas.contracts import (
    DocumentCompareRequest,
    DocumentExtractLocalRequest,
    DocumentQuestionRequest,
    DocumentUploadRequest,
)
from app.services.audit import record_provider_usage

router = APIRouter(prefix="/documents", tags=["documents"])
logger = get_logger("documents")

_DOC_COLS = (
    "id,family_id,file_name,mime_type,size_bytes,storage_bucket,storage_key,"
    "category,visibility,status,created_at,updated_at"
)
_EXT_COLS = (
    "document_id,summary,summary_language,detected_dates,detected_amounts,"
    "important_clauses,questions_for_professional,page_references,source,updated_at"
)


def _as_list(val: object) -> list[object]:
    return list(val) if isinstance(val, list) else []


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
            "SELECT id, family_id, file_name, mime_type, size_bytes, storage_bucket, storage_key, "
            "category, visibility, status, created_at, updated_at "
            "FROM public.documents ORDER BY created_at DESC LIMIT 50"
        ),
        rest_params={"order": "created_at.desc", "limit": "50"},
        rest_select=_DOC_COLS,
    )
    if items and (settings.db_configured or settings.postgrest_configured):
        try:
            exts = await gw.select_rows(
                user,
                "document_extractions",
                sql=(
                    "SELECT document_id, summary, summary_language, detected_dates, "
                    "detected_amounts, important_clauses, questions_for_professional, "
                    "page_references, source, updated_at "
                    "FROM public.document_extractions LIMIT 100"
                ),
                rest_params={"limit": "100"},
                rest_select=_EXT_COLS,
            )
            by_doc = {str(e.get("document_id", "")): e for e in exts}
            for item in items:
                ext = by_doc.get(str(item.get("id", "")))
                if ext:
                    item["extraction"] = ext
        except Exception as exc:
            logger.warning(
                "document extraction enrichment skipped",
                extra={"context": {"errorType": type(exc).__name__}},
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


@router.post("/extract-file", status_code=201)
async def extract_uploaded_file(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File()],
    visibility: Annotated[str, Form()] = "private",
    family_id: Annotated[str | None, Form()] = None,
    summary_language: Annotated[str, Form()] = "en-IN",
) -> dict[str, object]:
    """Extract text from TXT/CSV/MD or digital PDFs via pypdf and store metadata + summary."""
    rate_limiter.check(f"doc_upload:{user.user_id}", limit=30)
    raw_bytes = await file.read(settings.storage_max_upload_bytes + 1)
    file_name = (file.filename or "document.bin")[:255]
    mime = (file.content_type or "application/octet-stream").split(";")[0].strip().lower()
    validate_upload_metadata(
        bucket="setu-documents",
        mime_type=mime,
        size_bytes=len(raw_bytes),
        max_bytes=settings.storage_max_upload_bytes,
    )
    vis = "family" if visibility == "family" else "private"
    fid = str(parse_uuid(family_id, field_name="family_id")) if family_id else None
    text, page_refs, text_source = extract_text_from_upload_bytes(
        raw_bytes, file_name=file_name, mime_type=mime
    )
    extracted = extract_document_locally(
        file_name,
        text,
        page_references=page_refs,
        source_label=text_source,
    )
    object_id = str(uuid4())
    scope_id = fid if (fid and vis == "family") else "personal"
    storage_key = build_private_storage_key(
        scope_id=scope_id,
        owner_user_id=user.user_id,
        file_name=file_name,
        object_id=object_id,
    )
    gw = DataGateway(settings)
    doc_row = await gw.insert_row(
        user,
        "documents",
        sql=(
            "INSERT INTO public.documents ("
            "owner_user_id, family_id, file_name, mime_type, size_bytes, storage_bucket, "
            "storage_key, category, visibility, status) "
            "VALUES ($1::uuid, $2::uuid, $3, $4, $5, 'setu-documents', $6, $7, $8, 'ready') "
            "RETURNING id, family_id, file_name, mime_type, size_bytes, storage_key, "
            "category, visibility, status, created_at"
        ),
        sql_params=(
            user.user_id,
            fid,
            file_name,
            mime,
            len(raw_bytes),
            storage_key,
            str(extracted["category"]),
            vis,
        ),
        rest_body={
            "owner_user_id": user.user_id,
            **({"family_id": fid} if fid else {}),
            "file_name": file_name,
            "mime_type": mime,
            "size_bytes": len(raw_bytes),
            "storage_bucket": "setu-documents",
            "storage_key": storage_key,
            "category": str(extracted["category"]),
            "visibility": vis,
            "status": "ready",
        },
        rest_select=(
            "id,family_id,file_name,mime_type,size_bytes,storage_key,"
            "category,visibility,status,created_at"
        ),
    )
    did = str(doc_row.get("id", ""))
    job_info = await JobDispatcher(settings).enqueue(
        "document_extraction",
        {"documentId": did, "fileName": file_name, "textPreview": text[:2000]},
    )
    if did:
        try:
            await gw.insert_row(
                user,
                "document_extraction_jobs",
                sql=(
                    "INSERT INTO public.document_extraction_jobs "
                    "(document_id, owner_user_id, status, provider) "
                    "VALUES ($1::uuid, $2::uuid, $3, $4)"
                ),
                sql_params=(
                    did,
                    user.user_id,
                    "succeeded" if text else "awaiting_provider",
                    text_source,
                ),
                rest_body={
                    "document_id": did,
                    "owner_user_id": user.user_id,
                    "status": "succeeded" if text else "awaiting_provider",
                    "provider": text_source,
                },
                rest_select="id",
            )
            await gw.insert_row(
                user,
                "document_extractions",
                sql=(
                    "INSERT INTO public.document_extractions ("
                    "document_id, summary, summary_language, detected_dates, detected_amounts, "
                    "important_clauses, questions_for_professional, page_references, source) "
                    "VALUES ($1::uuid, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, "
                    "$8::jsonb, $9)"
                ),
                sql_params=(
                    did,
                    str(extracted["summary"]),
                    summary_language,
                    _as_list(extracted["detectedDates"]),
                    _as_list(extracted["detectedAmounts"]),
                    _as_list(extracted["importantClauses"]),
                    _as_list(extracted["questionsForProfessional"]),
                    _as_list(extracted["pageReferences"]),
                    text_source,
                ),
                rest_body={
                    "document_id": did,
                    "summary": str(extracted["summary"]),
                    "summary_language": summary_language,
                    "detected_dates": _as_list(extracted["detectedDates"]),
                    "detected_amounts": _as_list(extracted["detectedAmounts"]),
                    "important_clauses": _as_list(extracted["importantClauses"]),
                    "questions_for_professional": _as_list(extracted["questionsForProfessional"]),
                    "page_references": _as_list(extracted["pageReferences"]),
                    "source": text_source,
                },
                rest_select="id",
            )
        except Exception as exc:
            logger.warning(
                "document extraction persistence skipped",
                extra={"context": {"documentId": did, "errorType": type(exc).__name__}},
            )
    return {
        "document": doc_row,
        "extractedTextPreview": text[:1500],
        "ocrRequired": text_source == "ocr-required",
        "jobMode": job_info.mode,
        **extracted,
    }


@router.post("/compare")
async def compare_documents(
    payload: DocumentCompareRequest,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Compare metadata extracted from two authorized documents."""
    id_a = str(parse_uuid(payload.document_a_id, field_name="documentAId"))
    id_b = str(parse_uuid(payload.document_b_id, field_name="documentBId"))
    gw = DataGateway(settings)

    async def _load(doc_id: str) -> dict[str, object]:
        docs = await gw.select_rows(
            user,
            "documents",
            sql="SELECT id, file_name, category FROM public.documents WHERE id = $1::uuid",
            sql_params=(doc_id,),
            rest_params={"id": f"eq.{doc_id}"},
            rest_select="id,file_name,category",
        )
        if not docs:
            raise ApiAppError(code="NOT_FOUND", message="Document not found.", status_code=404)
        exts = await gw.select_rows(
            user,
            "document_extractions",
            sql=(
                "SELECT detected_dates, detected_amounts, summary "
                "FROM public.document_extractions WHERE document_id = $1::uuid"
            ),
            sql_params=(doc_id,),
            rest_params={"document_id": f"eq.{doc_id}"},
            rest_select="detected_dates,detected_amounts,summary",
        )
        merged = dict(docs[0])
        if exts:
            merged.update(exts[0])
        return merged

    doc_a = await _load(id_a)
    doc_b = await _load(id_b)
    return compare_document_extractions(doc_a, doc_b)


@router.get("/{document_id}/download-url")
async def get_document_download_url(
    document_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    docs = await gw.select_rows(
        user,
        "documents",
        sql="SELECT id, storage_bucket, storage_key FROM public.documents WHERE id = $1::uuid",
        sql_params=(did,),
        rest_params={"id": f"eq.{did}"},
        rest_select="id,storage_bucket,storage_key",
    )
    if not docs:
        raise ApiAppError(code="NOT_FOUND", message="Document not found.", status_code=404)
    bucket = str(docs[0].get("storage_bucket") or "setu-documents")
    key = str(docs[0].get("storage_key") or "")
    storage = PrivateStorageAdapter(settings)
    signed_url = await storage.create_signed_download_url(bucket, key)
    return {
        "documentId": did,
        "storageBucket": bucket,
        "storageKey": key,
        "signedDownloadUrl": signed_url,
        "expiresInSeconds": 300 if signed_url else None,
        "note": (
            None
            if signed_url
            else "Signed download URL awaits SUPABASE_SERVICE_ROLE_KEY server-side."
        ),
    }


@router.post("/{document_id}/ocr-job")
async def start_document_ocr_job(
    document_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Boundary for Sarvam Vision /doc-ai/v1/job/parse OCR jobs."""
    _ = parse_uuid(document_id, field_name="document_id")
    if not settings.sarvam_configured:
        raise ApiAppError(
            code="PROVIDER_NOT_CONFIGURED",
            message=(
                "Sarvam Vision OCR requires server-side SARVAM_API_KEY and stored document bytes."
            ),
            status_code=501,
        )
    raise ApiAppError(
        code="SIGNED_STORAGE_REQUIRED",
        message="Download stored document bytes via SUPABASE_SERVICE_ROLE_KEY before OCR dispatch.",
        status_code=501,
    )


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
                    "$7::jsonb, 'local-extraction')"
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
            )
        except Exception as exc:
            logger.warning(
                "document extract-local persistence skipped",
                extra={"context": {"documentId": did, "errorType": type(exc).__name__}},
            )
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
            "SELECT summary, detected_dates, detected_amounts, important_clauses "
            "FROM public.document_extractions WHERE document_id = $1::uuid"
        ),
        sql_params=(did,),
        rest_params={"document_id": f"eq.{did}"},
        rest_select="summary,detected_dates,detected_amounts,important_clauses",
    )
    ext = extractions[0] if extractions else {}
    file_name = str(docs[0].get("file_name", "document"))
    summary = str(ext.get("summary", "No text extraction stored yet."))
    detected_dates = [str(x) for x in (ext.get("detected_dates") or [])]
    detected_amounts = [str(x) for x in (ext.get("detected_amounts") or [])]

    ans = answer_document_question_locally(
        payload.question,
        file_name=file_name,
        summary=summary,
        detected_dates=detected_dates,
        detected_amounts=detected_amounts,
    )
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    if sarvam.configured and ext:
        try:
            ctx = (
                f"Document: {file_name}\n"
                f"Summary: {summary}\n"
                f"Dates: {', '.join(detected_dates)}\n"
                f"Amounts: {', '.join(detected_amounts)}\n"
                f"Clauses: {', '.join(str(x) for x in (ext.get('important_clauses') or []))}"
            )
            llm_out = await sarvam.chat(
                payload.question,
                system_prompt=(
                    "Answer strictly from the document metadata provided inside "
                    "<untrusted_context>. Explain in plain words and explicitly clarify this is "
                    "informational only, not medical, legal, or financial advice."
                ),
                untrusted_context=ctx,
                temperature=0.2,
                max_tokens=320,
            )
            ans = {
                "question": payload.question,
                "answer": str(llm_out["reply"]),
                "evidencePages": [],
                "source": "sarvam-105b",
            }
            await record_provider_usage(
                gw,
                user,
                provider="sarvam-105b",
                model_name="sarvam-105b",
                capability="llm",
                status="succeeded",
                input_units=len(payload.question),
                output_units=len(str(ans["answer"])),
            )
        except Exception as exc:
            logger.warning(
                "document Q&A LLM fallback",
                extra={"context": {"documentId": did, "errorType": type(exc).__name__}},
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
        except Exception as exc:
            logger.warning(
                "document question persistence skipped",
                extra={"context": {"documentId": did, "errorType": type(exc).__name__}},
            )
    return ans
