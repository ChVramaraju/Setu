import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "@/lib/auth/session";

const DEFAULT_FEMALE_SPEAKER = "aparna_en_companion";
const DEFAULT_FEMALE_SPEAKERS_BY_LOCALE: Record<string, string> = {
  "en-IN": "aparna_en_companion",
  "te-IN": "kavitha_te_conversation",
  "hi-IN": "roopa_hi_companion",
  "ta-IN": "meenakshi_ta_narration",
  "kn-IN": "chaitra_kn_conversation",
  "ml-IN": "anagha_ml_companion",
  "mr-IN": "ishita_mr_conversational",
  "gu-IN": "pooja_gu_conversational",
  "bn-IN": "roopa_bn_conversational",
  "pa-IN": "roopa_hi_companion",
  "od-IN": "rashmita_or_companion",
  "or-IN": "rashmita_or_companion",
};

function resolveFemaleSpeaker(language: string, speaker?: string): string {
  if (speaker && speaker.trim()) return speaker.trim();
  const cleaned = language.trim();
  if (cleaned in DEFAULT_FEMALE_SPEAKERS_BY_LOCALE) {
    return DEFAULT_FEMALE_SPEAKERS_BY_LOCALE[cleaned];
  }
  const base = cleaned.split("-")[0]?.toLowerCase() ?? "";
  for (const [locale, candidate] of Object.entries(DEFAULT_FEMALE_SPEAKERS_BY_LOCALE)) {
    if (locale.split("-")[0]?.toLowerCase() === base) return candidate;
  }
  return DEFAULT_FEMALE_SPEAKER;
}

const ttsRequestSchema = z.object({
  text: z.string().trim().min(1).max(2500),
  language: z.string().trim().min(2).max(16).default("en-IN"),
  speaker: z.string().trim().max(40).optional(),
  pace: z.number().min(0.5).max(2.0).default(0.96),
});

function errorResponse(code: string, message: string, status: number, retryable = false) {
  return NextResponse.json({ code, message, status, retryable }, { status });
}

export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session.authenticated) {
    return errorResponse("AUTH_REQUIRED", "Sign in to use Setu voice synthesis.", 401);
  }

  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        configured: false,
        fallback: true,
        code: "SARVAM_KEY_MISSING",
        message: "SARVAM_API_KEY is not configured on the server yet.",
      },
      { status: 200 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Invalid request body.", 400);
  }

  const parsed = ttsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Text must be between 1 and 2500 characters.", 400);
  }

  const { text, language, speaker, pace } = parsed.data;
  const model = process.env.SARVAM_TTS_MODEL?.trim() || "bulbul:v4-flash";
  const resolvedSpeaker = resolveFemaleSpeaker(language, speaker);

  try {
    const upstream = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        text,
        language_code: language,
        model,
        speaker: resolvedSpeaker,
        pace,
        speech_sample_rate: 24000,
        output_audio_codec: "wav",
      }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]),
    });

    if (!upstream.ok) {
      return errorResponse(
        "UPSTREAM_ERROR",
        "Sarvam TTS service did not complete this request.",
        502,
        upstream.status === 429 || upstream.status >= 500,
      );
    }

    const data = (await upstream.json()) as { audios?: string[] };
    const audioBase64 = data.audios?.[0];
    if (!audioBase64) {
      return errorResponse("EMPTY_AUDIO", "Sarvam TTS returned no audio frames.", 502, true);
    }

    return NextResponse.json({
      configured: true,
      audioBase64,
      model,
      speaker: resolvedSpeaker,
      mimeType: "audio/wav",
    });
  } catch (err) {
    if (err instanceof DOMException && (err.name === "AbortError" || err.name === "TimeoutError")) {
      return errorResponse("ABORTED", "Voice synthesis request timed out or was cancelled.", 504, true);
    }
    return errorResponse("NETWORK_ERROR", "Could not reach Sarvam TTS API.", 502, true);
  }
}
