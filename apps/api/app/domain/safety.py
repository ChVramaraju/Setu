"""Scam Shield analysis: sensitive-data redaction + link/sender heuristics + Sarvam-105B."""

import json
import re
from typing import Literal
from urllib.parse import urlparse

from app.integrations.sarvam import SarvamProvider
from app.schemas.contracts import ScamAnalysisRequest, ScamAnalysisResponse

_URGENCY_RE = re.compile(
    r"\b(urgent|immediately|blocked|suspended|kyc|arrest|digital arrest|police|frozen|expire|"
    r"final notice|act now|24 hours|deactivate)\b",
    re.IGNORECASE,
)
_CREDENTIAL_RE = re.compile(
    r"\b(otp|pin|cvv|password|passcode|mpin|card number|upi pin|netbanking|atm pin)\b",
    re.IGNORECASE,
)
_PRIZE_RE = re.compile(
    r"\b(lottery|won|prize|gift|refund|cashback|free money|lucky draw|jackpot)\b",
    re.IGNORECASE,
)
_SHORT_URL_RE = re.compile(
    r"(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy|is\.gd|shorturl\.at)", re.IGNORECASE
)
_IP_HOST_RE = re.compile(r"^\d{1,3}(?:\.\d{1,3}){3}$")
_RISKY_TLDS = (".xyz", ".top", ".click", ".tk", ".ml", ".zip", ".buzz", ".shop")
_BRAND_KEYWORDS = ("sbi", "hdfc", "icici", "axis", "paytm", "upi", "kyc", "incometax", "gov")
_OFFICIAL_SUFFIXES = (".gov.in", ".nic.in", ".sbi.co.in", ".hdfcbank.com", ".icicibank.com")
_SENSITIVE_DIGITS_RE = re.compile(r"\b\d{4,}\b")
_CARD_LIKE_RE = re.compile(r"\b(?:\d[\s\-]?){12,19}\b")
_UPI_PIN_RE = re.compile(r"(otp|pin|cvv|mpin|passcode)[\s:=]*\S+", re.IGNORECASE)

_DEFAULT_NEXT_STEPS = [
    "Do not click unfamiliar links or install remote-access apps.",
    "Do not share OTPs, UPI PINs, or card details with callers.",
    "Verify directly through the official website, app, or helpline.",
    "Check with a trusted family member before acting on urgent requests.",
]


def redact_sensitive_payload(raw: str) -> str:
    """Minimize sensitive credentials before sending externally or storing excerpts."""
    step1 = _CARD_LIKE_RE.sub("[REDACTED_NUMBER]", raw)
    step2 = _UPI_PIN_RE.sub(r"\1 [REDACTED]", step1)
    return _SENSITIVE_DIGITS_RE.sub("[REDACTED]", step2)


def _inspect_url(url: str) -> tuple[list[str], int]:
    indicators: list[str] = []
    score = 0
    try:
        parsed = urlparse(url if "://" in url else f"http://{url}")
    except ValueError:
        return ["Link format could not be parsed cleanly."], 1
    host = (parsed.hostname or "").lower()
    if parsed.scheme == "http":
        indicators.append("Link uses unencrypted HTTP rather than HTTPS.")
        score += 1
    if _SHORT_URL_RE.search(host):
        indicators.append("Uses a shortened URL that hides the true destination.")
        score += 2
    if "@" in url:
        indicators.append("URL contains '@' which can disguise the real domain.")
        score += 2
    if _IP_HOST_RE.match(host):
        indicators.append("Link points directly to a numeric IP address instead of a brand domain.")
        score += 3
    if "xn--" in host:
        indicators.append("Domain uses punycode ('xn--'), which can mimic legitimate spelling.")
        score += 2
    if any(host.endswith(tld) for tld in _RISKY_TLDS):
        indicators.append("Domain uses a top-level extension commonly seen in phishing campaigns.")
        score += 2
    if any(b in host for b in _BRAND_KEYWORDS) and not any(
        host.endswith(sfx) or host == sfx.lstrip(".") for sfx in _OFFICIAL_SUFFIXES
    ):
        indicators.append(
            "Domain mentions banking/KYC/gov terms without matching a standard official host."
        )
        score += 2
    return indicators, score


