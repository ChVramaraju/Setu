import re
from typing import Literal
from urllib.parse import urlparse

from app.schemas.contracts import ScamAnalysisRequest, ScamAnalysisResponse

_URGENCY_RE = re.compile(
    r"\b(urgent|immediately|blocked|suspended|kyc|arrest|digital arrest|police|frozen|expire)\b",
    re.IGNORECASE,
)
_CREDENTIAL_RE = re.compile(
    r"\b(otp|pin|cvv|password|passcode|mpin|card number|upi pin)\b",
    re.IGNORECASE,
)
_PRIZE_RE = re.compile(r"\b(lottery|won|prize|gift|refund|cashback|free money)\b", re.IGNORECASE)
_SHORT_URL_RE = re.compile(r"(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy)", re.IGNORECASE)


def analyze_scam_heuristically(payload: ScamAnalysisRequest) -> ScamAnalysisResponse:
    """Deterministic local warning-sign checklist (NOT a definitive fraud verdict)."""
    combined = " ".join(part for part in [payload.text or "", payload.url or ""] if part).strip()
    if not combined and not payload.screenshot_file_name:
        return ScamAnalysisResponse(
            riskCategory="unable_to_determine",
            indicators=["No text or URL was supplied for review."],
            explanation=(
                "We cannot evaluate an empty submission. Paste the message text "
                "(remove real OTPs, account numbers, or passwords first)."
            ),
            safeNextSteps=[
                "Never share OTPs, PINs, CVVs, or passwords over calls or messages.",
                "Verify requests directly using an official bank or government number.",
            ],
            analysisSource="local-heuristic",
        )

    indicators: list[str] = []
    score = 0

    if _CREDENTIAL_RE.search(combined):
        indicators.append("Mentions sensitive credentials (OTP, PIN, CVV, or password).")
        score += 3
    if _URGENCY_RE.search(combined):
        indicators.append("Uses urgency, fear, or threat language (blocking, KYC, arrest).")
        score += 2
    if _PRIZE_RE.search(combined):
        indicators.append("Promises unexpected prizes, refunds, or lottery winnings.")
        score += 2

    if payload.url:
        parsed = urlparse(payload.url)
        if parsed.scheme == "http":
            indicators.append("Link uses unencrypted HTTP rather than HTTPS.")
            score += 1
        if _SHORT_URL_RE.search(parsed.netloc):
            indicators.append("Uses a shortened URL that hides the true destination.")
            score += 2
        if "@" in payload.url:
            indicators.append("URL contains '@' which can disguise the real domain.")
            score += 2

    category: Literal["low_risk", "needs_attention", "high_risk", "unable_to_determine"]
    if score >= 3:
        category = "high_risk"
        explanation = (
            "Multiple common scam warning signs were detected. Automated checks cannot "
            "provide a definitive fraud verdict — treat this carefully and verify independently."
        )
    elif score >= 1:
        category = "needs_attention"
        explanation = (
            "Some cautious signals were found. Pause before clicking links or sending money, "
            "and confirm through a trusted official channel."
        )
    else:
        category = "low_risk"
        explanation = (
            "No common keyword-based warning signs matched locally. Stay cautious because "
            "novel scams may not match simple checklists."
        )
        indicators.append("No urgency, credential-request, or shortened-link pattern matched.")

    return ScamAnalysisResponse(
        riskCategory=category,
        indicators=indicators,
        explanation=explanation,
        safeNextSteps=[
            "Do not click unfamiliar links or install remote-access apps.",
            "Do not share OTPs, UPI PINs, or card details with callers.",
            "Verify directly through the official website, app, or helpline.",
            "Check with a trusted family member before acting on urgent requests.",
        ],
        analysisSource="local-heuristic",
    )
