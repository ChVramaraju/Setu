import { NextResponse } from "next/server";
import { z } from "zod";

const ttsRequestSchema = z.object({
  text: z.string().trim().min(1).max(1500),
  language: z.string().trim().min(2).max(16).default("en-IN"),
  speaker: z.string().trim().max(40).optional(),
});

export async function POST(request: Request) {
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
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = ttsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "VALIDATION_ERROR" }, { status: 400 });
  }

  const { text, language, speaker } = parsed.data;
  const model = process.env.SARVAM_TTS_MODEL?.trim() || "bulbul:v3";

  try {
    const upstream = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        text,
        target_language_code: language,
        model,
        speaker: speaker || "meera",
        pace: 0.96,
      }),
      signal: request.signal,
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "UPSTREAM_ERROR", status: upstream.status },
        { status: 502 },
      );
    }

    const data = (await upstream.json()) as { audios?: string[] };
    const audioBase64 = data.audios?.[0];
    if (!audioBase64) {
      return NextResponse.json({ error: "EMPTY_AUDIO" }, { status: 502 });
    }

    return NextResponse.json({ audioBase64, model, mimeType: "audio/wav" });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return NextResponse.json({ error: "ABORTED" }, { status: 499 });
    }
    return NextResponse.json({ error: "NETWORK_ERROR" }, { status: 502 });
  }
}
