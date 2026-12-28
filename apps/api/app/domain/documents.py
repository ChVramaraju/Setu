"""Document Companion extraction, PDF parsing, comparison, and cautious Q&A."""

import io
import re
from typing import Literal

from pypdf import PdfReader

DocumentCategory = Literal[
    "insurance",
    "medical",
    "prescription",
    "bank",
    "pension",
    "utility",
    "identity",
    "notice",
    "general",
]

_DATE_RE = re.compile(
    r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|"
    r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b",
    re.IGNORECASE,
)
_AMOUNT_RE = re.compile(
    r"(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d{1,2})?",
    re.IGNORECASE,
)
_DEADLINE_LINE_RE = re.compile(
    r"[^\n.]{0,80}\b(?:due date|last date|deadline|expires?|renewal|valid till|pay by)\b"
    r"[^\n.]{0,80}",
    re.IGNORECASE,
)

_CATEGORY_KEYWORDS: list[tuple[DocumentCategory, tuple[str, ...]]] = [
    ("prescription", ("rx", "tablet", "capsule", "dosage", "morning", "night", "prescription")),
    ("medical", ("hospital", "clinic", "diagnosis", "lab", "blood", "report", "doctor", "scan")),
    ("insurance", ("policy", "premium", "sum assured", "nominee", "renewal", "lic", "insurance")),
    ("pension", ("pension", "ppo", "retirement", "annuity", "life certificate")),
    ("bank", ("account", "statement", "ifsc", "cheque", "deposit", "loan", "bank", "interest")),
    ("utility", ("electricity", "water bill", "gas bill", "broadband", "meter", "due date")),
    ("identity", ("aadhaar", "passport", "pan card", "voter", "driving licence", "license")),
    ("notice", ("notice", "compliance", "summons", "deadline", "authority", "tax")),
]

_QUESTIONS_BY_CATEGORY: dict[DocumentCategory, list[str]] = {
    "insurance": [
        "Is this renewal optional or mandatory to keep coverage active?",
        "What waiting periods, exclusions, or co-pay terms apply?",
    ],
    "medical": [
        "Which values are outside the normal reference range for this patient?",
        "What follow-up tests or timeline does the doctor recommend?",
    ],
    "prescription": [
        "Which medicines should be taken before vs. after meals?",
        "Are there any interactions or refill dates to track?",
    ],
    "bank": [
        "Are there recurring charges, penalties, or minimum-balance conditions?",
        "When does the interest rate or deposit mature?",
    ],
    "pension": [
        "Is a life certificate submission required before the next payout?",
        "Have all arrears and deductions been accounted for?",
    ],
    "utility": [
        "What is the last date to pay without a late fee?",
        "Does the billed usage match the previous meter reading?",
    ],
    "identity": [
        "Are the printed name, address, and date of birth accurate?",
        "Keep this copy private — only share redacted versions when requested.",
    ],
    "notice": [
        "Which official authority issued this notice and how can we verify it independently?",
        "What is the exact deadline for responding?",
    ],
    "general": [
        "Who issued this document and what action (if any) is requested?",
        "What key dates or obligations should the family note down?",
    ],
}


def classify_document(file_name: str, text: str) -> DocumentCategory:
    haystack = f"{file_name} {text}".lower()
    for category, keywords in _CATEGORY_KEYWORDS:
        if any(kw in haystack for kw in keywords):
            return category
    return "general"


def extract_text_from_upload_bytes(
    file_bytes: bytes,
    *,
    file_name: str,
    mime_type: str,
    max_pages: int = 20,
) -> tuple[str, list[dict[str, object]], str]:
    """Extract embedded text from TXT/CSV/MD or digital PDFs without external OCR."""
    lower_name = file_name.lower()
    if mime_type.startswith("text/") or lower_name.endswith((".txt", ".md", ".csv")):
        return (
            file_bytes.decode("utf-8", errors="replace")[:24_000],
            [{"page": 1, "method": "plain-text"}],
            "local-extraction",
        )
    if mime_type == "application/pdf" or lower_name.endswith(".pdf"):
        try:
            reader = PdfReader(io.BytesIO(file_bytes))
            parts: list[str] = []
            refs: list[dict[str, object]] = []
            for idx, page in enumerate(reader.pages[:max_pages], start=1):
                txt = (page.extract_text() or "").strip()
                if txt:
                    parts.append(txt)
                    refs.append({"page": idx, "chars": len(txt), "method": "pdf-text"})
            joined = "\n\n".join(parts)[:24_000]
            if not joined:
                return (
                    "",
                    [],
                    "ocr-required",
                )
            return joined, refs, "local-pdf-text"
        except Exception:
            return "", [], "ocr-required"
    return "", [], "ocr-required"


