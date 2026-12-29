import type { SupportedLocale } from "@setu/shared-types";
import { setuApiRequest } from "./api-client";
import type {
  ApiResponse,
  AssistantMessageRequest,
  AssistantMessageResponse,
  TranscriptionRequest,
  TranscriptionResponse,
  TranslationRequest,
  TranslationResponse,
} from "./contracts";

/**
 * Unified frontend integration boundary routed through FastAPI BFF (`/api/v1/assistant/*`):
 * - Sarvam 105B + 6-specialist SetuSupervisor -> POST `/api/v1/assistant/chat`
 * - Bulbul v4 Flash (Text-to-Speech)         -> POST `/api/v1/assistant/tts`
 * - Saaras v4 (Speech-to-Text multipart)     -> POST `/api/v1/assistant/stt`
 * - Mayura v1 / sarvam-translate:v1          -> POST `/api/v1/assistant/translate`
 *
 * Security rule: Browser code NEVER calls api.sarvam.ai directly and NEVER holds secrets.
 */

export interface ProposedAssistantAction {
  kind: "create_commitment" | "create_reminder" | "navigate";
  label: string;
  title?: string;
  dueLabel?: string;
  category?: string;
  route?: string;
  requiresConfirmation: boolean;
}

export interface SupervisorRoutingInfo {
  specialist: string;
  intent: string;
  toolsInvoked: string[];
  confidence: number;
  source: string;
  latencyMs: number;
  fallbackUsed: boolean;
}

export interface SarvamChatProxyResult {
  configured?: boolean;
  fallback?: boolean;
  reply?: string;
  model?: string;
  language?: string;
  detectedLanguage?: string;
  languageReason?: string;
  intent?: string;
  specialist?: string;
  source?: "sarvam-105b" | "local-orchestrator";
  suggestedActions?: Array<{ label: string; route: string }>;
  proposedAction?: ProposedAssistantAction;
  routing?: SupervisorRoutingInfo;
}

export interface ChatStreamCallbacks {
  onMeta?: (meta: {
    language: SupportedLocale;
    detectedLanguage: SupportedLocale;
    languageReason?: string;
    specialist?: string;
    intent?: string;
    configured: boolean;
    model?: string;
    suggestedActions?: Array<{ label: string; route: string }>;
    proposedAction?: ProposedAssistantAction;
  }) => void;
  onDelta?: (delta: string, fullText: string) => void;
  onDone?: (done: {
    reply: string;
    language: SupportedLocale;
    detectedLanguage: SupportedLocale;
    source: "sarvam-105b" | "local-orchestrator";
    configured: boolean;
    model?: string;
    ttftMs?: number;
    latencyMs?: number;
  }) => void;
}

export interface SarvamTtsProxyResult {
  configured?: boolean;
  fallback?: boolean;
  audioBase64?: string;
  mimeType?: string;
  provider?: string;
  model?: string;
}

export interface SupervisorChatResponse extends AssistantMessageResponse {
  configured: boolean;
  specialist?: string;
  proposedAction?: ProposedAssistantAction;
  routing?: SupervisorRoutingInfo;
}

export async function requestSarvamChat(
  req: AssistantMessageRequest & { detectedSpeechLanguage?: string | null },
  signal?: AbortSignal,
): Promise<ApiResponse<SupervisorChatResponse>> {
  const res = await setuApiRequest<SarvamChatProxyResult>("/api/v1/assistant/chat", {
    method: "POST",
    body: {
      message: req.message,
      language: req.language,
      detectedSpeechLanguage: req.detectedSpeechLanguage ?? undefined,
      familyId: req.context.familyId,
      activeRoute: req.context.activeRoute,
      history: (req.history ?? []).slice(-12).map((h) => ({
        role: h.role,
        content: h.text,
      })),
    },
    timeoutMs: 42_000,
    signal,
  });

  if (!res.ok || !res.data) {
    return {
      ok: false,
      data: null,
      error: res.error,
      adapter: "remote",
      requestId: res.requestId,
    };
  }

  return {
    ok: true,
    data: {
      configured: Boolean(res.data.configured),
      reply: res.data.reply ?? "",
      language: (res.data.language ?? req.language) as SupportedLocale,
      model: res.data.model,
      source: res.data.source === "sarvam-105b" ? "sarvam-105b" : "local-orchestrator",
      specialist: res.data.specialist,
      suggestedActions: res.data.suggestedActions,
      proposedAction: res.data.proposedAction,
      routing: res.data.routing,
    },
    error: null,
    adapter: res.data.configured ? "remote" : "local",
    requestId: res.requestId,
  };
}

