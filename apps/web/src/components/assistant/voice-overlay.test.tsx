import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VoiceSessionOverlay } from "@/components/assistant/VoiceSessionOverlay";
import { pickBestFemaleSpeechVoice } from "@/lib/assistant/voice-session";
import { createEmptySnapshot, usePortalStore } from "@/stores/portal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
  document.body.style.overflow = "";
  usePortalStore.setState({ ...createEmptySnapshot(), hydrated: true });
});

describe("pickBestFemaleSpeechVoice browser fallback selector", () => {
  const makeVoice = (name: string, lang: string): SpeechSynthesisVoice =>
    ({ name, lang, default: false, localService: true, voiceURI: name }) as SpeechSynthesisVoice;

  it("skips known male voices and prefers female voice matching requested locale", () => {
    const voices = [
      makeVoice("Microsoft David - English (United States)", "en-US"),
      makeVoice("Microsoft Ravi - English (India)", "en-IN"),
      makeVoice("Microsoft Neerja Online (Natural) - English (India)", "en-IN"),
      makeVoice("Microsoft Heera - English (India)", "en-IN"),
    ];
    expect(pickBestFemaleSpeechVoice("en-IN", voices)?.name).toContain("Neerja");
  });

  it("returns null when only male voices exist", () => {
    const voices = [
      makeVoice("Microsoft David", "en-US"),
      makeVoice("Microsoft Ravi", "en-IN"),
      makeVoice("Microsoft Mohan", "te-IN"),
    ];
    expect(pickBestFemaleSpeechVoice("te-IN", voices)).toBeNull();
  });
});

describe("VoiceSessionOverlay portal layout & scroll hardening", () => {
  it("mounts via document.body portal, locks body scroll, stays scrollable on long chats, and restores overflow on unmount", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }),
    );
    const onClose = vi.fn();

    usePortalStore.setState({
      conversation: Array.from({ length: 24 }, (_, idx) => ({
        id: `msg_${idx}`,
        role: idx % 2 === 0 ? "user" : "assistant",
        text: `Long conversation turn ${idx + 1}: verifying scrollable transcript and viewport fit.`,
        language: "en-IN" as const,
        timestamp: "2026-12-28T18:00:00.000Z",
      })),
    });

    const { container, unmount } = render(
      <VoiceSessionOverlay open onClose={onClose} onMetricsChange={vi.fn()} />,
    );

    // Mounted in document.body via createPortal, NOT inside the inline container
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");

    // Composer remains accessible alongside long conversation transcript
    expect(screen.getByLabelText("Type a message to Setu")).toBeTruthy();
    expect(screen.getByText(/Long conversation turn 24/i)).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    unmount();
    expect(document.body.style.overflow).toBe("");
  });
});
