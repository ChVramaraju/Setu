"use client";

import type { SupportedLocale } from "@setu/shared-types";
import { requestSarvamStt } from "@/services/sarvam-adapter";
import { normalizeSetuLocale } from "./language-detect";

export type AssistantVisualState =
  | "idle"
  | "listening"
  | "processing"
  | "thinking"
  | "generating"
  | "speaking"
  | "paused"
  | "error"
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
  onFinalUserTurn: (
    text: string,
    meta?: { detectedLanguage?: SupportedLocale; sttMs?: number; sttProvider?: string },
  ) => void;
  onLevel: (level: number) => void;
  onNotice: (message: string | null) => void;
  onFirstAudio?: (ttfbMs: number, speaker?: string) => void;
  onBargeIn?: () => void;
}

const FEMALE_VOICE_HINTS = [
  "neerja",
  "heera",
  "lekha",
  "kalpana",
  "veena",
  "shruti",
  "kavya",
  "aditi",
  "aparna",
  "priya",
  "shreya",
  "samantha",
  "zira",
  "hazel",
  "susan",
  "aria",
  "jenny",
  "sonia",
  "libby",
  "moira",
  "karen",
  "tessa",
  "female",
  "woman",
  "swara",
  "ananya",
  "padma",
  "vani",
  "pallavi",
  "kalyani",
];

const MALE_VOICE_HINTS = [
  "david",
  "mark",
  "ravi",
  "rishi",
  "daniel",
  "george",
  "james",
  "thomas",
  "prabhat",
  "hemant",
  "madhur",
  "mohan",
  "valluvar",
  "gagan",
  "midhun",
  "male",
  "man",
  "boy",
  "richard",
  "guy",
  "sean",
];

/**
 * Selects the best available female SpeechSynthesis voice for the requested locale
 * when browser fallback is used. Returns `null` if no non-male matching voice exists.
 */
export function pickBestFemaleSpeechVoice(
  language: SupportedLocale,
  voices?: SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  const list =
    voices ??
    (typeof window !== "undefined" && "speechSynthesis" in window
      ? window.speechSynthesis.getVoices()
      : []);
  if (!list || list.length === 0) return null;

  const targetLang = language.toLowerCase();
  const baseLang = targetLang.split("-")[0] ?? targetLang;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    const lang = v.lang.toLowerCase();
    const isMale = MALE_VOICE_HINTS.some((h) => name.includes(h));
    if (isMale) return -100;
    const isFemale = FEMALE_VOICE_HINTS.some((h) => name.includes(h));
    const exactLang = lang === targetLang;
    const sameBase = lang.startsWith(baseLang);
    if (!exactLang && !sameBase && !lang.startsWith("en-in")) return -50;
    let score = 0;
    if (isFemale) score += 50;
    if (exactLang) score += 30;
    else if (sameBase) score += 20;
    else if (lang.startsWith("en-in")) score += 5;
    if (name.includes("natural") || name.includes("google") || name.includes("neural")) score += 6;
    return score;
  };

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = 0;
  for (const voice of list) {
    const sc = scoreVoice(voice);
    if (sc > bestScore) {
      bestScore = sc;
      best = voice;
    }
  }
  return best;
}

function getVoicesWithWait(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve([]);
  }
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(window.speechSynthesis.getVoices()), 350);
    window.speechSynthesis.addEventListener(
      "voiceschanged",
      () => {
        window.clearTimeout(timer);
        resolve(window.speechSynthesis.getVoices());
      },
      { once: true },
    );
  });
}

interface QueuedAudioSegment {
  epoch: number;
  text: string;
  language: SupportedLocale;
  tryServerTts: boolean;
  audioPromise: Promise<{ objectUrl?: string; speaker?: string; fallbackText?: string; aborted?: boolean }>;
}

const POST_SPEECH_COOLDOWN_MS = 460;
const VAD_SPEECH_RMS_THRESHOLD = 0.032;
const VAD_SILENCE_STOP_MS = 920;
const VAD_MIN_SPEECH_MS = 320;
const VAD_MAX_UTTERANCE_MS = 20_000;

