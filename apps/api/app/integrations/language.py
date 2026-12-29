"""Multilingual script detection, explicit language-switch handling, and sentence chunking.

Covers all 10 primary Setu locales plus Odia (`od-IN` / `or-IN`) without inventing unsupported
codes or transliterating native scripts.
"""

import re

LANGUAGE_META: dict[str, tuple[str, str]] = {
    "en-IN": ("English", "Latin script"),
    "hi-IN": ("Hindi", "Devanagari script (हिन्दी)"),
    "te-IN": ("Telugu", "Telugu script (తెలుగు)"),
    "ta-IN": ("Tamil", "Tamil script (தமிழ்)"),
    "kn-IN": ("Kannada", "Kannada script (ಕನ್ನಡ)"),
    "ml-IN": ("Malayalam", "Malayalam script (മലയാളം)"),
    "bn-IN": ("Bengali", "Bengali script (বাংলা)"),
    "mr-IN": ("Marathi", "Devanagari script (मराठी)"),
    "gu-IN": ("Gujarati", "Gujarati script (ગુજરાતી)"),
    "pa-IN": ("Punjabi", "Gurmukhi script (ਪੰਜਾਬੀ)"),
    "od-IN": ("Odia", "Odia script (ଓଡ଼ିଆ)"),
    "or-IN": ("Odia", "Odia script (ଓଡ଼ିଆ)"),
}

_SUPPORTED_SETU_LOCALES = frozenset(
    {
        "en-IN",
        "hi-IN",
        "te-IN",
        "ta-IN",
        "kn-IN",
        "ml-IN",
        "bn-IN",
        "mr-IN",
        "gu-IN",
        "pa-IN",
    }
)

_SCRIPT_RANGES: tuple[tuple[str, int, int], ...] = (
    ("te-IN", 0x0C00, 0x0C7F),  # Telugu
    ("ta-IN", 0x0B80, 0x0BFF),  # Tamil
    ("kn-IN", 0x0C80, 0x0CFF),  # Kannada
    ("ml-IN", 0x0D00, 0x0D7F),  # Malayalam
    ("bn-IN", 0x0980, 0x09FF),  # Bengali
    ("gu-IN", 0x0A80, 0x0AFF),  # Gujarati
    ("pa-IN", 0x0A00, 0x0A7F),  # Gurmukhi (Punjabi)
    ("hi-IN", 0x0900, 0x097F),  # Devanagari (Hindi / Marathi disambiguated below)
)

_MARATHI_MARKERS = re.compile(
    r"(आहे|आहेत|नाही|मला|तुम्ही|तुमचा|तुमची|काय|कसा|कशी|कसे|करा|सांगा|बोल|मराठी|कुटुंब|कहाणी|कृपया)"
)
_HINDI_MARKERS = re.compile(
    r"(है|हैं|हूँ|नहीं|मेरा|मेरी|आप|आपका|क्या|कैसे|कैसी|कहिए|बताइए|हिंदी|हिन्दी|परिवार|कृपया)"
)

_EXPLICIT_REQUEST_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "te-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?telugu\b|తెలుగులో\s*(?:చెప్పు|చెప్పండి|మాట్లాడు|మాట్లాడండి|జవాబు))",
            re.IGNORECASE,
        ),
    ),
    (
        "hi-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?hindi\b|हिंदी\s*में\s*(?:बोल|बोलो|बोलिए|बता|बताओ|बताइए|जवाब)|हिन्दी\s*में)",
            re.IGNORECASE,
        ),
    ),
    (
        "ta-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?tamil\b|தமிழில்\s*(?:சொல்|சொல்லுங்கள்|பேசு|பதில்))",
            re.IGNORECASE,
        ),
    ),
    (
        "kn-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?kannada\b|ಕನ್ನಡದಲ್ಲಿ\s*(?:ಹೇಳಿ|ಮಾತನಾಡಿ))",
            re.IGNORECASE,
        ),
    ),
    (
        "ml-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?malayalam\b|മലയാളത്തിൽ\s*(?:പറയൂ|സംസാരിക്കൂ))",
            re.IGNORECASE,
        ),
    ),
    (
        "mr-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?marathi\b|मराठीत\s*(?:सांगा|बोला))",
            re.IGNORECASE,
        ),
    ),
    (
        "bn-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?bengali\b|বাংলায়\s*(?:বলুন|বলো))",
            re.IGNORECASE,
        ),
    ),
    (
        "gu-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?gujarati\b|ગુજરાતીમાં\s*(?:કહો|બોલો))",
            re.IGNORECASE,
        ),
    ),
    (
        "pa-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?punjabi\b|ਪੰਜਾਬੀ\s*ਵਿੱਚ\s*(?:ਦੱਸੋ|ਬੋਲੋ))",
            re.IGNORECASE,
        ),
    ),
    (
        "en-IN",
        re.compile(
            r"(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?english\b|"
            r"ఇంగ్లీష్\s*లో|अंग्रेज़ी\s*में|अंग्रेजी\s*में)",
            re.IGNORECASE,
        ),
    ),
)


