from typing import Annotated
from uuid import uuid4

import httpx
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
    extract_text_from_vision_results,
    summarize_document_with_sarvam,
)
from app.integrations.jobs import JobDispatcher
from app.integrations.language import language_instruction_for_llm
from app.integrations.sarvam import SarvamProvider
from app.integrations.storage import (
    PrivateStorageAdapter,
    build_private_storage_key,
    is_private_family_object_key,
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
            job_provider_by_doc: dict[str, str] = {}
            try:
                jobs = await gw.select_rows(
                    user,
                    "document_extraction_jobs",
                    sql=(
                        "SELECT document_id, provider, status, created_at "
                        "FROM public.document_extraction_jobs "
                        "ORDER BY created_at DESC LIMIT 200"
                    ),
                    rest_params={"order": "created_at.desc", "limit": "200"},
                    rest_select="document_id,provider,status,created_at",
                )
                for job in jobs:
                    jdid = str(job.get("document_id", ""))
                    jprov = job.get("provider")
                    if (
                        jdid
                        and jdid not in job_provider_by_doc
                        and isinstance(jprov, str)
                        and jprov
                    ):
                        job_provider_by_doc[jdid] = jprov
            except Exception as exc:
                logger.warning(
                    "document extraction job enrichment skipped",
                    extra={"context": {"errorType": type(exc).__name__}},
                )
            for item in items:
                doc_id_str = str(item.get("id", ""))
                ext = by_doc.get(doc_id_str)
                if ext:
                    item["extraction"] = ext
                if doc_id_str in job_provider_by_doc:
                    item["extraction_provider"] = job_provider_by_doc[doc_id_str]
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


def _is_deletable_document_key(key: str, *, owner_user_id: str, family_id: str | None) -> bool:
    if not key or ".." in key.split("/") or "\\" in key:
        return False
    if family_id and is_private_family_object_key(
        key, family_id=family_id, owner_user_id=owner_user_id
    ):
        return True
    parts = key.split("/")
    return (
        len(parts) >= 3
        and parts[0] == "personal"
        and parts[1].lower() == owner_user_id.lower()
        and all(bool(p) for p in parts)
    )


@router.post("/extract-file", status_code=201)
async def extract_uploaded_file(
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
    file: Annotated[UploadFile, File()],
    visibility: Annotated[str, Form()] = "private",
    family_id: Annotated[str | None, Form()] = None,
    summary_language: Annotated[str, Form()] = "en-IN",
) -> dict[str, object]:
    """Store file privately under caller RLS, extract via pypdf or Sarvam Vision OCR,
    and write a plain-language summary in `summary_language` (Sarvam 105B when configured)."""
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

    sarvam = SarvamProvider(
        settings.sarvam_api_key, base_url=settings.sarvam_base_url, timeout_seconds=35.0
    )
    ocr_job_id: str | None = None
    ocr_latency_ms: int | None = None
    gw = DataGateway(settings)

    # Prefer Sarvam Vision OCR for scanned PDFs and multilingual images when configured.
    should_run_vision = sarvam.configured and (
        text_source == "ocr-required" or mime.startswith("image/")
    )
    if should_run_vision:
        try:
            vision = await sarvam.parse_document_with_vision(
                raw_bytes,
                filename=file_name,
                mime_type=mime,
                language_code=summary_language or "en-IN",
                output_format="md",
                max_wait_seconds=24.0,
                poll_interval_seconds=1.5,
            )
            ocr_job_id = str(vision.get("jobId")) if vision.get("jobId") else None
            ocr_latency_ms = (
                int(vision["latencyMs"]) if isinstance(vision.get("latencyMs"), int) else None
            )
            if vision.get("status") in ("completed", "partially_completed", "partiallycompleted"):
                v_text, v_refs = extract_text_from_vision_results(vision.get("results"))
                if v_text:
                    text = v_text
                    page_refs = v_refs
                    text_source = "sarvam-vision"
            await record_provider_usage(
                gw,
                user,
                provider="sarvam-vision",
                model_name="sarvam-vision",
                capability="ocr",
                status="succeeded" if text_source == "sarvam-vision" else str(vision.get("status")),
                family_id=fid,
                input_units=len(raw_bytes),
                output_units=len(text),
                latency_ms=ocr_latency_ms,
            )
        except Exception as exc:
            logger.warning(
                "sarvam vision ocr fallback",
                extra={"context": {"errorType": type(exc).__name__}},
            )

    extracted = extract_document_locally(
        file_name,
        text,
        page_references=page_refs,
        source_label=text_source,
    )
    summary_source = text_source
    if sarvam.configured and text.strip():
        ai_summary, ai_src = await summarize_document_with_sarvam(
            sarvam,
            file_name=file_name,
            text=text,
            category=str(extracted["category"]),
            detected_dates=[str(d) for d in _as_list(extracted["detectedDates"])],
            detected_amounts=[str(a) for a in _as_list(extracted["detectedAmounts"])],
            summary_language=summary_language,
            fallback_summary=str(extracted["summary"]),
        )
        if ai_src == "sarvam-105b":
            extracted["summary"] = ai_summary
            summary_source = "sarvam-105b" if text_source == "local-extraction" else text_source
            extracted["source"] = summary_source
            await record_provider_usage(
                gw,
                user,
                provider="sarvam-105b",
                model_name="sarvam-105b",
                capability="llm",
                status="succeeded",
                family_id=fid,
                input_units=min(len(text), 5000),
                output_units=len(ai_summary),
            )

    object_id = str(uuid4())
    scope_id = fid if (fid and vis == "family") else "personal"
    storage_key = build_private_storage_key(
        scope_id=scope_id,
        owner_user_id=user.user_id,
        file_name=file_name,
        object_id=object_id,
    )

    # Persist real bytes in private Storage under caller JWT & RLS (no service-role needed).
    storage_uploaded = False
    storage_error: str | None = None
    if settings.postgrest_configured and user.raw_token:
        storage = PrivateStorageAdapter(settings)
        try:
            await storage.upload_object_as_user(
                "setu-documents",
                storage_key,
                raw_bytes,
                mime_type=mime,
                user_jwt=user.raw_token,
            )
            storage_uploaded = True
        except ApiAppError as exc:
            storage_error = exc.code
            logger.warning(
                "private document storage upload failed",
                extra={"context": {"code": exc.code, "status": exc.status_code}},
            )

    # Schema CHECK allows: ready | uploading | processing | completed | failed.
    doc_status = "completed" if text.strip() else ("processing" if ocr_job_id else "ready")
    doc_row = await gw.insert_row(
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
            file_name,
            mime,
            len(raw_bytes),
            storage_key,
            str(extracted["category"]),
            vis,
            doc_status,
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
            "status": doc_status,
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
    if text_source == "sarvam-vision" and summary_source == "sarvam-105b":
        job_provider = "sarvam-vision+sarvam-105b"
    elif ocr_job_id or text_source == "sarvam-vision":
        job_provider = "sarvam-vision"
    elif summary_source != text_source and sarvam.configured and text.strip():
        job_provider = "sarvam-105b"
    elif extracted.get("source") == "sarvam-105b":
        job_provider = "sarvam-105b"
    else:
        job_provider = text_source
    # Schema CHECK allows: queued | processing | succeeded | failed | cancelled.
    job_status = "succeeded" if text.strip() else "queued"
    # Schema CHECK allows: sarvam-vision | local-extraction | illustrative-demo.
    db_ext_source = "sarvam-vision" if text_source == "sarvam-vision" else "local-extraction"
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
                sql_params=(did, user.user_id, job_status, job_provider),
                rest_body={
                    "document_id": did,
                    "owner_user_id": user.user_id,
                    "status": job_status,
                    "provider": job_provider,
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
                    db_ext_source,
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
                    "source": db_ext_source,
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
        "ocrJobId": ocr_job_id,
        "storageUploaded": storage_uploaded,
        "storageError": storage_error,
        "storageKey": storage_key,
        "summaryLanguage": summary_language,
        "summarySource": "sarvam-105b" if summary_source == "sarvam-105b" else (
            "sarvam-vision+sarvam-105b"
            if text_source == "sarvam-vision" and sarvam.configured
            else summary_source
        ),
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
    signed_url = None
    if settings.postgrest_configured and user.raw_token:
        signed_url = await storage.create_signed_download_url_as_user(
            bucket, key, user_jwt=user.raw_token, expires_in_seconds=300
        )
    if not signed_url and settings.storage_signing_configured:
        signed_url = await storage.create_signed_download_url(
            bucket, key, expires_in_seconds=300
        )
    return {
        "documentId": did,
        "storageBucket": bucket,
        "storageKey": key,
        "signedDownloadUrl": signed_url,
        "expiresInSeconds": 300 if signed_url else None,
        "note": (
            None
            if signed_url
            else "No stored file bytes found in private Storage for this document."
        ),
    }


@router.post("/{document_id}/ocr-job")
async def start_document_ocr_job(
    document_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    """Run Sarvam Vision /doc-ai/v1/job/parse OCR on stored private document bytes."""
    did = str(parse_uuid(document_id, field_name="document_id"))
    if not settings.sarvam_configured:
        raise ApiAppError(
            code="PROVIDER_NOT_CONFIGURED",
            message="Sarvam Vision OCR requires server-side SARVAM_API_KEY.",
            status_code=501,
        )
    gw = DataGateway(settings)
    docs = await gw.select_rows(
        user,
        "documents",
        sql=(
            "SELECT id, family_id, file_name, mime_type, storage_bucket, storage_key "
            "FROM public.documents WHERE id = $1::uuid"
        ),
        sql_params=(did,),
        rest_params={"id": f"eq.{did}"},
        rest_select="id,family_id,file_name,mime_type,storage_bucket,storage_key",
    )
    if not docs:
        raise ApiAppError(code="NOT_FOUND", message="Document not found.", status_code=404)
    doc = docs[0]
    bucket = str(doc.get("storage_bucket") or "setu-documents")
    key = str(doc.get("storage_key") or "")
    file_name = str(doc.get("file_name") or "document.pdf")
    mime_type = str(doc.get("mime_type") or "application/pdf")
    storage = PrivateStorageAdapter(settings)
    signed_url = await storage.create_signed_download_url_as_user(
        bucket, key, user_jwt=user.raw_token, expires_in_seconds=120
    )
    if not signed_url:
        raise ApiAppError(
            code="DOCUMENT_BYTES_NOT_FOUND",
            message="Stored file bytes were not found in private Storage. Re-upload the file.",
            status_code=404,
        )
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(signed_url)
    if resp.status_code >= 400 or not resp.content:
        raise ApiAppError(
            code="STORAGE_READ_FAILED",
            message="Could not download stored document bytes for OCR.",
            status_code=502,
            retryable=True,
        )
    sarvam = SarvamProvider(
        settings.sarvam_api_key, base_url=settings.sarvam_base_url, timeout_seconds=35.0
    )
    vision = await sarvam.parse_document_with_vision(
        resp.content,
        filename=file_name,
        mime_type=mime_type,
        language_code="en-IN",
        output_format="md",
        max_wait_seconds=24.0,
        poll_interval_seconds=1.5,
    )
    v_text, v_refs = extract_text_from_vision_results(vision.get("results"))
    if not v_text:
        return {
            "documentId": did,
            "jobId": vision.get("jobId"),
            "status": vision.get("status", "pending"),
            "provider": "sarvam-vision",
            "extractedChars": 0,
        }
    extracted = extract_document_locally(
        file_name, v_text, page_references=v_refs, source_label="sarvam-vision"
    )
    try:
        await gw.insert_row(
            user,
            "document_extraction_jobs",
            sql=(
                "INSERT INTO public.document_extraction_jobs "
                "(document_id, owner_user_id, status, provider) "
                "VALUES ($1::uuid, $2::uuid, 'succeeded', 'sarvam-vision')"
            ),
            sql_params=(did, user.user_id),
            rest_body={
                "document_id": did,
                "owner_user_id": user.user_id,
                "status": "succeeded",
                "provider": "sarvam-vision",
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
                "VALUES ($1::uuid, $2, 'en-IN', $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, "
                "$7::jsonb, 'sarvam-vision')"
            ),
            sql_params=(
                did,
                str(extracted["summary"]),
                _as_list(extracted["detectedDates"]),
                _as_list(extracted["detectedAmounts"]),
                _as_list(extracted["importantClauses"]),
                _as_list(extracted["questionsForProfessional"]),
                _as_list(extracted["pageReferences"]),
            ),
            rest_body={
                "document_id": did,
                "summary": str(extracted["summary"]),
                "summary_language": "en-IN",
                "detected_dates": _as_list(extracted["detectedDates"]),
                "detected_amounts": _as_list(extracted["detectedAmounts"]),
                "important_clauses": _as_list(extracted["importantClauses"]),
                "questions_for_professional": _as_list(extracted["questionsForProfessional"]),
                "page_references": _as_list(extracted["pageReferences"]),
                "source": "sarvam-vision",
            },
            rest_select="id",
        )
    except Exception as exc:
        logger.warning(
            "ocr job persistence skipped",
            extra={"context": {"documentId": did, "errorType": type(exc).__name__}},
        )
    return {
        "documentId": did,
        "jobId": vision.get("jobId"),
        "status": "completed",
        "provider": "sarvam-vision",
        "extractedChars": len(v_text),
        **extracted,
    }


@router.delete("/{document_id}")
async def delete_document(
    document_id: str,
    user: Annotated[AuthenticatedUser, Depends(require_auth)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> dict[str, object]:
    did = str(parse_uuid(document_id, field_name="document_id"))
    gw = DataGateway(settings)
    existing = await gw.select_rows(
        user,
        "documents",
        sql=(
            "SELECT id, family_id, storage_bucket, storage_key FROM public.documents "
            "WHERE id = $1::uuid AND owner_user_id = $2::uuid"
        ),
        sql_params=(did, user.user_id),
        rest_params={"id": f"eq.{did}", "owner_user_id": f"eq.{user.user_id}"},
        rest_select="id,family_id,storage_bucket,storage_key",
    )
    deleted = await gw.delete_rows(
        user,
        "documents",
        sql="DELETE FROM public.documents WHERE id = $1::uuid AND owner_user_id = $2::uuid",
        sql_params=(did, user.user_id),
        rest_params={"id": f"eq.{did}", "owner_user_id": f"eq.{user.user_id}"},
    )
    if not deleted:
        raise ApiAppError(code="NOT_FOUND", message="Document not found.", status_code=404)

    cleanup_status = "none"
    if existing and settings.postgrest_configured and user.raw_token:
        bucket = str(existing[0].get("storage_bucket") or "setu-documents")
        key = str(existing[0].get("storage_key") or "")
        fam_id = str(existing[0]["family_id"]) if existing[0].get("family_id") else None
        if _is_deletable_document_key(key, owner_user_id=user.user_id, family_id=fam_id):
            storage = PrivateStorageAdapter(settings)
            try:
                cleanup_status = await storage.delete_object_as_user(
                    bucket, key, user_jwt=user.raw_token
                )
            except ApiAppError as exc:
                cleanup_status = "failed"
                logger.warning(
                    "document storage cleanup failed",
                    extra={"context": {"documentId": did, "code": exc.code}},
                )
    return {"deleted": True, "id": did, "storageCleanup": cleanup_status}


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
    sarvam = SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)
    summary_source = "local-extraction"
    if sarvam.configured and payload.text.strip():
        ai_summary, ai_src = await summarize_document_with_sarvam(
            sarvam,
            file_name=payload.file_name,
            text=payload.text,
            category=str(extracted["category"]),
            detected_dates=[str(d) for d in _as_list(extracted["detectedDates"])],
            detected_amounts=[str(a) for a in _as_list(extracted["detectedAmounts"])],
            summary_language=payload.summary_language,
            fallback_summary=str(extracted["summary"]),
        )
        if ai_src == "sarvam-105b":
            extracted["summary"] = ai_summary
            summary_source = "sarvam-105b"
            extracted["source"] = summary_source
    if settings.db_configured or settings.postgrest_configured:
        # Schema CHECK on document_extractions.source allows only sarvam-vision|local-extraction.
        db_ext_source = "local-extraction"
        try:
            await gw.insert_row(
                user,
                "document_extraction_jobs",
                sql=(
                    "INSERT INTO public.document_extraction_jobs "
                    "(document_id, owner_user_id, status, provider) "
                    "VALUES ($1::uuid, $2::uuid, 'succeeded', $3)"
                ),
                sql_params=(did, user.user_id, summary_source),
                rest_body={
                    "document_id": did,
                    "owner_user_id": user.user_id,
                    "status": "succeeded",
                    "provider": summary_source,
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
                    str(extracted.get("summary", "")),
                    payload.summary_language,
                    _as_list(extracted.get("detectedDates")),
                    _as_list(extracted.get("detectedAmounts")),
                    _as_list(extracted.get("importantClauses")),
                    _as_list(extracted.get("questionsForProfessional")),
                    _as_list(extracted.get("pageReferences")),
                    db_ext_source,
                ),
                rest_body={
                    "document_id": did,
                    "summary": str(extracted.get("summary", "")),
                    "summary_language": payload.summary_language,
                    "detected_dates": _as_list(extracted.get("detectedDates")),
                    "detected_amounts": _as_list(extracted.get("detectedAmounts")),
                    "important_clauses": _as_list(extracted.get("importantClauses")),
                    "questions_for_professional": _as_list(
                        extracted.get("questionsForProfessional")
                    ),
                    "page_references": _as_list(extracted.get("pageReferences")),
                    "source": db_ext_source,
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
                    "informational only, not medical, legal, or financial advice. "
                    f"{language_instruction_for_llm(payload.language)}"
                ),
                untrusted_context=ctx,
                temperature=0.2,
                max_tokens=360,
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