/**
 * Streams token deltas live from `/api/v1/assistant/chat/stream` (SSE) so UI text
 * renders in ~115ms and sentence 1 starts speaking before the full reply finishes.
 */
export async function requestSarvamChatStream(
  req: AssistantMessageRequest & { detectedSpeechLanguage?: string | null },
  callbacks: ChatStreamCallbacks,
  signal?: AbortSignal,
): Promise<{
  ok: boolean;
  status: number;
  errorMessage?: string;
  reply?: string;
  language?: SupportedLocale;
  detectedLanguage?: SupportedLocale;
  source?: "sarvam-105b" | "local-orchestrator";
  configured?: boolean;
  ttftMs?: number;
  latencyMs?: number;
}> {
  try {
    const resp = await fetch("/api/v1/assistant/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({
        message: req.message,
        language: req.language,
        detectedSpeechLanguage: req.detectedSpeechLanguage ?? undefined,
        familyId: req.context.familyId,
        activeRoute: req.context.activeRoute,
        history: (req.history ?? []).slice(-12).map((h) => ({
          role: h.role,
          content: h.text,
        })),
      }),
      signal,
    });

    if (!resp.ok || !resp.body) {
      const errBody = (await resp.json().catch(() => null)) as { message?: string } | null;
      return {
        ok: false,
        status: resp.status,
        errorMessage: errBody?.message || "Assistant stream unavailable.",
      };
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";
    let finalMeta: {
      reply?: string;
      language?: SupportedLocale;
      detectedLanguage?: SupportedLocale;
      source?: "sarvam-105b" | "local-orchestrator";
      configured?: boolean;
      ttftMs?: number;
      latencyMs?: number;
    } = {};

    const dispatchBlock = (block: string) => {
      let eventName = "message";
      const dataLines: string[] = [];
      for (const rawLine of block.split(/\r?\n/)) {
        if (rawLine.startsWith("event:")) eventName = rawLine.slice(6).trim();
        else if (rawLine.startsWith("data:")) dataLines.push(rawLine.slice(5).trim());
      }
      if (dataLines.length === 0) return;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
      } catch {
        return;
      }
      if (eventName === "meta") {
        const lang = (parsed.language as SupportedLocale) ?? req.language;
        const det = (parsed.detectedLanguage as SupportedLocale) ?? lang;
        callbacks.onMeta?.({
          language: lang,
          detectedLanguage: det,
          languageReason: typeof parsed.languageReason === "string" ? parsed.languageReason : undefined,
          specialist: typeof parsed.specialist === "string" ? parsed.specialist : undefined,
          intent: typeof parsed.intent === "string" ? parsed.intent : undefined,
          configured: Boolean(parsed.configured),
          model: typeof parsed.model === "string" ? parsed.model : undefined,
          suggestedActions: Array.isArray(parsed.suggestedActions)
            ? (parsed.suggestedActions as Array<{ label: string; route: string }>)
            : undefined,
          proposedAction: parsed.proposedAction as ProposedAssistantAction | undefined,
        });
        finalMeta = { ...finalMeta, language: lang, detectedLanguage: det, configured: Boolean(parsed.configured) };
      } else if (eventName === "delta") {
        const text = typeof parsed.text === "string" ? parsed.text : "";
        if (text) {
          fullText += text;
          callbacks.onDelta?.(text, fullText);
        }
      } else if (eventName === "done") {
        const lang = (parsed.language as SupportedLocale) ?? finalMeta.language ?? req.language;
        const det = (parsed.detectedLanguage as SupportedLocale) ?? lang;
        const src: "sarvam-105b" | "local-orchestrator" =
          parsed.source === "sarvam-105b" ? "sarvam-105b" : "local-orchestrator";
        const reply = typeof parsed.reply === "string" && parsed.reply ? parsed.reply : fullText;
        finalMeta = {
          reply,
          language: lang,
          detectedLanguage: det,
          source: src,
          configured: Boolean(parsed.configured),
          ttftMs: typeof parsed.ttftMs === "number" ? parsed.ttftMs : undefined,
          latencyMs: typeof parsed.latencyMs === "number" ? parsed.latencyMs : undefined,
        };
        callbacks.onDone?.({
          reply,
          language: lang,
          detectedLanguage: det,
          source: src,
          configured: Boolean(parsed.configured),
          model: typeof parsed.model === "string" ? parsed.model : undefined,
          ttftMs: finalMeta.ttftMs,
          latencyMs: finalMeta.latencyMs,
        });
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const blk of blocks) {
        if (blk.trim()) dispatchBlock(blk);
      }
    }
    if (buffer.trim()) dispatchBlock(buffer);

    return { ok: true, status: resp.status, ...finalMeta, reply: finalMeta.reply ?? fullText };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { ok: false, status: 0, errorMessage: "Cancelled." };
    }
    return { ok: false, status: 502, errorMessage: "Unable to reach assistant stream." };
  }
}