def analyze_scam_heuristically(payload: ScamAnalysisRequest) -> ScamAnalysisResponse:
    """Deterministic warning-sign checklist (NEVER a definitive fraud verdict)."""
    combined = " ".join(part for part in [payload.text or "", payload.url or ""] if part).strip()
    sender = getattr(payload, "sender", None) or ""
    channel = getattr(payload, "channel", None) or ""

    if not combined and not payload.screenshot_file_name:
        return ScamAnalysisResponse(
            riskCategory="unable_to_determine",
            confidence=0.2,
            indicators=["No text or URL was supplied for review."],
            explanation=(
                "We cannot evaluate an empty submission. Paste the message text "
                "(remove real OTPs, account numbers, or passwords first)."
            ),
            safeNextSteps=_DEFAULT_NEXT_STEPS[:2],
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

    # Check both explicit url field and inline URLs embedded in message text.
    urls_to_check: list[str] = []
    if payload.url:
        urls_to_check.append(payload.url)
    inline_urls = re.findall(r"https?://[^\s<>]+", payload.text or "")
    urls_to_check.extend(inline_urls[:3])
    for u in dict.fromkeys(urls_to_check):
        url_notes, url_pts = _inspect_url(u)
        indicators.extend(url_notes)
        score += url_pts

    if sender:
        s_low = sender.strip().lower()
        if channel == "sms" and re.match(r"^\+?\d{10,13}$", s_low):
            indicators.append(
                "Message claims an official context from a personal numeric sender ID."
            )
            score += 1
        elif "@" in s_low and any(
            free in s_low for free in ("@gmail.com", "@yahoo.com", "@hotmail.com")
        ) and any(k in combined.lower() for k in ("bank", "kyc", "income tax", "police", "court")):
            indicators.append("Official-sounding notice sent from a free personal email address.")
            score += 2

    category: Literal["low_risk", "needs_attention", "high_risk", "unable_to_determine"]
    if score >= 3:
        category = "high_risk"
        confidence = min(0.92, round(0.62 + score * 0.05, 2))
        explanation = (
            "Multiple common scam warning signs were detected. Automated checks cannot "
            "provide a definitive fraud verdict — treat this carefully and verify independently."
        )
    elif score >= 1:
        category = "needs_attention"
        confidence = min(0.75, round(0.5 + score * 0.08, 2))
        explanation = (
            "Some cautious signals were found. Pause before clicking links or sending money, "
            "and confirm through a trusted official channel."
        )
    else:
        category = "low_risk"
        confidence = 0.55
        explanation = (
            "No common keyword or link-based warning signs matched locally. Stay cautious because "
            "novel scams may not match simple checklists."
        )
        indicators.append("No urgency, credential-request, or suspicious-link pattern matched.")

    return ScamAnalysisResponse(
        riskCategory=category,
        confidence=confidence,
        indicators=list(dict.fromkeys(indicators)),
        explanation=explanation,
        safeNextSteps=_DEFAULT_NEXT_STEPS,
        analysisSource="local-heuristic",
    )


async def analyze_scam_with_model(
    payload: ScamAnalysisRequest,
    sarvam: SarvamProvider,
) -> ScamAnalysisResponse:
    """Model-backed Scam Shield check on REDACTED input, with safe heuristic fallback."""
    baseline = analyze_scam_heuristically(payload)
    if not sarvam.configured or baseline.risk_category == "unable_to_determine":
        return baseline

    redacted_text = redact_sensitive_payload((payload.text or "").strip())[:3000]
    safe_url = (payload.url or "")[:400]
    sender = (getattr(payload, "sender", None) or "")[:120]
    channel = (getattr(payload, "channel", None) or "")[:40]
    context_blob = (
        f"Channel: {channel or 'unknown'}\n"
        f"Sender: {sender or 'unspecified'}\n"
        f"URL: {safe_url or 'none'}\n"
        f"Message (digit-redacted): {redacted_text}\n"
        f"Heuristic hints: {', '.join(baseline.indicators)}"
    )
    try:
        out = await sarvam.chat(
            "Evaluate scam warning signs and return strict JSON ONLY with keys: "
            "riskCategory (low_risk|needs_attention|high_risk|unable_to_determine), "
            "confidence (0.0-1.0), indicators (string array), explanation (string, never claim "
            "a definitive fraud verdict), safeNextSteps (string array).",
            system_prompt=(
                "You are Setu's cautious Scam Shield classifier. Never state definitive fraud "
                "verdicts and never request OTPs, PINs, or account credentials."
            ),
            untrusted_context=context_blob,
            model="sarvam-105b-conversations",
            temperature=0.1,
            max_tokens=420,
        )
        raw_reply = str(out.get("reply", "")).strip()
        match = re.search(r"\{.*\}", raw_reply, re.DOTALL)
        if not match:
            return baseline
        parsed = json.loads(match.group(0))
        risk = str(parsed.get("riskCategory", baseline.risk_category))
        if risk not in ("low_risk", "needs_attention", "high_risk", "unable_to_determine"):
            risk = baseline.risk_category
        # Never downgrade a high-risk heuristic credential/IP phishing match to low_risk blindly.
        if baseline.risk_category == "high_risk" and risk == "low_risk":
            risk = "needs_attention"
        raw_conf = parsed.get("confidence", baseline.confidence)
        conf = max(0.1, min(0.95, float(raw_conf))) if isinstance(raw_conf, (int, float)) else 0.7
        raw_indicators = parsed.get("indicators") or baseline.indicators
        indicators = [str(i)[:220] for i in raw_indicators if str(i).strip()][:8]
        steps = [
            str(s)[:220]
            for s in (parsed.get("safeNextSteps") or baseline.safe_next_steps)
            if str(s).strip()
        ][:6]
        explanation = str(parsed.get("explanation") or baseline.explanation)[:600]
        if "verdict" not in explanation.lower() and "independently" not in explanation.lower():
            explanation = f"{explanation} Automated analysis is not a definitive fraud verdict."
        return ScamAnalysisResponse(
            riskCategory=risk,  # type: ignore[arg-type]
            confidence=round(conf, 2),
            indicators=indicators or baseline.indicators,
            explanation=explanation,
            safeNextSteps=steps or baseline.safe_next_steps,
            analysisSource="sarvam-105b",
        )
    except Exception:
        return baseline