/**
 * Half-duplex echo-safe multilingual voice controller:
 * - Suspends mic tracks + stops STT whenever Setu enters processing, generating, or speaking
 *   so speaker output can NEVER loop back into STT as a fake user utterance.
 * - Uses Saaras v4 auto-detect STT (no forced language) when `useServerStt` is enabled,
 *   returning native script + detected BCP-47 locale across all supported Indian languages.
 * - Streams Bulbul v4 Flash MP3 chunks via an ordered prefetch queue so segment 1 starts
 *   playing in ~230ms–500ms while later segments synthesize in parallel behind it.
 * - Applies a 460ms acoustic settle cooldown after playback/interruption before reopening mic.
 * - Uses `sessionEpoch` to discard stale STT/TTS results from canceled/interrupted turns.
 */
export class SetuVoiceSessionController {
  private callbacks: VoiceSessionCallbacks;
  private language: SupportedLocale = "en-IN";
  private useServerStt = false;
  private active = false;
  private muted = false;
  private paused = false;
  private currentState: AssistantVisualState = "idle";
  private sessionEpoch = 0;

  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;

  // Browser Web Speech fallback
  private recognition: SpeechRecognitionLike | null = null;
  private endTurnTimer: ReturnType<typeof setTimeout> | null = null;
  private bufferedFinal = "";

  // Server Saaras v4 utterance VAD recorder
  private recorder: MediaRecorder | null = null;
  private recordChunks: Blob[] = [];
  private speechStartedAt: number | null = null;
  private lastVoiceAt = 0;
  private discardCurrentRecording = false;
  private sttAbort: AbortController | null = null;
  private lastSubmittedTranscript = "";
  private lastSubmittedAt = 0;

  // Cooldown timer before reopening mic after speech ends or interruption
  private resumeTimer: ReturnType<typeof setTimeout> | null = null;
  private visibilityListener: (() => void) | null = null;

  // Ordered streaming TTS queue
  private ttsQueue: QueuedAudioSegment[] = [];
  private ttsPlaying = false;
  private ttsAbort: AbortController | null = null;
  private activeAudioEl: HTMLAudioElement | null = null;
  private activeObjectUrls = new Set<string>();
  private reportedFirstAudioEpoch = -1;
  private queueFinishedWaiters: Array<{ epoch: number; resolve: () => void }> = [];

  constructor(callbacks: VoiceSessionCallbacks) {
    this.callbacks = callbacks;
  }

  private setState(next: AssistantVisualState): void {
    this.currentState = next;
    this.callbacks.onStateChange(next);
  }

  setUseServerStt(enabled: boolean): void {
    this.useServerStt = enabled;
  }

  setLanguage(language: SupportedLocale): void {
    this.language = language;
    if (!this.useServerStt && this.recognition && this.isMicOpen()) {
      try {
        this.recognition.stop();
      } catch {
        // Restart applies updated language
      }
    }
  }

  getState(): AssistantVisualState {
    return this.currentState;
  }

  isMicOpen(): boolean {
    return (
      this.active &&
      !this.paused &&
      !this.muted &&
      this.currentState === "listening"
    );
  }

  nextEpoch(): number {
    this.sessionEpoch += 1;
    return this.sessionEpoch;
  }

  async start(language: SupportedLocale, options?: { useServerStt?: boolean }): Promise<boolean> {
    this.language = language;
    if (options?.useServerStt !== undefined) {
      this.useServerStt = options.useServerStt;
    }
    this.stop();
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
      this.setState("disconnected");
      this.active = false;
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

    // Handle hardware disconnect / permission revocation cleanly
    this.stream.getAudioTracks().forEach((track) => {
      track.onended = () => {
        if (!this.active) return;
        this.callbacks.onNotice("Microphone disconnected or permission revoked. Type below to continue.");
        this.stop();
        this.setState("error");
      };
    });

    if (typeof document !== "undefined") {
      this.visibilityListener = () => {
        if (document.hidden && this.active && !this.paused) {
          this.setPaused(true);
          this.callbacks.onNotice("Microphone paused while tab is in the background.");
        }
      };
      document.addEventListener("visibilitychange", this.visibilityListener);
    }

    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

    this.enterListening();
    return true;
  }