export async function requestSarvamTts(
  text: string,
  language: SupportedLocale,
  signal?: AbortSignal,
): Promise<ApiResponse<SarvamTtsProxyResult>> {
  return setuApiRequest<SarvamTtsProxyResult>("/api/v1/assistant/tts", {
    method: "POST",
    body: { text, language, codec: "mp3", sampleRate: 24000 },
    timeoutMs: 42_000,
    signal,
  });
}

export async function requestSarvamStt(
  audioBlob: Blob,
  options?: {
    language?: SupportedLocale | "auto";
    mode?: "transcribe" | "translate" | "verbatim" | "translit" | "codemix";
    keyterms?: string[];
    signal?: AbortSignal;
  },
): Promise<ApiResponse<TranscriptionResponse & { latencyMs?: number }>> {
  const form = new FormData();
  const ext = audioBlob.type.includes("wav") ? "wav" : audioBlob.type.includes("ogg") ? "ogg" : "webm";
  form.append("file", audioBlob, `turn.${ext}`);
  // Omit `language` when unset or "auto" so Saaras v4 performs native auto-detection.
  if (options?.language && options.language !== "auto") {
    form.append("language", options.language);
  }
  form.append("mode", options?.mode ?? "transcribe");
  if (options?.keyterms?.length) form.append("keyterms", options.keyterms.slice(0, 50).join(","));

  try {
    const resp = await fetch("/api/v1/assistant/stt", {
      method: "POST",
      body: form,
      signal: options?.signal,
    });
    const data = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
    if (!resp.ok || !data) {
      return {
        ok: false,
        data: null,
        error: {
          code: typeof data?.code === "string" ? data.code : `HTTP_${resp.status}`,
          message:
            typeof data?.message === "string"
              ? data.message
              : "Speech recognition request could not be completed.",
          status: resp.status,
          retryable: resp.status === 429 || resp.status >= 500,
        },
        adapter: "remote",
      };
    }
    return {
      ok: true,
      data: {
        transcript: typeof data.transcript === "string" ? data.transcript : "",
        detectedLanguage: (typeof data.detectedLanguage === "string"
          ? data.detectedLanguage
          : options?.language && options.language !== "auto"
            ? options.language
            : "en-IN") as SupportedLocale,
        provider: "saaras:v4",
        latencyMs: typeof data.latencyMs === "number" ? data.latencyMs : undefined,
      },
      error: null,
      adapter: "remote",
    };
  } catch {
    return {
      ok: false,
      data: null,
      error: {
        code: "NETWORK_ERROR",
        message: "Unable to reach speech transcription service.",
        status: 502,
        retryable: true,
      },
      adapter: "remote",
    };
  }
}

export async function requestTranslationBoundary(
  req: TranslationRequest & {
    mode?: "formal" | "modern-colloquial" | "classic-colloquial" | "code-mixed";
    model?: "mayura:v1" | "sarvam-translate:v1";
  },
): Promise<ApiResponse<TranslationResponse>> {
  const res = await setuApiRequest<{
    translatedText?: string;
    provider?: "mayura:v1" | "sarvam-translate:v1";
  }>("/api/v1/assistant/translate", {
    method: "POST",
    body: {
      text: req.text,
      sourceLanguage: req.sourceLanguage,
      targetLanguage: req.targetLanguage,
      mode: req.mode ?? "formal",
      model: req.model ?? "mayura:v1",
    },
  });
  if (!res.ok || !res.data?.translatedText) {
    return {
      ok: false,
      data: null,
      error: res.error,
      adapter: "remote",
      requestId: res.requestId,
    };
  }
  return {
    ok: true,
    data: {
      translatedText: res.data.translatedText,
      provider: res.data.provider ?? "mayura:v1",
    },
    error: null,
    adapter: "remote",
    requestId: res.requestId,
  };
}

export function getSarvamSttUnavailableResponse(): ApiResponse<TranscriptionResponse> {
  return {
    ok: false,
    data: null,
    error: {
      code: "PROVIDER_NOT_CONFIGURED",
      message:
        "Server-side Saaras STT requires SARVAM_API_KEY. Browser SpeechRecognition is used where available.",
      status: 501,
      retryable: false,
    },
    adapter: "local",
  };
}

export type { TranscriptionRequest, TranscriptionResponse, TranslationRequest, TranslationResponse };
