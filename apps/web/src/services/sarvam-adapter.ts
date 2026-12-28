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
  intent?: string;
  specialist?: string;
  source?: "sarvam-105b" | "local-orchestrator";
  suggestedActions?: Array<{ label: string; route: string }>;
  proposedAction?: ProposedAssistantAction;
  routing?: SupervisorRoutingInfo;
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
  req: AssistantMessageRequest,
  signal?: AbortSignal,
): Promise<ApiResponse<SupervisorChatResponse>> {
  const res = await setuApiRequest<SarvamChatProxyResult>("/api/v1/assistant/chat", {
    method: "POST",
    body: {
      message: req.message,
      language: req.language,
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
      language: req.language,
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

export async function requestSarvamTts(
  text: string,
  language: SupportedLocale,
  signal?: AbortSignal,
): Promise<ApiResponse<SarvamTtsProxyResult>> {
  return setuApiRequest<SarvamTtsProxyResult>("/api/v1/assistant/tts", {
    method: "POST",
    body: { text, language },
    timeoutMs: 42_000,
    signal,
  });
}

export async function requestSarvamStt(
  audioBlob: Blob,
  options?: {
    language?: SupportedLocale;
    mode?: "transcribe" | "translate" | "verbatim" | "translit" | "codemix";
    keyterms?: string[];
    signal?: AbortSignal;
  },
): Promise<ApiResponse<TranscriptionResponse>> {
  const form = new FormData();
  form.append("file", audioBlob, "turn.webm");
  if (options?.language) form.append("language", options.language);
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
          : options?.language ?? "en-IN") as SupportedLocale,
        provider: "saaras:v4",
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
