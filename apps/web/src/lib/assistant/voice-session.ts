"use client";

import type { SupportedLocale } from "@setu/shared-types";

export type AssistantVisualState =
  | "idle"
  | "listening"
  | "thinking"
  | "speaking"
  | "interrupted"
  | "disconnected";

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

export interface VoiceSessionCallbacks {
  onStateChange: (state: AssistantVisualState) => void;
  onInterimTranscript: (text: string) => void;
  onFinalUserTurn: (text: string) => void;
  onLevel: (level: number) => void;
  onNotice: (message: string | null) => void;
  onBargeIn?: () => void;
}

/**
 * Hands-free continuous conversational voice engine:
 * - Real `getUserMedia` mic stream + `AudioContext` / `AnalyserNode` RMS energy VAD
 * - Continuous Web Speech `SpeechRecognition` across all 10 Setu Indian locales
 * - ~1.15s end-of-turn silence debounce so speaking feels natural
 * - Real barge-in interruption: user voice energy or speech recognition cancels
 *   active TTS playback (`<audio>` / `speechSynthesis`) and aborts in-flight LLM calls
 * - Clean full hardware teardown on Pause, Mute, End, or unmount
 */
export class SetuVoiceSessionController {
  private callbacks: VoiceSessionCallbacks;
  private language: SupportedLocale = "en-IN";
  private active = false;
  private muted = false;
  private paused = false;
  private currentState: AssistantVisualState = "idle";

  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private recognition: SpeechRecognitionLike | null = null;
  private activeAudioEl: HTMLAudioElement | null = null;
  private endTurnTimer: ReturnType<typeof setTimeout> | null = null;
  private bufferedFinal = "";
  private vadHighFrames = 0;

  constructor(callbacks: VoiceSessionCallbacks) {
    this.callbacks = callbacks;
  }

  private setState(next: AssistantVisualState): void {
    this.currentState = next;
    this.callbacks.onStateChange(next);
  }

  setLanguage(language: SupportedLocale): void {
    this.language = language;
    if (this.recognition && this.active && !this.paused && !this.muted) {
      try {
        this.recognition.stop();
      } catch {
        // Restart handler applies the new language automatically
      }
    }
  }

  async start(language: SupportedLocale): Promise<boolean> {
    this.language = language;
    this.active = true;
    this.paused = false;
    this.muted = false;
    this.bufferedFinal = "";
    this.callbacks.onNotice(null);

    if (typeof window === "undefined") {
      this.setState("disconnected");
      return false;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      this.callbacks.onNotice(
        "Microphone access is unavailable in this browser. Type below anytime to talk with Setu.",
      );
      this.setState("idle");
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      this.callbacks.onNotice(
        "Microphone permission was declined or no microphone was found. You can continue typing below.",
      );
      this.setState("disconnected");
      this.active = false;
      return false;
    }

    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.audioCtx = new AudioCtor();
        const source = this.audioCtx.createMediaStreamSource(this.stream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.72;
        source.connect(this.analyser);
        this.startLevelMonitor();
      }
    } catch {
      // Waveform is progressive enhancement; continue cleanly
    }

