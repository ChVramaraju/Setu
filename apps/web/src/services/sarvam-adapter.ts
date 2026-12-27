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
 * Clean frontend integration boundary for Sarvam AI services:
 * - Sarvam 105B (Reasoning & Orchestration) -> `/api/assistant/chat`
 * - Bulbul (Text-to-Speech) -> `/api/assistant/tts`
 * - Saaras (Speech-to-Text) -> `/api/assistant/stt` (backend integration pending)
 * - Mayura (Multilingual Translation) -> `/api/assistant/translate` (backend integration pending)
 *
 * Security rule: Browser code NEVER calls api.sarvam.ai directly and NEVER holds secrets.
 */

export interface SarvamChatProxyResult {
  configured?: boolean;
  fallback?: boolean;
  reply?: string;
  model?: string;
  source?: "sarvam-105b";
}

export interface SarvamTtsProxyResult {
  configured?: boolean;
  fallback?: boolean;
  audioBase64?: string;
  mimeType?: string;
  model?: string;
}

export async function requestSarvamChat(
  req: AssistantMessageRequest,
  signal?: AbortSignal,
): Promise<ApiResponse<AssistantMessageResponse & { configured: boolean }>> {
  const res = await setuApiRequest<SarvamChatProxyResult>("/api/assistant/chat", {
    method: "POST",
    body: {
      message: req.message,
      language: req.language,
      history: req.history,
      familyContextSummary: req.context.authorizedSummary,
    },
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

  if (res.data.configured === false || !res.data.reply) {
    return {
      ok: true,
      data: {
        configured: false,
        reply: "",
        language: req.language,
        source: "local-orchestrator",
      },
      error: null,
      adapter: "local",
      requestId: res.requestId,
    };
  }

  return {
    ok: true,
    data: {
      configured: true,
      reply: res.data.reply,
      language: req.language,
      model: res.data.model,
      source: "sarvam-105b",
    },
    error: null,
    adapter: "remote",
    requestId: res.requestId,
  };
}

export async function requestSarvamTts(
  text: string,
  language: SupportedLocale,
  signal?: AbortSignal,
): Promise<ApiResponse<SarvamTtsProxyResult>> {
  return setuApiRequest<SarvamTtsProxyResult>("/api/assistant/tts", {
    method: "POST",
    body: { text, language },
    signal,
  });
}

export function getSarvamSttUnavailableResponse(): ApiResponse<TranscriptionResponse> {
  return {
    ok: false,
    data: null,
    error: {
      code: "PROVIDER_NOT_CONNECTED",
      message:
        "Server-side Saaras STT endpoint (/api/assistant/stt) is awaiting backend integration. Browser SpeechRecognition is used where available.",
      status: 501,
      retryable: false,
    },
    adapter: "local",
  };
}

export async function requestTranslationBoundary(
  _req: TranslationRequest,
): Promise<ApiResponse<TranslationResponse>> {
  void _req;
  return {
    ok: false,
    data: null,
    error: {
      code: "PROVIDER_NOT_CONNECTED",
      message:
        "Server-side Mayura translation endpoint (/api/assistant/translate) is awaiting backend integration.",
      status: 501,
      retryable: false,
    },
    adapter: "local",
  };
}

export type { TranscriptionRequest, TranscriptionResponse, TranslationRequest, TranslationResponse };