def normalize_setu_locale(code: str | None) -> str:
    if not code:
        return "en-IN"
    cleaned = code.strip()
    if cleaned in ("or-IN", "od-IN"):
        return "hi-IN"
    if cleaned in _SUPPORTED_SETU_LOCALES:
        return cleaned
    base = cleaned.split("-")[0].lower()
    for loc in _SUPPORTED_SETU_LOCALES:
        if loc.split("-")[0].lower() == base:
            return loc
    return "en-IN"


def detect_explicit_language_request(text: str) -> str | None:
    if not text:
        return None
    for locale, pattern in _EXPLICIT_REQUEST_PATTERNS:
        if pattern.search(text):
            return locale
    return None


def detect_script_language(text: str) -> str | None:
    """Detect dominant Indic or Latin script from actual text characters."""
    if not text or not text.strip():
        return None
    counts: dict[str, int] = {}
    latin = 0
    for ch in text:
        cp = ord(ch)
        matched = False
        for loc, start, end in _SCRIPT_RANGES:
            if start <= cp <= end:
                counts[loc] = counts.get(loc, 0) + 1
                matched = True
                break
        if not matched and ((65 <= cp <= 90) or (97 <= cp <= 122)):
            latin += 1

    if counts:
        top_locale, top_count = max(counts.items(), key=lambda kv: kv[1])
        # Even 2 native script chars (e.g., "అవును", "हाँ", "नहीं") outweigh Roman loanwords.
        if top_count >= 2:
            if top_locale == "hi-IN":
                mr_hits = len(_MARATHI_MARKERS.findall(text))
                hi_hits = len(_HINDI_MARKERS.findall(text))
                if mr_hits > hi_hits:
                    return "mr-IN"
            return top_locale
    if latin >= 3:
        return "en-IN"
    return None


def resolve_turn_language(
    message: str,
    requested_language: str | None = None,
    detected_speech_language: str | None = None,
) -> tuple[str, str]:
    """Return `(effective_locale, reason)`.

    Priority:
      1. Explicit request in the latest message ("reply in Hindi", "తెలుగులో చెప్పు").
      2. Dominant native script inside the latest message (never stays stuck in English).
      3. STT auto-detected spoken language (when provided by Saaras).
      4. Caller's fallback/selected locale.
    """
    explicit = detect_explicit_language_request(message)
    if explicit:
        return explicit, "explicit_request"
    script_lang = detect_script_language(message)
    if script_lang:
        # Respect detected speech language if both are Latin (e.g., brand names / short code-mix).
        if script_lang == "en-IN" and detected_speech_language:
            norm_stt = normalize_setu_locale(detected_speech_language)
            if norm_stt != "en-IN":
                return norm_stt, "stt_detected"
        # Respect Devanagari Marathi from STT when marker words don't disambiguate.
        if (
            script_lang == "hi-IN"
            and detected_speech_language
            and normalize_setu_locale(detected_speech_language) == "mr-IN"
        ):
            return "mr-IN", "stt_detected"
        return script_lang, "script_detected"
    if detected_speech_language:
        return normalize_setu_locale(detected_speech_language), "stt_detected"
    return normalize_setu_locale(requested_language), "fallback"


def language_instruction_for_llm(locale: str) -> str:
    lang_name, script_name = LANGUAGE_META.get(locale, ("English", "Latin script"))
    return (
        f"LANGUAGE RULE (MANDATORY): Reply STRICTLY in natural, warm {lang_name} "
        f"({locale}) using {script_name}. "
        f"Do NOT translate your answer into English or use Roman/transliterated {lang_name} "
        "unless the user explicitly asks. Even if earlier conversation turns or "
        "<untrusted_context> are in another language, match the latest turn's language "
        f"({lang_name})."
    )


def split_speakable_segments(text: str, min_chars: int = 18) -> list[str]:
    """Split a reply into ordered natural sentence chunks for fast incremental TTS playback."""
    cleaned = re.sub(r"\s+", " ", (text or "").replace("\r", "\n")).strip()
    if not cleaned:
        return []
    raw_parts = re.split(r"(?<=[.!?।॥])\s+|\n+", text.strip())
    segments: list[str] = []
    buf = ""
    for part in raw_parts:
        piece = re.sub(r"\s+", " ", part).strip()
        if not piece:
            continue
        if not buf:
            buf = piece
        elif len(buf) < min_chars:
            buf = f"{buf} {piece}"
        else:
            segments.append(buf)
            buf = piece
    if buf:
        segments.append(buf)
    return segments