    this.startRecognition();
    this.setState("listening");
    return true;
  }

  private startLevelMonitor(): void {
    const buffer = new Uint8Array(this.analyser?.frequencyBinCount ?? 64);

    const tick = () => {
      if (!this.active) return;
      if (this.analyser && !this.paused && !this.muted) {
        this.analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) {
          const v = (buffer[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buffer.length);
        const level = Math.min(1, rms * 3.8);
        this.callbacks.onLevel(level);

        // Energy-based VAD barge-in while assistant is actively speaking
        if (this.currentState === "speaking" && rms > 0.085) {
          this.vadHighFrames += 1;
          if (this.vadHighFrames >= 5) {
            this.vadHighFrames = 0;
            this.interruptSpeech();
          }
        } else {
          this.vadHighFrames = Math.max(0, this.vadHighFrames - 1);
        }
      } else {
        this.callbacks.onLevel(0);
      }
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private startRecognition(): void {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) {
      this.callbacks.onNotice(
        "Live browser speech transcription isn't available here (best in Chrome/Edge). Use text input below, or connect Sarvam Saaras STT.",
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = this.language;

      rec.onresult = (event) => {
        if (!this.active || this.paused || this.muted) return;

        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const chunk = event.results[i][0]?.transcript ?? "";
          if (event.results[i].isFinal) {
            this.bufferedFinal += ` ${chunk}`;
          } else {
            interim += chunk;
          }
        }

        const combined = `${this.bufferedFinal} ${interim}`.trim();
        if (combined && this.currentState === "speaking") {
          this.interruptSpeech();
        }
        this.callbacks.onInterimTranscript(combined);

        if (this.bufferedFinal.trim().length > 0) {
          if (this.endTurnTimer) clearTimeout(this.endTurnTimer);
          this.endTurnTimer = setTimeout(() => {
            const turn = this.bufferedFinal.trim();
            this.bufferedFinal = "";
            this.callbacks.onInterimTranscript("");
            if (turn && this.active && !this.paused && !this.muted) {
              this.callbacks.onFinalUserTurn(turn);
            }
          }, 1150);
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === "no-speech" || ev.error === "aborted") return;
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          this.callbacks.onNotice(
            "Speech recognition permission denied. You can still type your message below.",
          );
        }
      };

      rec.onend = () => {
        // Keep continuous loop alive until explicitly paused/muted/stopped
        if (this.active && !this.paused && !this.muted) {
          setTimeout(() => {
            if (this.active && !this.paused && !this.muted) {
              this.startRecognition();
            }
          }, 180);
        }
      };

      this.recognition = rec;
      rec.start();
    } catch {
      // Ignore already-started recognition errors
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.stream) {
      this.stream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
    if (muted) {
      this.stopRecognitionSafely();
      this.callbacks.onLevel(0);
      if (this.currentState === "listening") this.setState("idle");
    } else if (this.active && !this.paused) {
      this.startRecognition();
      this.setState("listening");
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.stopSpeechPlayback();
      this.stopRecognitionSafely();
      this.callbacks.onLevel(0);
      this.setState("idle");
    } else if (this.active && !this.muted) {
      this.startRecognition();
      this.setState("listening");
    }
  }

  markThinking(): void {
    if (this.active || this.currentState !== "disconnected") {
      this.setState("thinking");
    }
  }

  interruptSpeech(): void {
    this.stopSpeechPlayback();
    this.callbacks.onBargeIn?.();
    this.setState("interrupted");
    setTimeout(() => {
      if (this.active && !this.paused && !this.muted && this.currentState === "interrupted") {
        this.setState("listening");
      } else if (!this.active && this.currentState === "interrupted") {
        this.setState("idle");
      }
    }, 320);
  }

  stopSpeechPlayback(): void {
    if (this.activeAudioEl) {
      try {
        this.activeAudioEl.pause();
        this.activeAudioEl.src = "";
      } catch {
        // Ignore cleanup failures
      }
      this.activeAudioEl = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Plays spoken reply via Sarvam Bulbul proxy when configured; gracefully falls back
   * to browser `SpeechSynthesis`. Leaves session in `listening` afterwards if active.
   */
  async speakReply(
    text: string,
    language: SupportedLocale,
    signal?: AbortSignal,
    tryServerTts = true,
  ): Promise<void> {
    this.stopSpeechPlayback();
    this.setState("speaking");

    // 1) Try server-side Sarvam Bulbul proxy only when live provider is configured
    if (tryServerTts) {
      try {
        const res = await fetch("/api/v1/assistant/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, language }),
          signal,
        });
        if (res.ok && !signal?.aborted) {
          const payload = (await res.json()) as {
            configured?: boolean;
            audioBase64?: string;
            mimeType?: string;
          };
          if (payload.configured !== false && payload.audioBase64) {
            await new Promise<void>((resolve) => {
              const audio = new Audio(
                `data:${payload.mimeType || "audio/wav"};base64,${payload.audioBase64}`,
              );
              this.activeAudioEl = audio;
              const finish = () => {
                this.activeAudioEl = null;
                resolve();
              };
              audio.onended = finish;
              audio.onerror = finish;
              audio.play().catch(finish);
            });
            this.finishSpeakingState();
            return;
          }
        }
      } catch {
        if (signal?.aborted) return;
        // Fall through cleanly to browser SpeechSynthesis
      }
    }

    if (signal?.aborted) return;

    // 2) Graceful browser SpeechSynthesis fallback
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      await new Promise<void>((resolve) => {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language;
        utterance.rate = 0.96;
        const done = () => resolve();
        utterance.onend = done;
        utterance.onerror = done;
        try {
          window.speechSynthesis.speak(utterance);
        } catch {
          resolve();
        }
      });
    }

    if (!signal?.aborted) {
      this.finishSpeakingState();
    }
  }

  private finishSpeakingState(): void {
    if (this.active && !this.paused && !this.muted) {
      this.setState("listening");
    } else {
      this.setState("idle");
    }
  }

  private stopRecognitionSafely(): void {
    if (this.recognition) {
      const r = this.recognition;
      r.onend = null;
      r.onresult = null;
      r.onerror = null;
      try {
        r.stop();
      } catch {
        // Ignore
      }
      this.recognition = null;
    }
  }

  stop(): void {
    this.active = false;
    this.paused = false;
    this.muted = false;
    this.bufferedFinal = "";
    if (this.endTurnTimer) {
      clearTimeout(this.endTurnTimer);
      this.endTurnTimer = null;
    }
    if (this.rafId !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopSpeechPlayback();
    this.stopRecognitionSafely();
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
      this.analyser = null;
    }
    this.callbacks.onLevel(0);
    this.callbacks.onInterimTranscript("");
    this.setState("idle");
  }
}
