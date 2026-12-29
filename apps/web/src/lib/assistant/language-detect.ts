import type { SupportedLocale } from "@setu/shared-types";

const SUPPORTED_LOCALES = new Set<SupportedLocale>([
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
]);

const SCRIPT_RANGES: ReadonlyArray<readonly [SupportedLocale, number, number]> = [
  ["te-IN", 0x0c00, 0x0c7f],
  ["ta-IN", 0x0b80, 0x0bff],
  ["kn-IN", 0x0c80, 0x0cff],
  ["ml-IN", 0x0d00, 0x0d7f],
  ["bn-IN", 0x0980, 0x09ff],
  ["gu-IN", 0x0a80, 0x0aff],
  ["pa-IN", 0x0a00, 0x0a7f],
  ["hi-IN", 0x0900, 0x097f],
];

const MARATHI_MARKERS =
  /(आहे|आहेत|नाही|मला|तुम्ही|तुमचा|तुमची|काय|कसा|कशी|कसे|करा|सांगा|बोल|मराठी|कुटुंब|कहाणी|कृपया)/;
const HINDI_MARKERS =
  /(है|हैं|हूँ|नहीं|मेरा|मेरी|आप|आपका|क्या|कैसे|कैसी|कहिए|बताइए|हिंदी|हिन्दी|परिवार|कृपया)/;

const EXPLICIT_SWITCH_PATTERNS: ReadonlyArray<readonly [SupportedLocale, RegExp]> = [
  [
    "te-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?telugu\b|తెలుగులో\s*(?:చెప్పు|చెప్పండి|మాట్లాడు|మాట్లాడండి|జవాబు))/i,
  ],
  [
    "hi-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?hindi\b|हिंदी\s*में\s*(?:बोल|बोलो|बोलिए|बता|बताओ|बताइए|जवाब)|हिन्दी\s*में)/i,
  ],
  [
    "ta-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?tamil\b|தமிழில்\s*(?:சொல்|சொல்லுங்கள்|பேசு|பதில்))/i,
  ],
  [
    "kn-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?kannada\b|ಕನ್ನಡದಲ್ಲಿ\s*(?:ಹೇಳಿ|ಮಾತನಾಡಿ))/i,
  ],
  [
    "ml-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?malayalam\b|മലയാളത്തിൽ\s*(?:പറയൂ|സംസാരിക്കൂ))/i,
  ],
  [
    "mr-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?marathi\b|मराठीत\s*(?:सांगा|बोला))/i,
  ],
  [
    "bn-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?bengali\b|বাংলায়\s*(?:বলুন|বলো))/i,
  ],
  [
    "gu-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?gujarati\b|ગુજરાતીમાં\s*(?:કહો|બોલો))/i,
  ],
  [
    "pa-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?punjabi\b|ਪੰਜਾਬੀ\s*ਵਿੱਚ\s*(?:ਦੱਸੋ|ਬੋਲੋ))/i,
  ],
  [
    "en-IN",
    /(?:\b(?:in|to|speak|reply|answer|talk)\s+(?:in\s+)?english\b|ఇంగ్లీష్\s*లో|अंग्रेज़ी\s*में|अंग्रेजी\s*में)/i,
  ],
];

export function normalizeSetuLocale(code?: string | null): SupportedLocale {
  if (!code) return "en-IN";
  const cleaned = code.trim() as SupportedLocale;
  if (SUPPORTED_LOCALES.has(cleaned)) return cleaned;
  const base = cleaned.split("-")[0]?.toLowerCase() ?? "en";
  for (const loc of SUPPORTED_LOCALES) {
    if (loc.split("-")[0]?.toLowerCase() === base) return loc;
  }
  return "en-IN";
}

export function detectLanguageFromText(
  text: string,
  fallback: SupportedLocale = "en-IN",
  sttDetected?: string | null,
): SupportedLocale {
  for (const [locale, pattern] of EXPLICIT_SWITCH_PATTERNS) {
    if (pattern.test(text)) return locale;
  }

  const counts = new Map<SupportedLocale, number>();
  let latin = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    let matched = false;
    for (const [loc, start, end] of SCRIPT_RANGES) {
      if (cp >= start && cp <= end) {
        counts.set(loc, (counts.get(loc) ?? 0) + 1);
        matched = true;
        break;
      }
    }
    if (!matched && ((cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122))) {
      latin += 1;
    }
  }

  let topLocale: SupportedLocale | null = null;
  let topCount = 0;
  for (const [loc, count] of counts.entries()) {
    if (count > topCount) {
      topLocale = loc;
      topCount = count;
    }
  }

  if (topLocale && topCount >= 2) {
    if (topLocale === "hi-IN") {
      if (MARATHI_MARKERS.test(text) && !HINDI_MARKERS.test(text)) return "mr-IN";
      if (sttDetected && normalizeSetuLocale(sttDetected) === "mr-IN") return "mr-IN";
    }
    return topLocale;
  }

  if (sttDetected) {
    return normalizeSetuLocale(sttDetected);
  }
  if (latin >= 3) return "en-IN";
  return fallback;
}

/**
 * Splits a complete or streaming reply into ordered natural sentences for fast
 * chunked TTS playback so Setu begins speaking segment 1 without waiting for the
 * whole response to synthesize.
 */
export function splitSpeakableSegments(text: string, minChars = 18): string[] {
  const clean = text.replace(/\r/g, "\n").trim();
  if (!clean) return [];
  const rawParts = clean.split(/(?<=[.!?।॥])\s+|\n+/);
  const out: string[] = [];
  let buf = "";
  for (const part of rawParts) {
    const piece = part.replace(/\s+/g, " ").trim();
    if (!piece) continue;
    if (!buf) {
      buf = piece;
    } else if (buf.length < minChars) {
      buf = `${buf} ${piece}`;
    } else {
      out.push(buf);
      buf = piece;
    }
  }
  if (buf) out.push(buf);
  return out;
}
