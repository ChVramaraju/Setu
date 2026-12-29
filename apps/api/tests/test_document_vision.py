"""Tests for Sarvam Vision Doc-AI parsing, reading-order extraction, and multilingual summaries."""

import json

import httpx
import pytest

from app.domain.documents import (
    answer_document_question_locally,
    extract_document_locally,
    extract_text_from_vision_results,
    summarize_document_with_sarvam,
)
from app.integrations.sarvam import SarvamProvider


def test_extract_text_from_vision_results_orders_blocks() -> None:
    payload = {
        "job_id": "job-1",
        "status": "completed",
        "documents": [
            {
                "filename": "bill.pdf",
                "pages": [
                    {
                        "page_num": 1,
                        "blocks": [
                            {"reading_order": 2, "text": "Due date: 15 Jan 2027"},
                            {"reading_order": 1, "text": "Electricity Bill Rs 1,250"},
                            {"reading_order": 3, "text": "   "},
                        ],
                    }
                ],
            }
        ],
    }
    text, refs = extract_text_from_vision_results(payload)
    assert text == "Electricity Bill Rs 1,250\nDue date: 15 Jan 2027"
    assert refs == [{"page": 1, "chars": len(text), "method": "sarvam-vision"}]


def test_extract_text_from_vision_results_handles_empty() -> None:
    assert extract_text_from_vision_results(None) == ("", [])
    assert extract_text_from_vision_results({"documents": []}) == ("", [])


@pytest.mark.asyncio
async def test_parse_document_with_vision_lifecycle() -> None:
    calls: list[tuple[str, str]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((request.method, request.url.path))
        if request.url.path == "/doc-ai/v1/job/parse":
            return httpx.Response(201, json={"job_id": "j-123", "status": "pending"})
        if request.url.path == "/doc-ai/v1/job/j-123/status":
            return httpx.Response(
                200,
                json={"job_id": "j-123", "status": "completed", "usage": {"pages_total": 1}},
            )
        if request.url.path == "/doc-ai/v1/job/j-123/results":
            return httpx.Response(
                200,
                json={
                    "job_id": "j-123",
                    "status": "completed",
                    "documents": [
                        {
                            "pages": [
                                {
                                    "page_num": 1,
                                    "blocks": [
                                        {"reading_order": 1, "text": "Total payable Rs 450"}
                                    ],
                                }
                            ]
                        }
                    ],
                },
            )
        return httpx.Response(404)

    provider = SarvamProvider(
        "test-key",
        transport=httpx.MockTransport(handler),
        backoff_base_seconds=0.0,
    )
    out = await provider.parse_document_with_vision(
        b"%PDF-1.4 sample",
        filename="sample.pdf",
        mime_type="application/pdf",
        language_code="te-IN",
        max_wait_seconds=5.0,
        poll_interval_seconds=0.0,
    )
    assert out["status"] == "completed"
    assert out["jobId"] == "j-123"
    text, refs = extract_text_from_vision_results(out["results"])
    assert "Rs 450" in text
    assert refs[0]["method"] == "sarvam-vision"
    assert ("POST", "/doc-ai/v1/job/parse") in calls
    assert ("GET", "/doc-ai/v1/job/j-123/status") in calls
    assert ("GET", "/doc-ai/v1/job/j-123/results") in calls


@pytest.mark.asyncio
async def test_summarize_document_uses_requested_locale() -> None:
    seen_body: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal seen_body
        seen_body = json.loads(request.content.decode("utf-8"))
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": "ఇది ₹1,250 విద్యుత్ బిల్లు. గడువు తేదీ 15 జనవరి 2027."
                        }
                    }
                ]
            },
        )

    provider = SarvamProvider(
        "test-key",
        transport=httpx.MockTransport(handler),
        backoff_base_seconds=0.0,
    )
    summary, source = await summarize_document_with_sarvam(
        provider,
        file_name="bill.pdf",
        text="Electricity bill Rs 1,250 due 15 Jan 2027",
        category="utility",
        detected_dates=["15 Jan 2027"],
        detected_amounts=["Rs 1,250"],
        summary_language="te-IN",
        fallback_summary="Local fallback",
    )
    assert source == "sarvam-105b"
    assert "₹1,250" in summary
    sys_msg = seen_body["messages"][0]["content"]  # type: ignore[index]
    assert "Telugu" in sys_msg
    assert "te-IN" in sys_msg
    assert "untrusted_context" in sys_msg


def test_utility_bill_dates_and_amount_due_qa() -> None:
    ext = extract_document_locally(
        "E2E-FINAL-Electricity-Bill.txt",
        "Electricity Bill Total Amount Rs 2,450 Due date 25 Jan 2027. Account meter reading 1420.",
    )
    assert ext["category"] == "utility"
    assert "25 Jan 2027" in ext["detectedDates"]  # type: ignore[operator]
    assert "Rs 2,450" in ext["detectedAmounts"]  # type: ignore[operator]
    ans = answer_document_question_locally(
        "What is the amount due?",
        file_name="E2E-FINAL-Electricity-Bill.txt",
        summary=str(ext["summary"]),
        detected_dates=[str(x) for x in ext["detectedDates"]],  # type: ignore[attr-defined]
        detected_amounts=[str(x) for x in ext["detectedAmounts"]],  # type: ignore[attr-defined]
    )
    assert "Rs 2,450" in str(ans["answer"])

