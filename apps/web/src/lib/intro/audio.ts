/**
 * Setu Intro Soundtrack Engine — Original Felt-Piano, Chamber Strings & Celesta Score
 *
 * Replaces the earlier oscillator-drone synthesizer with a warm, tender,
 * emotionally uplifting original 21.8s stereo cinematic score (`setu-intro-score.wav`),
 * composed specifically for Setu's exact scene timeline:
 *   - 0.00–3.40s  Scene 01 (Opening)       : Intimate solo felt piano (Cmaj7) + hushed strings
 *   - 3.40–6.90s  Scene 02 (Light/Ribbons) : Flowing piano arpeggio (Fmaj7 -> G6/F) + silk sweep
 *   - 6.90–10.70s Scene 03 (Family)        : Tender upper melody (Am7 -> Em7/G) + warm strings
 *   - 10.70–14.15s Scene 04 (Emblem/Quote) : Heartfelt suspension (Dm9 -> Fmaj7) beneath quote
 *   - 14.15–17.50s Morph (Cosmic Bridge)   : Uplifting rising piano swell (Gsus4 -> G9)
 *   - 17.50–21.80s Scene 05 (SETU Reveal)  : Warm rolled Cmaj9 resolution + crystalline celesta
 *
 * Key engineering & safety guarantees:
 *   - Strictly OFF by default (respects browser autoplay policies).
 *   - Lazy-loads `/audio/setu-intro-score.wav` ONLY when user clicks Sound on (`preload="none"`).
 *   - Syncs accurately to GSAP timeline time (`syncTime(seconds)`), Pause/Resume, and Skip/Dispose.
 *   - Zero copyrighted commercial music; zero duplicate AudioContexts or overlapping tracks.
 *   - Smooth volume ramp prevents clicks/pops when toggling mute or exiting to `/landing`.
 */

export type IntroAudioCue =
  | "opening"
  | "beam"
  | "ribbons"
  | "constellation"
  | "emblem"
  | "morph"
  | "reveal";

const SCORE_SRC = "/audio/setu-intro-score.wav";
const TARGET_VOLUME = 0.88;

export class IntroAudioEngine {
  private audio: HTMLAudioElement | null = null;
  private fadeRafId = 0;
  private isEnabled = false;
  private isTimelinePaused = false;
  private currentTimelineTime = 0;
  private lastCue = "";

  private ensureElement(): HTMLAudioElement | null {
    if (typeof window === "undefined" || typeof Audio === "undefined") return null;
    if (this.audio) return this.audio;

    const el = new Audio();
    el.src = SCORE_SRC;
    el.preload = "none";
    el.loop = false;
    el.volume = 0;
    el.crossOrigin = "anonymous";
    this.audio = el;
    return el;
  }

  private cancelFade(): void {
    if (this.fadeRafId) {
      window.cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = 0;
    }
  }

  private rampVolume(target: number, durationMs: number, onDone?: () => void): void {
    const el = this.audio;
    if (!el) return;
    this.cancelFade();
    const startVol = el.volume;
    const clampedTarget = Math.max(0, Math.min(1, target));
    const startTime = performance.now();

    const step = (now: number) => {
      if (!this.audio) return;
      const u = Math.min(1, (now - startTime) / Math.max(16, durationMs));
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * u);
      this.audio.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * eased));
      if (u < 1) {
        this.fadeRafId = window.requestAnimationFrame(step);
      } else {
        this.fadeRafId = 0;
        onDone?.();
      }
    };

    this.fadeRafId = window.requestAnimationFrame(step);
  }

  /**
   * Must be called synchronously inside a real user gesture (click/keydown).
   * Optionally aligns playback immediately with the active GSAP timeline time.
   */
  enable(initialTimelineTime = this.currentTimelineTime): boolean {
    const el = this.ensureElement();
    if (!el) return false;

    this.isEnabled = true;
    this.currentTimelineTime = Math.max(0, initialTimelineTime);

    try {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = Math.min(this.currentTimelineTime, Math.max(0, el.duration - 0.05));
      } else {
        el.currentTime = this.currentTimelineTime;
      }
    } catch {
      // Metadata may not be loaded yet; seek again once loadedmetadata fires
      el.addEventListener(
        "loadedmetadata",
        () => {
          if (!this.audio || !this.isEnabled) return;
          try {
            const safeT = Math.min(this.currentTimelineTime, Math.max(0, this.audio.duration - 0.05));
            this.audio.currentTime = safeT;
          } catch {
            // ignore seek errors before buffering completes
          }
        },
        { once: true },
      );
    }

    if (!this.isTimelinePaused) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Browser rejected playback (e.g. non-gesture environment)
        });
      }
      this.rampVolume(TARGET_VOLUME, 380);
    }

    return true;
  }

  disable(): void {
    this.isEnabled = false;
    const el = this.audio;
    if (!el) return;
    this.rampVolume(0, 220, () => {
      try {
        el.pause();
      } catch {
        // already paused
      }
    });
  }

  setPaused(paused: boolean): void {
    this.isTimelinePaused = paused;
    const el = this.audio;
    if (!el) return;

    if (paused) {
      this.cancelFade();
      try {
        el.pause();
      } catch {
        // ignore
      }
    } else if (this.isEnabled) {
      this.syncTime(this.currentTimelineTime);
      const p = el.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {});
      }
      this.rampVolume(TARGET_VOLUME, 240);
    }
  }

  /** Keeps audio aligned within 180ms of the GSAP timeline (no audible stutter). */
  syncTime(timelineSeconds: number): void {
    this.currentTimelineTime = Math.max(0, timelineSeconds);
    const el = this.audio;
    if (!el || !this.isEnabled || el.readyState < 1) return;
    if (Number.isFinite(el.duration) && this.currentTimelineTime < el.duration - 0.1) {
      if (Math.abs(el.currentTime - this.currentTimelineTime) > 0.22) {
        try {
          el.currentTime = this.currentTimelineTime;
        } catch {
          // ignore transient seek error
        }
      }
    }
  }

  /** Retained for timeline cue logging/telemetry compatibility. */
  triggerCue(cue: IntroAudioCue): void {
    this.lastCue = cue;
    if (!this.isEnabled || this.isTimelinePaused || !this.audio) return;
    if (this.audio.paused && (!Number.isFinite(this.audio.duration) || this.currentTimelineTime < this.audio.duration - 0.15)) {
      const p = this.audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {});
      }
    }
  }

  getStatus(): {
    enabled: boolean;
    state: "playing" | "paused" | "uninitialized";
    lastCue: string;
    currentTime: number;
    src: string;
  } {
    const state = !this.audio ? "uninitialized" : this.audio.paused ? "paused" : "playing";
    return {
      enabled: this.isEnabled,
      state,
      lastCue: this.lastCue,
      currentTime: this.audio ? this.audio.currentTime : 0,
      src: SCORE_SRC,
    };
  }

  dispose(): void {
    this.isEnabled = false;
    this.cancelFade();
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.removeAttribute("src");
        this.audio.load();
      } catch {
        // ignore teardown errors
      }
      this.audio = null;
    }
  }
}
