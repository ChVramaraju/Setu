import re
from typing import Literal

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


def extract_document_locally(file_name: str, text: str) -> dict[str, object]:
    """Deterministic local document metadata extraction (NOT legal/medical/financial advice)."""
    category = classify_document(file_name, text)
    dates = list(dict.fromkeys(_DATE_RE.findall(text)))[:12]
    amounts = list(dict.fromkeys(_AMOUNT_RE.findall(text)))[:12]

    summary_parts = [
        f"Classified locally as '{category}' from visible text/filename.",
    ]
    if dates:
        summary_parts.append(f"Visible date(s): {', '.join(dates[:4])}.")
    if amounts:
        summary_parts.append(f"Visible amount(s): {', '.join(amounts[:4])}.")
    if not text.strip():
        summary_parts.append(
            "No plain text supplied yet; server-side OCR activates when vision provider is enabled."
        )
    summary_parts.append(
        "Informational only — verify details on the original document with a qualified advisor."
    )

    return {
        "category": category,
        "summary": " ".join(summary_parts),
        "detectedDates": dates,
        "detectedAmounts": amounts,
        "importantClauses": [],
        "questionsForProfessional": _QUESTIONS_BY_CATEGORY[category],
        "pageReferences": [],
        "source": "local-extraction",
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