  private clearResumeTimer(): void {
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
  }

  private setStreamTracksEnabled(enabled: boolean): void {
    if (!this.stream) return;
    this.stream.getAudioTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  /**
   * HARD ECHO GUARD: Physically disables mic input, stops active recorders/recognition,
   * and clears pending transcript buffers so Setu NEVER captures her own speech.
   */
  private suspendMicCapture(): void {
    this.clearResumeTimer();
    if (this.endTurnTimer) {
      clearTimeout(this.endTurnTimer);
      this.endTurnTimer = null;
    }
    this.bufferedFinal = "";
    this.callbacks.onInterimTranscript("");
    this.callbacks.onLevel(0);
    this.setStreamTracksEnabled(false);
    this.stopRecognitionSafely();
    this.stopServerRecorder(true);
  }

  private enterListening(): void {
    this.clearResumeTimer();
    if (!this.active || this.paused || this.muted) return;
    this.setStreamTracksEnabled(true);
    this.setState("listening");
    if (this.useServerStt && typeof MediaRecorder !== "undefined") {
      this.startServerRecorder();
    } else {
      this.startRecognition();
    }
  }

  private scheduleResumeListening(delayMs = POST_SPEECH_COOLDOWN_MS): void {
    this.clearResumeTimer();
    if (!this.active || this.paused || this.muted) {
      this.setState(this.paused ? "paused" : "idle");
      return;
    }
    const targetEpoch = this.sessionEpoch;
    this.resumeTimer = setTimeout(() => {
      this.resumeTimer = null;
      if (targetEpoch !== this.sessionEpoch) return;
      if (!this.active || this.paused || this.muted || this.ttsPlaying) return;
      this.enterListening();
    }, delayMs);
  }

  private startLevelMonitor(): void {
    const buffer = new Uint8Array(this.analyser?.frequencyBinCount ?? 64);

    const tick = () => {
      if (!this.active) return;
      // STRICT HALF-DUPLEX: only analyze mic energy while actively in `listening` state.
      if (this.analyser && this.isMicOpen()) {
        this.analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) {
          const v = (buffer[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buffer.length);
        this.callbacks.onLevel(Math.min(1, rms * 3.8));

        if (this.useServerStt && this.recorder && this.recorder.state === "recording") {
          const now = performance.now();
          if (rms >= VAD_SPEECH_RMS_THRESHOLD) {
            if (this.speechStartedAt === null) {
              this.speechStartedAt = now;
              this.callbacks.onInterimTranscript("Listening...");
            }
            this.lastVoiceAt = now;
          } else if (this.speechStartedAt !== null) {
            const spokenDur = now - this.speechStartedAt;
            const silenceDur = now - this.lastVoiceAt;
            if (spokenDur >= VAD_MIN_SPEECH_MS && silenceDur >= VAD_SILENCE_STOP_MS) {
              this.finalizeServerUtterance();
            } else if (now - this.speechStartedAt >= VAD_MAX_UTTERANCE_MS) {
              this.finalizeServerUtterance();
            }
          }
        }
      } else {
        this.callbacks.onLevel(0);
      }
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private startServerRecorder(): void {
    if (!this.stream || typeof MediaRecorder === "undefined") return;
    this.stopServerRecorder(true);
    this.recordChunks = [];
    this.speechStartedAt = null;
    this.lastVoiceAt = 0;
    this.discardCurrentRecording = false;
    try {
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const rec = mime ? new MediaRecorder(this.stream, { mimeType: mime }) : new MediaRecorder(this.stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0 && !this.discardCurrentRecording) {
          this.recordChunks.push(ev.data);
        }
      };
      rec.onstop = () => {
        const shouldDiscard = this.discardCurrentRecording;
        const chunks = this.recordChunks;
        this.recordChunks = [];
        this.speechStartedAt = null;
        if (shouldDiscard || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (blob.size < 1024) {
          this.scheduleResumeListening(150);
          return;
        }
        void this.submitUtteranceToSaaras(blob);
      };
      this.recorder = rec;
      rec.start(150);
    } catch {
      this.callbacks.onNotice(
        "Audio recorder unavailable; switching to browser speech recognition.",
      );
      this.useServerStt = false;
      this.startRecognition();
    }
  }

  private stopServerRecorder(discard: boolean): void {
    this.discardCurrentRecording = discard;
    if (this.recorder) {
      const r = this.recorder;
      this.recorder = null;
      if (r.state !== "inactive") {
        try {
          r.stop();
        } catch {
          // Ignore stop errors
        }
      }
    }
  }

  private finalizeServerUtterance(): void {
    if (!this.recorder || this.recorder.state !== "recording") return;
    // Immediately suspend mic capture before uploading audio so Setu can never self-trigger.
    this.setStreamTracksEnabled(false);
    this.setState("processing");
    this.callbacks.onInterimTranscript("Detecting language & transcribing...");
    this.stopServerRecorder(false);
  }

  private async submitUtteranceToSaaras(blob: Blob): Promise<void> {
    const epoch = this.nextEpoch();
    this.sttAbort?.abort();
    const ctrl = new AbortController();
    this.sttAbort = ctrl;

    const started = performance.now();
    // Auto-detect spoken language natively via Saaras v4 (no forced language_code!).
    const res = await requestSarvamStt(blob, {
      language: "auto",
      mode: "transcribe",
      signal: ctrl.signal,
    });
    if (ctrl.signal.aborted || epoch !== this.sessionEpoch) return;

    this.callbacks.onInterimTranscript("");
    if (!res.ok || !res.data) {
      this.callbacks.onNotice(
        res.error?.message || "Could not transcribe audio. Speak again or type below.",
      );
      this.scheduleResumeListening(350);
      return;
    }

    const transcript = res.data.transcript.trim();
    if (!transcript) {
      this.scheduleResumeListening(200);
      return;
    }

    // Deduplicate accidental back-to-back identical submissions within 1.5s
    const now = Date.now();
    if (transcript === this.lastSubmittedTranscript && now - this.lastSubmittedAt < 1500) {
      this.scheduleResumeListening(200);
      return;
    }
    this.lastSubmittedTranscript = transcript;
    this.lastSubmittedAt = now;

    const detected = normalizeSetuLocale(res.data.detectedLanguage);
    const sttMs = res.data.latencyMs ?? Math.round(performance.now() - started);
    this.callbacks.onFinalUserTurn(transcript, {
      detectedLanguage: detected,
      sttMs,
      sttProvider: res.data.provider,
    });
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
        // Hard guard: ignore any delayed result unless actively listening
        if (!this.isMicOpen()) return;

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
        this.callbacks.onInterimTranscript(combined);

        if (this.bufferedFinal.trim().length > 0) {
          if (this.endTurnTimer) clearTimeout(this.endTurnTimer);
          this.endTurnTimer = setTimeout(() => {
            const turn = this.bufferedFinal.trim();
            this.bufferedFinal = "";
            this.callbacks.onInterimTranscript("");
            if (turn && this.isMicOpen()) {
              const now = Date.now();
              if (turn === this.lastSubmittedTranscript && now - this.lastSubmittedAt < 1500) {
                return;
              }
              this.lastSubmittedTranscript = turn;
              this.lastSubmittedAt = now;
              this.suspendMicCapture();
              this.setState("processing");
              this.callbacks.onFinalUserTurn(turn, { sttProvider: "browser-speech-recognition" });
            }
          }, 920);
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === "no-speech" || ev.error === "aborted") return;
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          this.callbacks.onNotice(
            "Speech recognition permission denied. You can still type your message below.",
          );
          this.setState("error");
        }
      };

      rec.onend = () => {
        // Restart ONLY when genuinely in active `listening` state (never during speaking/thinking!)
        if (this.isMicOpen()) {
          setTimeout(() => {
            if (this.isMicOpen()) {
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
    if (muted) {
      this.suspendMicCapture();
      if (this.currentState === "listening") this.setState("paused");
    } else if (this.active && !this.paused && !this.ttsPlaying && this.currentState !== "generating") {
      this.enterListening();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.nextEpoch();
      this.stopSpeechPlayback();
      this.suspendMicCapture();
      this.setState("paused");
    } else if (this.active && !this.muted) {
      this.enterListening();
    }
  }

  markProcessing(): void {
    this.suspendMicCapture();
    this.setState("processing");
  }

  markThinking(): void {
    this.suspendMicCapture();
    this.setState("generating");
  }

  interruptSpeech(): void {
    this.nextEpoch();
    this.sttAbort?.abort();
    this.stopSpeechPlayback();
    this.suspendMicCapture();
    this.callbacks.onBargeIn?.();
    this.setState("interrupted");
    this.scheduleResumeListening(POST_SPEECH_COOLDOWN_MS);
  }

  stopSpeechPlayback(): void {
    this.ttsAbort?.abort();
    this.ttsAbort = null;
    this.ttsQueue = [];
    this.ttsPlaying = false;
    if (this.activeAudioEl) {
      try {
        this.activeAudioEl.pause();
        this.activeAudioEl.src = "";
      } catch {
        // Ignore cleanup failures
      }
      this.activeAudioEl = null;
    }
    for (const url of this.activeObjectUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    }
    this.activeObjectUrls.clear();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    const waiters = this.queueFinishedWaiters;
    this.queueFinishedWaiters = [];
    waiters.forEach((w) => w.resolve());
  }

  private async fetchTtsStreamChunk(
    text: string,
    language: SupportedLocale,
    tryServerTts: boolean,
    signal: AbortSignal,
  ): Promise<{ objectUrl?: string; speaker?: string; fallbackText?: string; aborted?: boolean }> {
    if (tryServerTts) {
      try {
        const res = await fetch("/api/v1/assistant/tts/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, language, codec: "mp3", sampleRate: 24000 }),
          signal,
        });
        if (signal.aborted) return { aborted: true };
        const ct = res.headers.get("content-type") || "";
        if (res.ok && ct.includes("audio/mpeg")) {
          const blob = await res.blob();
          if (signal.aborted) return { aborted: true };
          if (blob.size > 0) {
            const url = URL.createObjectURL(blob);
            this.activeObjectUrls.add(url);
            return {
              objectUrl: url,
              speaker: res.headers.get("x-setu-speaker") || undefined,
            };
          }
        }
      } catch {
        if (signal.aborted) return { aborted: true };
      }
    }
    return { fallbackText: text };
  }

  /**
   * Starts synthesizing a speakable sentence immediately and appends it to the
   * ordered playback queue so segment 1 plays right away while segment 2 prefetches.
   */
  enqueueSpeechSegment(
    text: string,
    language: SupportedLocale,
    epoch: number,
    tryServerTts: boolean,
    turnStartedAt?: number,
  ): void {
    const clean = text.trim();
    if (!clean || epoch !== this.sessionEpoch) return;
    if (!this.ttsAbort) {
      this.ttsAbort = new AbortController();
    }
    const signal = this.ttsAbort.signal;
    const audioPromise = this.fetchTtsStreamChunk(clean, language, tryServerTts, signal);
    this.ttsQueue.push({ epoch, text: clean, language, tryServerTts, audioPromise });

    // Suspend microphone BEFORE first audio ever starts playing!
    this.suspendMicCapture();
    if (!this.ttsPlaying) {
      void this.drainSpeechQueue(epoch, turnStartedAt);
    }
  }

  waitForSpeechQueue(epoch: number): Promise<void> {
    if (!this.ttsPlaying && this.ttsQueue.length === 0) return Promise.resolve();
    return new Promise((resolve) => {
      this.queueFinishedWaiters.push({ epoch, resolve });
    });
  }

  private async drainSpeechQueue(epoch: number, turnStartedAt?: number): Promise<void> {
    this.ttsPlaying = true;
    while (this.ttsQueue.length > 0 && epoch === this.sessionEpoch) {
      const seg = this.ttsQueue.shift()!;
      if (seg.epoch !== this.sessionEpoch) break;

      const fetched = await seg.audioPromise;
      if (fetched.aborted || seg.epoch !== this.sessionEpoch) break;

      this.suspendMicCapture();
      this.setState("speaking");

      if (turnStartedAt && this.reportedFirstAudioEpoch !== epoch) {
        this.reportedFirstAudioEpoch = epoch;
        this.callbacks.onFirstAudio?.(Math.round(performance.now() - turnStartedAt), fetched.speaker);
      }

      if (fetched.objectUrl) {
        await new Promise<void>((resolve) => {
          const audio = new Audio(fetched.objectUrl!);
          this.activeAudioEl = audio;
          const finish = () => {
            this.activeAudioEl = null;
            if (fetched.objectUrl) {
              this.activeObjectUrls.delete(fetched.objectUrl);
              try {
                URL.revokeObjectURL(fetched.objectUrl);
              } catch {
                // Ignore
              }
            }
            resolve();
          };
          audio.onended = finish;
          audio.onerror = finish;
          audio.play().catch(finish);
        });
      } else if (fetched.fallbackText && typeof window !== "undefined" && "speechSynthesis" in window) {
        const voices = await getVoicesWithWait();
        if (seg.epoch !== this.sessionEpoch) break;
        const chosenFemale = pickBestFemaleSpeechVoice(seg.language, voices);
        if (!chosenFemale) {
          this.callbacks.onNotice(
            "Using browser speech fallback (no dedicated female voice installed for this language on your device — not Sarvam AI).",
          );
        } else if (!seg.tryServerTts) {
          this.callbacks.onNotice(
            `Using browser speech fallback (${chosenFemale.name}) — not Sarvam Bulbul AI.`,
          );
        }
        await new Promise<void>((resolve) => {
          const utterance = new SpeechSynthesisUtterance(fetched.fallbackText!);
          utterance.lang = seg.language;
          if (chosenFemale) utterance.voice = chosenFemale;
          utterance.rate = 0.96;
          utterance.pitch = chosenFemale ? 1.0 : 1.08;
          utterance.onend = () => resolve();
          utterance.onerror = () => resolve();
          try {
            window.speechSynthesis.speak(utterance);
          } catch {
            resolve();
          }
        });
      }
    }

    this.ttsPlaying = false;
    this.ttsAbort = null;
    const waiters = this.queueFinishedWaiters;
    this.queueFinishedWaiters = [];
    waiters.forEach((w) => w.resolve());

    if (epoch === this.sessionEpoch) {
      this.scheduleResumeListening(POST_SPEECH_COOLDOWN_MS);
    }
  }

  /**
   * Single-call convenience wrapper (used by Repeat Last Reply and unit tests).
   */
  async speakReply(
    text: string,
    language: SupportedLocale,
    signal?: AbortSignal,
    tryServerTts = true,
  ): Promise<void> {
    this.stopSpeechPlayback();
    const epoch = this.nextEpoch();
    const abortHandler = () => this.stopSpeechPlayback();
    signal?.addEventListener("abort", abortHandler, { once: true });
    try {
      this.enqueueSpeechSegment(text, language, epoch, tryServerTts);
      await this.waitForSpeechQueue(epoch);
    } finally {
      signal?.removeEventListener("abort", abortHandler);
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
    this.nextEpoch();
    this.active = false;
    this.paused = false;
    this.muted = false;
    this.bufferedFinal = "";
    this.clearResumeTimer();
    this.sttAbort?.abort();
    this.sttAbort = null;
    if (this.endTurnTimer) {
      clearTimeout(this.endTurnTimer);
      this.endTurnTimer = null;
    }
    if (this.rafId !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.visibilityListener && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibilityListener);
      this.visibilityListener = null;
    }
    this.stopSpeechPlayback();
    this.stopRecognitionSafely();
    this.stopServerRecorder(true);
    if (this.stream) {
      this.stream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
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
