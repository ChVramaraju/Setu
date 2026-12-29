import type { SupportedLocale } from "@setu/shared-types";

export interface BriefingAudioHandle {
  stop: () => void;
}

/**
 * Plays Pre-Call Briefing text using Sarvam Bulbul female TTS streaming in
 * authenticated production mode, falling back honestly to browser SpeechSynthesis
 * in demo mode or when the TTS stream is unavailable.
 */
export function playSetuBriefingAudio(
  text: string,
  options: {
    locale: SupportedLocale;
    useServerTts: boolean;
    onSource?: (source: "sarvam-bulbul" | "browser-speech") => void;
    onDone?: () => void;
  },
): BriefingAudioHandle {
  let stopped = false;
  let audioEl: HTMLAudioElement | null = null;
  let objectUrl: string | null = null;
  const controller = new AbortController();

  const cleanupAudio = () => {
    if (audioEl) {
      audioEl.pause();
      audioEl.src = "";
      audioEl = null;
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
  };

  const stop = () => {
    stopped = true;
    controller.abort();
    cleanupAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    options.onDone?.();
  };

  const playBrowserFallback = () => {
    if (stopped || typeof window === "undefined" || !("speechSynthesis" in window)) {
      options.onDone?.();
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = options.locale;
    u.rate = 0.96;
    u.onend = () => options.onDone?.();
    u.onerror = () => options.onDone?.();
    options.onSource?.("browser-speech");
    window.speechSynthesis.speak(u);
  };

  if (!options.useServerTts || typeof window === "undefined") {
    playBrowserFallback();
    return { stop };
  }

  void (async () => {
    try {
      const resp = await fetch("/api/v1/assistant/tts/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({
          text: text.slice(0, 1200),
          language: options.locale,
          pace: 0.96,
          codec: "mp3",
          sampleRate: 24000,
        }),
        signal: controller.signal,
      });
      if (stopped) return;
      if (!resp.ok) {
        playBrowserFallback();
        return;
      }
      const blob = await resp.blob();
      if (stopped || blob.size < 64) {
        playBrowserFallback();
        return;
      }
      objectUrl = URL.createObjectURL(blob);
      audioEl = new Audio(objectUrl);
      audioEl.onended = () => {
        cleanupAudio();
        options.onDone?.();
      };
      audioEl.onerror = () => {
        cleanupAudio();
        playBrowserFallback();
      };
      options.onSource?.("sarvam-bulbul");
      await audioEl.play();
    } catch {
      if (!stopped) playBrowserFallback();
    }
  })();

  return { stop };
}
