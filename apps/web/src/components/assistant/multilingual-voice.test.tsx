import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceSessionOverlay } from "@/components/assistant/VoiceSessionOverlay";
import {
  detectLanguageFromText,
  splitSpeakableSegments,
} from "@/lib/assistant/language-detect";
import { SetuVoiceSessionController } from "@/lib/assistant/voice-session";
import { createEmptySnapshot, usePortalStore } from "@/stores/portal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
  document.documentElement.style.overflow = "";
});

beforeEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
  usePortalStore.setState({ ...createEmptySnapshot(), hydrated: true });
});

describe("Multilingual detection & sentence chunking", () => {
  it("detects Telugu, Hindi, Marathi, Tamil, Kannada, English, and explicit language switches", () => {
    expect(detectLanguageFromText("నమస్కారం సేతు, ఎలా ఉన్నావు?", "en-IN")).toBe("te-IN");
    expect(detectLanguageFromText("नमस्ते सेतु, आप कैसे हैं?", "en-IN")).toBe("hi-IN");
    expect(detectLanguageFromText("नमस्कार सेतू, तुम्ही कसे आहात? मला सांगा.", "en-IN")).toBe("mr-IN");
    expect(detectLanguageFromText("வணக்கம் சேது, எப்படி இருக்கிறீர்கள்?", "en-IN")).toBe("ta-IN");
    expect(detectLanguageFromText("ನಮಸ್ಕಾರ ಸೇತು, ಹೇಗಿದ್ದೀರಿ?", "en-IN")).toBe("kn-IN");
    expect(detectLanguageFromText("Hello Setu, what is new today?", "te-IN")).toBe("en-IN");
    expect(detectLanguageFromText("Please reply in Hindi", "en-IN")).toBe("hi-IN");
    expect(detectLanguageFromText("తెలుగులో చెప్పు", "en-IN")).toBe("te-IN");
  });

  it("uses STT auto-detected language when transcript is short Latin or ambiguous", () => {
    expect(detectLanguageFromText("OK", "en-IN", "te-IN")).toBe("te-IN");
  });

  it("splits multi-sentence replies at natural Indic and Latin boundaries", () => {
    expect(splitSpeakableSegments("నమస్కారం! నేను చాలా బాగున్నాను. మీ కుటుంబం ఎలా ఉంది?")).toEqual([
      "నమస్కారం! నేను చాలా బాగున్నాను.",
      "మీ కుటుంబం ఎలా ఉంది?",
    ]);
    expect(splitSpeakableSegments("First sentence here. Second sentence follows!")).toEqual([
      "First sentence here.",
      "Second sentence follows!",
    ]);
  });
});

describe("SetuVoiceSessionController echo guard state machine", () => {
  it("never reports mic open while processing, generating, speaking, paused, or interrupted", () => {
    const states: string[] = [];
    const ctrl = new SetuVoiceSessionController({
      onStateChange: (s) => states.push(s),
      onInterimTranscript: vi.fn(),
      onFinalUserTurn: vi.fn(),
      onLevel: vi.fn(),
      onNotice: vi.fn(),
    });

    ctrl.markProcessing();
    expect(ctrl.getState()).toBe("processing");
    expect(ctrl.isMicOpen()).toBe(false);

    ctrl.markThinking();
    expect(ctrl.getState()).toBe("generating");
    expect(ctrl.isMicOpen()).toBe(false);

    const epoch = ctrl.nextEpoch();
    ctrl.enqueueSpeechSegment("Testing echo guard.", "en-IN", epoch, false);
    expect(ctrl.isMicOpen()).toBe(false);

    ctrl.interruptSpeech();
    expect(states).toContain("interrupted");
    expect(ctrl.getState()).toBe("idle"); // Returns cleanly to idle when no live mic session is active
    expect(ctrl.isMicOpen()).toBe(false);
    ctrl.stop();
  });
});

describe("VoiceSessionOverlay multilingual streaming & html overflow lock", () => {
  it("streams Telugu replies without forcing English and locks both html and body scroll", async () => {
    const ssePayload =
      `event: meta\ndata: ${JSON.stringify({
        language: "te-IN",
        detectedLanguage: "te-IN",
        languageReason: "script_detected",
        specialist: "general_companion",
        configured: true,
        model: "sarvam-105b-conversations",
      })}\n\n` +
      `event: delta\ndata: ${JSON.stringify({ text: "నమస్కారం! " })}\n\n` +
      `event: delta\ndata: ${JSON.stringify({ text: "నేను చాలా బాగున్నాను." })}\n\n` +
      `event: done\ndata: ${JSON.stringify({
        reply: "నమస్కారం! నేను చాలా బాగున్నాను.",
        language: "te-IN",
        detectedLanguage: "te-IN",
        source: "sarvam-105b",
        configured: true,
        ttftMs: 115,
        latencyMs: 220,
      })}\n\n`;

    const fetchSpy = vi.fn().mockImplementation(async (url: string) => {
      if (url === "/api/v1/system/capabilities") {
        return {
          ok: true,
          status: 200,
          json: async () => ({ providers: { sarvam: true } }),
        };
      }
      if (url === "/api/v1/assistant/chat/stream") {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(ssePayload));
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }
      if (url === "/api/v1/assistant/tts/stream") {
        return new Response(new Uint8Array([0x49, 0x44, 0x33, 0x00]), {
          status: 200,
          headers: {
            "Content-Type": "audio/mpeg",
            "X-Setu-Speaker": "kavitha_te_conversation",
            "X-Setu-Language": "te-IN",
          },
        });
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchSpy);
    usePortalStore.setState({
      settings: {
        ...createEmptySnapshot().settings,
        preferredLanguage: "en-IN",
        speakResponses: false,
      },
    });

    const { unmount } = render(
      <VoiceSessionOverlay open onClose={vi.fn()} onMetricsChange={vi.fn()} />,
    );

    expect(document.body.style.overflow).toBe("hidden");
    expect(document.documentElement.style.overflow).toBe("hidden");

    const input = screen.getByLabelText("Type a message to Setu");
    fireEvent.change(input, { target: { value: "నమస్కారం సేతు, ఎలా ఉన్నావు?" } });
    fireEvent.click(screen.getByLabelText("Send message to Setu"));

    await waitFor(() => {
      expect(screen.getByText("నమస్కారం! నేను చాలా బాగున్నాను.")).toBeTruthy();
    });
    expect(screen.getByText(/Setu · Sarvam 105B · తెలుగు/i)).toBeTruthy();

    const chatCall = fetchSpy.mock.calls.find((c) => c[0] === "/api/v1/assistant/chat/stream");
    expect(chatCall).toBeTruthy();
    const sentBody = JSON.parse(String(chatCall?.[1]?.body));
    expect(sentBody.language).toBe("te-IN");

    unmount();
    expect(document.body.style.overflow).toBe("");
    expect(document.documentElement.style.overflow).toBe("");
  });
});
