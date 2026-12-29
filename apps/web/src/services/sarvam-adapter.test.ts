import { afterEach, describe, expect, it, vi } from "vitest";
import {
  requestSarvamChat,
  requestSarvamStt,
  requestSarvamTts,
  requestTranslationBoundary,
} from "./sarvam-adapter";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("unified sarvam-adapter routed through FastAPI BFF /api/v1/assistant/*", () => {
  it("routes chat through /api/v1/assistant/chat and parses proposedAction", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          configured: false,
          reply: "I drafted a reminder.",
          source: "local-orchestrator",
          specialist: "memory_commitment",
          proposedAction: {
            kind: "create_commitment",
            label: "Save reminder",
            title: "Call Grandpa",
            dueLabel: "Tomorrow",
            category: "promise",
            requiresConfirmation: true,
          },
          routing: {
            specialist: "memory_commitment",
            intent: "care_reminders",
            toolsInvoked: ["intent_classifier"],
            confidence: 0.84,
            source: "local-orchestrator",
            latencyMs: 3,
            fallbackUsed: false,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await requestSarvamChat({
      message: "Remind me to call Grandpa tomorrow",
      language: "en-IN",
      history: [{ role: "user", text: "Hi" }],
      context: { familyId: "fam-1", activeRoute: "/app", preferredLanguage: "en-IN" },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/assistant/chat",
      expect.objectContaining({ method: "POST" }),
    );
    expect(res.ok).toBe(true);
    expect(res.data?.specialist).toBe("memory_commitment");
    expect(res.data?.proposedAction?.requiresConfirmation).toBe(true);
  });

  it("routes TTS, STT multipart, and translate through /api/v1/assistant/*", async () => {
    const jsonHeaders = { "Content-Type": "application/json" };
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/v1/assistant/tts") {
        return Promise.resolve(
          new Response(JSON.stringify({ configured: false, fallback: true }), {
            status: 200,
            headers: jsonHeaders,
          }),
        );
      }
      if (url === "/api/v1/assistant/stt") {
        return Promise.resolve(
          new Response(
            JSON.stringify({ transcript: "Namaste", detectedLanguage: "hi-IN" }),
            { status: 200, headers: jsonHeaders },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({ translatedText: "నమస్కారం", provider: "mayura:v1" }),
          { status: 200, headers: jsonHeaders },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const tts = await requestSarvamTts("Hi", "en-IN");
    expect(tts.ok).toBe(true);

    const stt = await requestSarvamStt(new Blob(["RIFF"], { type: "audio/wav" }), {
      language: "hi-IN",
      keyterms: ["Ammamma"],
    });
    expect(stt.ok).toBe(true);
    expect(stt.data?.transcript).toBe("Namaste");

    const tr = await requestTranslationBoundary({
      text: "Hello",
      sourceLanguage: "en-IN",
      targetLanguage: "te-IN",
      mode: "modern-colloquial",
    });
    expect(tr.ok).toBe(true);
    expect(tr.data?.translatedText).toBe("నమస్కారం");
  });
});
