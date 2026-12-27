import type { ApiErrorEnvelope, ApiResponse } from "./contracts";

export class SetuApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryable: boolean;

  constructor(envelope: ApiErrorEnvelope) {
    super(envelope.message);
    this.name = "SetuApiError";
    this.code = envelope.code;
    this.status = envelope.status;
    this.retryable = envelope.retryable;
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
  baseUrl?: string;
}

/**
 * Central typed HTTP client for Setu frontend-to-backend integration.
 * - Never sends or stores API secrets in client code.
 * - Uses `NEXT_PUBLIC_API_BASE_URL` for future FastAPI routes or relative paths for Next.js server proxies.
 * - Returns structured `ApiResponse<T>` envelopes instead of throwing raw fetch errors into UI.
 */
export async function setuApiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const {
    method = "GET",
    body,
    signal,
    timeoutMs = 15_000,
    headers = {},
    baseUrl,
  } = options;

  const resolvedBase =
    baseUrl ??
    (path.startsWith("/api/")
      ? ""
      : process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || "");

  const url = resolvedBase ? `${resolvedBase.replace(/\/$/, "")}${path}` : path;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  signal?.addEventListener("abort", onExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });

    const requestId = response.headers.get("x-request-id") ?? undefined;
    let payload: unknown = null;
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      payload = await response.json();
    }

    if (!response.ok) {
      const msg =
        typeof payload === "object" &&
        payload !== null &&
        "message" in payload &&
        typeof (payload as { message: unknown }).message === "string"
          ? (payload as { message: string }).message
          : `Request failed (${response.status}).`;

      return {
        ok: false,
        data: null,
        error: {
          code: `HTTP_${response.status}`,
          message: msg,
          status: response.status,
          retryable: response.status >= 500 || response.status === 429,
        },
        adapter: "remote",
        requestId,
      };
    }

    return {
      ok: true,
      data: payload as T,
      error: null,
      adapter: "remote",
      requestId,
    };
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === "AbortError";
    return {
      ok: false,
      data: null,
      error: {
        code: aborted ? "ABORTED" : "NETWORK_ERROR",
        message: aborted
          ? "Request was cancelled or timed out."
          : "Unable to reach the server right now. Check your connection and try again.",
        status: aborted ? 499 : 0,
        retryable: !aborted,
      },
      adapter: "remote",
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}