def extract_document_locally(
    file_name: str,
    text: str,
    *,
    page_references: list[dict[str, object]] | None = None,
    source_label: str = "local-extraction",
) -> dict[str, object]:
    """Deterministic local document metadata extraction (NOT legal/medical/financial advice)."""
    category = classify_document(file_name, text)
    dates = list(dict.fromkeys(_DATE_RE.findall(text)))[:12]
    amounts = list(dict.fromkeys(_AMOUNT_RE.findall(text)))[:12]
    deadlines = [m.strip()[:160] for m in dict.fromkeys(_DEADLINE_LINE_RE.findall(text))][:6]

    summary_parts = [f"Classified locally as '{category}' from visible text/filename."]
    if dates:
        summary_parts.append(f"Visible date(s): {', '.join(dates[:4])}.")
    if amounts:
        summary_parts.append(f"Visible amount(s): {', '.join(amounts[:4])}.")
    if deadlines:
        summary_parts.append(f"Deadline cue(s): {deadlines[0]}.")
    if not text.strip():
        summary_parts.append(
            "No embedded text found (likely a scanned PDF or image); Sarvam Vision OCR "
            "activates once SARVAM_API_KEY is configured."
        )
    summary_parts.append(
        "Informational only — verify details on the original document with a qualified advisor."
    )

    return {
        "category": category,
        "summary": " ".join(summary_parts),
        "detectedDates": dates,
        "detectedAmounts": amounts,
        "importantClauses": deadlines,
        "questionsForProfessional": _QUESTIONS_BY_CATEGORY[category],
        "pageReferences": page_references or [],
        "source": source_label,
    }


def answer_document_question_locally(
    question: str,
    *,
    file_name: str,
    summary: str,
    detected_dates: list[str],
    detected_amounts: list[str],
) -> dict[str, object]:
    q = question.lower()
    if any(k in q for k in ("date", "due", "renew", "when", "deadline", "expir")):
        answer = (
            f"Local extraction match for '{file_name}': visible date(s) — "
            f"{', '.join(detected_dates)}. Confirm on the original printed page."
            if detected_dates
            else f"No explicit date string was detected in '{file_name}'."
        )
    elif any(k in q for k in ("amount", "cost", "pay", "price", "premium", "fee", "rs", "inr")):
        answer = (
            f"Local extraction match for '{file_name}': visible amount(s) — "
            f"{', '.join(detected_amounts)}."
            if detected_amounts
            else f"No explicit currency amount was detected in '{file_name}'."
        )
    else:
        answer = (
            f"Local summary match for '{file_name}': {summary} "
            "(Informational only — not medical, legal, or financial advice.)"
        )
    return {
        "question": question,
        "answer": answer,
        "evidencePages": [],
        "source": "local-extraction",
    }


def _str_set(raw: object) -> set[str]:
    if not isinstance(raw, list):
        return set()
    return {str(item) for item in raw}


def compare_document_extractions(
    doc_a: dict[str, object],
    doc_b: dict[str, object],
) -> dict[str, object]:
    """Compare dates, amounts, clauses, and categories between two authorized documents."""
    dates_a = _str_set(doc_a.get("detected_dates"))
    dates_b = _str_set(doc_b.get("detected_dates"))
    amounts_a = _str_set(doc_a.get("detected_amounts"))
    amounts_b = _str_set(doc_b.get("detected_amounts"))
    cat_a = str(doc_a.get("category") or "general")
    cat_b = str(doc_b.get("category") or "general")

    highlights: list[str] = []
    if cat_a != cat_b:
        highlights.append(f"Categories differ: '{cat_a}' vs '{cat_b}'.")
    else:
        highlights.append(f"Both documents are categorized as '{cat_a}'.")
    if dates_a - dates_b:
        only_a = ", ".join(sorted(dates_a - dates_b)[:5])
        highlights.append(f"Dates only in first document: {only_a}.")
    if dates_b - dates_a:
        only_b = ", ".join(sorted(dates_b - dates_a)[:5])
        highlights.append(f"Dates only in second document: {only_b}.")
    if amounts_a - amounts_b:
        highlights.append(
            f"Amounts only in first document: {', '.join(sorted(amounts_a - amounts_b)[:5])}."
        )
    if amounts_b - amounts_a:
        highlights.append(
            f"Amounts only in second document: {', '.join(sorted(amounts_b - amounts_a)[:5])}."
        )
    if not (dates_a ^ dates_b) and not (amounts_a ^ amounts_b):
        highlights.append(
            "No numeric amount or date differences detected between extracted metadata."
        )

    return {
        "documentA": {
            "id": str(doc_a.get("id", "")),
            "fileName": str(doc_a.get("file_name", "")),
            "category": cat_a,
            "dates": sorted(dates_a),
            "amounts": sorted(amounts_a),
        },
        "documentB": {
            "id": str(doc_b.get("id", "")),
            "fileName": str(doc_b.get("file_name", "")),
            "category": cat_b,
            "dates": sorted(dates_b),
            "amounts": sorted(amounts_b),
        },
        "sharedDates": sorted(dates_a & dates_b),
        "sharedAmounts": sorted(amounts_a & amounts_b),
        "highlights": highlights,
        "disclaimer": (
            "Comparison covers extracted text metadata only — verify original printed pages "
            "with a qualified advisor."
        ),
    }
