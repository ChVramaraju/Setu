"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { AnimatePresence, motion } from "motion/react";
import {
  getSceneAtTime,
  INTRO_COPY,
  INTRO_DURATION,
  INTRO_SEEN_KEY,
  INTRO_TIMELINE,
  LANDING_ROUTE,
  RETURNING_FAST_DURATION,
  type IntroSceneId,
} from "@/lib/intro/constants";
import { IntroAudioEngine, type IntroAudioCue } from "@/lib/intro/audio";
import { IntroCanvas, type IntroMotionState } from "./IntroCanvas";
import { IntroControls } from "./IntroControls";
import { IntroFallback } from "./IntroFallback";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

function createInitialMotionState(): IntroMotionState {
  return {
    elapsed: 0,
    w1: 0,
    w2: 0,
    w3: 0,
    w4: 0,
    beamProgress: -1.12,
    beamOpacity: 0,
    waveFilamentOpacity: 0,
    waveFilamentReveal: 0,
    orbitFilamentOpacity: 0,
    orbitFilamentReveal: 0,
    rayOpacity: 0,
    emblemArcOpacity: 0,
    emblemArcReveal: 0,
    mirrorOpacity: 0,
    bloomMoment: 0,
    emblemFocus: 0,
    cosmic: 0,
    bridgeFlare: 0,
    bridgeDeckOpacity: 0,
    bridgeDeckReveal: 0,
    bridgeRibbonOpacity: 0,
    bridgeRibbonReveal: 0,
    silhouetteOpacity: 0,
    silhouetteReveal: 0,
    filamentOpacity: 0,
    filamentReveal: 0,
    starOpacity: 0,
    scene05Settle: 0,
    camX: 0,
    camY: 0.08,
    camZ: 11.4,
    camRoll: 0,
    lookY: 0,
  };
}

function getCueAtTime(t: number): IntroAudioCue {
  if (t >= INTRO_TIMELINE.scene05Start) return "reveal";
  if (t >= INTRO_TIMELINE.bridgeMorphStart) return "morph";
  if (t >= INTRO_TIMELINE.scene04Start) return "emblem";
  if (t >= INTRO_TIMELINE.scene03Start) return "constellation";
  if (t >= INTRO_TIMELINE.scene02Start) return "ribbons";
  if (t >= 0.35) return "beam";
  return "opening";
}

const SCENE_ANNOUNCEMENTS: Record<IntroSceneId, string> = {
  1: "Setu intro begins.",
  2: INTRO_COPY.connectionLine,
  3: `${INTRO_COPY.familyLinePrefix}${INTRO_COPY.familyLineHighlight}`,
  4: INTRO_COPY.scene04Quote,
  5: `${INTRO_COPY.brandName}. ${INTRO_COPY.tagline}`,
};

export function IntroExperience() {
  const router = useRouter();
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const [webglFailed, setWebglFailed] = useState(false);
  const [activeScene, setActiveScene] = useState<IntroSceneId>(1);
  const [showQuote, setShowQuote] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isExiting, setIsExiting] = useState(false);

  const motionStateRef = useRef<IntroMotionState>(createInitialMotionState());
  const isPausedRef = useRef(false);
  const isMutedRef = useRef(true);
  const showQuoteRef = useRef(false);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const audioRef = useRef<IntroAudioEngine | null>(null);
  const hasNavigatedRef = useRef(false);
  const lastSceneRef = useRef<IntroSceneId>(1);

  const navigateToLanding = useCallback(() => {
    if (hasNavigatedRef.current) return;
    hasNavigatedRef.current = true;
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch {
      // sessionStorage may be blocked in restricted contexts
    }
    setIsExiting(true);
    timelineRef.current?.pause();
    audioRef.current?.disable();
    window.setTimeout(() => {
      router.replace(LANDING_ROUTE);
    }, 360);
  }, [router]);

  const handleSkip = useCallback(() => {
    navigateToLanding();
  }, [navigateToLanding]);

  const handleTogglePause = useCallback(() => {
    const next = !isPausedRef.current;
    isPausedRef.current = next;
    setIsPaused(next);
    if (timelineRef.current) {
      if (next) {
        timelineRef.current.pause();
      } else {
        timelineRef.current.resume();
      }
    }
    audioRef.current?.setPaused(next);
  }, []);

  /**
   * Call AudioContext enable/resume synchronously inside the actual click gesture
   * (never inside a React setState updater callback, which can double-fire in StrictMode).
   */
  const handleToggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    if (nextMuted) {
      audioRef.current?.disable();
      return;
    }

    if (!audioRef.current) {
      audioRef.current = new IntroAudioEngine();
    }
    const started = audioRef.current.enable(timelineRef.current ? timelineRef.current.time() : 0);
    if (started && !isPausedRef.current) {
      const currentT = timelineRef.current ? timelineRef.current.time() : 0;
      audioRef.current.triggerCue(getCueAtTime(currentT));
    }
  }, []);

  const handleWebGLUnavailable = useCallback(() => {
    setWebglFailed(true);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion || webglFailed) return;

    const params = new URLSearchParams(window.location.search);
    const forceReplay = params.get("replay") === "1";

    let returningVisitor = false;
    if (!forceReplay) {
      try {
        returningVisitor = window.sessionStorage.getItem(INTRO_SEEN_KEY) === "1";
      } catch {
        returningVisitor = false;
      }
    }

    const s = motionStateRef.current;
    Object.assign(s, createInitialMotionState());

    if (returningVisitor) {
      Object.assign(s, {
        w1: 1,
        w2: 1,
        w3: 1,
        w4: 1,
        beamProgress: 1.15,
        beamOpacity: 0,
        waveFilamentOpacity: 0,
        orbitFilamentOpacity: 0,
        rayOpacity: 0,
        emblemArcOpacity: 0,
        mirrorOpacity: 0,
        emblemFocus: 1,
        cosmic: 1,
        bridgeFlare: 1,
        bridgeDeckOpacity: 1,
        bridgeDeckReveal: 1,
        bridgeRibbonOpacity: 1,
        bridgeRibbonReveal: 1,
        silhouetteOpacity: 1,
        silhouetteReveal: 1,
        filamentOpacity: 1,
        filamentReveal: 1,
        starOpacity: 1,
        scene05Settle: 1,
        camX: 0,
        camY: 0.08,
        camZ: 9.25,
        camRoll: 0,
        lookY: -0.18,
      });

      const fastTl = gsap.timeline({
        onStart: () => {
          lastSceneRef.current = 5;
          setActiveScene(5);
          audioRef.current?.triggerCue("reveal");
        },
        onComplete: () => navigateToLanding(),
      });
      fastTl.to(s, {
        camZ: 8.85,
        bloomMoment: 0.25,
        duration: RETURNING_FAST_DURATION * 0.72,
        ease: "power2.out",
      });
      fastTl.to(s, {
        bloomMoment: 0.06,
        duration: RETURNING_FAST_DURATION * 0.28,
        ease: "power2.inOut",
      });
      timelineRef.current = fastTl;

      return () => {
        fastTl.kill();
        timelineRef.current = null;
        audioRef.current?.dispose();
        audioRef.current = null;
      };
    }

    const tl = gsap.timeline({
      onUpdate: () => {
        const t = tl.time();
        s.elapsed = t;
        audioRef.current?.syncTime(t);
        const sceneNow = getSceneAtTime(t);
        if (sceneNow !== lastSceneRef.current) {
          lastSceneRef.current = sceneNow;
          setActiveScene(sceneNow);
        }
        const quoteVisible = t >= INTRO_TIMELINE.quoteStart && t < INTRO_TIMELINE.quoteEnd;
        if (quoteVisible !== showQuoteRef.current) {
          showQuoteRef.current = quoteVisible;
          setShowQuote(quoteVisible);
        }
      },
      onComplete: () => navigateToLanding(),
    });

    // Synchronised cinematic audio cues along the exact animation timeline
    tl.call(() => audioRef.current?.triggerCue("opening"), [], 0.05);
    tl.call(() => audioRef.current?.triggerCue("beam"), [], 0.4);
    tl.call(() => audioRef.current?.triggerCue("ribbons"), [], INTRO_TIMELINE.scene02Start);
    tl.call(() => audioRef.current?.triggerCue("constellation"), [], INTRO_TIMELINE.scene03Start);
    tl.call(() => audioRef.current?.triggerCue("emblem"), [], INTRO_TIMELINE.scene04Start + 0.45);
    tl.call(() => audioRef.current?.triggerCue("morph"), [], INTRO_TIMELINE.bridgeMorphStart);
    tl.call(() => audioRef.current?.triggerCue("reveal"), [], INTRO_TIMELINE.scene05Start);

    // ------------------------------------------------------------------
    // SCENES 01–04 — ANIMATIONS & TIMINGS PRESERVED
    // ------------------------------------------------------------------
    // SCENE 01 — Opening Universe (0.0s – 3.4s)
    tl.to(s, { camZ: 10.1, duration: 3.4, ease: "power1.inOut" }, 0);
    tl.to(s, { beamOpacity: 0.96, duration: 0.55, ease: "power2.out" }, 0.3);
    tl.to(s, { beamProgress: 1.12, duration: 2.65, ease: "power2.inOut" }, 0.35);
    tl.to(s, { beamOpacity: 0, duration: 0.85, ease: "power2.in" }, 2.75);

    // SCENE 02 — Horizontal Light & Silk Wave Ribbons (3.4s – 6.9s)
    tl.to(s, { w1: 1, duration: 1.75, ease: "power3.inOut" }, INTRO_TIMELINE.scene02Start - 0.15);
    tl.to(s, { camX: -0.45, camY: 0.22, camZ: 9.5, camRoll: -0.022, duration: 3.3, ease: "sine.inOut" }, 3.4);
    tl.to(s, { waveFilamentOpacity: 1, duration: 0.95, ease: "power2.out" }, 3.7);
    tl.to(s, { waveFilamentReveal: 1, duration: 2.0, ease: "power2.inOut" }, 3.7);
    tl.to(s, { waveFilamentOpacity: 0, duration: 0.9, ease: "power2.in" }, 6.15);

    // SCENE 03 — Family Constellation Orbits (6.9s – 10.7s)
    tl.to(s, { w2: 1, duration: 1.85, ease: "power3.inOut" }, INTRO_TIMELINE.scene03Start - 0.15);
    tl.to(s, { camX: 0.32, camY: 0.16, camZ: 10.85, camRoll: 0.016, duration: 3.6, ease: "sine.inOut" }, 6.9);
    tl.to(s, { orbitFilamentOpacity: 1, duration: 1.05, ease: "power2.out" }, 7.4);
    tl.to(s, { orbitFilamentReveal: 1, duration: 1.9, ease: "power2.inOut" }, 7.4);
    tl.to(s, { rayOpacity: 1, duration: 1.4, ease: "power2.out" }, 7.55);
    tl.to(s, { orbitFilamentOpacity: 0, duration: 0.85, ease: "power2.in" }, 10.05);

    // SCENE 04 — Circular Family-Connection Formation + Quotation (10.7s – 14.15s)
    tl.to(s, { w3: 1, duration: 2.25, ease: "power3.inOut" }, INTRO_TIMELINE.scene04Start - 0.1);
    tl.to(s, { emblemFocus: 1, duration: 2.1, ease: "power2.inOut" }, 10.7);
    tl.to(
      s,
      { camX: 0, camY: 0.18, camZ: 8.85, camRoll: 0, lookY: -0.08, duration: 2.9, ease: "power3.inOut" },
      10.7,
    );
    tl.to(s, { rayOpacity: 0.22, duration: 2.0, ease: "power2.inOut" }, 11.2);
    tl.to(s, { emblemArcOpacity: 1, duration: 1.35, ease: "power2.out" }, 12.1);
    tl.to(s, { emblemArcReveal: 1, duration: 1.5, ease: "power2.inOut" }, 12.1);
    tl.to(s, { mirrorOpacity: 0.92, duration: 1.3, ease: "power2.out" }, 12.4);
    tl.to(s, { bloomMoment: 0.65, duration: 0.45, ease: "power2.out" }, 13.15);
    tl.to(s, { bloomMoment: 0.12, duration: 0.8, ease: "power2.inOut" }, 13.6);

    // ------------------------------------------------------------------
    // SCENE 04 -> SCENE 05 DISSOLUTION & APPROVED COSMIC BRIDGE (14.15s – 21.6s)
    // ------------------------------------------------------------------
    const mStart = INTRO_TIMELINE.bridgeMorphStart;
    tl.to(s, { emblemArcOpacity: 0, duration: 0.95, ease: "power2.in" }, mStart);
    tl.to(s, { mirrorOpacity: 0, duration: 0.9, ease: "power2.in" }, mStart);
    tl.to(s, { rayOpacity: 0, duration: 0.85, ease: "power2.in" }, mStart);

    tl.to(s, { w4: 1, duration: 2.75, ease: "power3.inOut" }, mStart + 0.08);
    tl.to(s, { bridgeRibbonOpacity: 1, duration: 1.35, ease: "power2.out" }, mStart + 0.8);
    tl.to(s, { bridgeRibbonReveal: 1, duration: 1.85, ease: "power2.inOut" }, mStart + 0.8);
    tl.to(s, { bridgeDeckOpacity: 1, duration: 1.15, ease: "power2.out" }, mStart + 1.12);
    tl.to(s, { bridgeDeckReveal: 1, duration: 1.55, ease: "power3.out" }, mStart + 1.12);

    tl.to(s, { cosmic: 1, duration: 2.15, ease: "power2.inOut" }, mStart + 0.55);
    tl.to(s, { starOpacity: 1, duration: 1.85, ease: "power2.out" }, mStart + 0.95);
    tl.to(s, { bridgeFlare: 1, duration: 1.85, ease: "power2.out" }, mStart + 1.05);

    tl.to(s, { silhouetteOpacity: 1, duration: 1.05, ease: "power2.out" }, mStart + 1.38);
    tl.to(s, { silhouetteReveal: 1.06, duration: 1.45, ease: "power2.out" }, mStart + 1.38);

    tl.to(s, { filamentOpacity: 1, duration: 1.15, ease: "power2.out" }, mStart + 1.45);
    tl.to(s, { filamentReveal: 1, duration: 1.65, ease: "power2.out" }, mStart + 1.45);

    tl.to(
      s,
      { camX: 0, camY: 0.08, camZ: 9.05, camRoll: 0, lookY: -0.22, duration: 2.95, ease: "power3.inOut" },
      mStart + 0.35,
    );

    // SCENE 05 — Brand Reveal & Hold (17.5s – 21.6s)
    tl.to(s, { scene05Settle: 1, duration: 1.0, ease: "power2.out" }, INTRO_TIMELINE.scene05Start);
    tl.to(s, { camZ: 9.35, duration: 4.0, ease: "sine.out" }, INTRO_TIMELINE.scene05Start);
    tl.to({}, { duration: 0.01 }, INTRO_DURATION);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        navigateToLanding();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    timelineRef.current = tl;

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      tl.kill();
      timelineRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, [navigateToLanding, prefersReducedMotion, webglFailed]);

  if (prefersReducedMotion || webglFailed) {
    return (
      <IntroFallback
        reason={prefersReducedMotion ? "reduced-motion" : "webgl-unavailable"}
        onEnter={handleSkip}
      />
    );
  }

  return (
    <main
      className="relative min-h-[100svh] w-full overflow-hidden bg-[var(--midnight-plum)] text-[var(--soft-ivory)]"
      data-intro-scene={activeScene}
    >
      {/* Full-viewport live GPU WebGL scene */}
      <IntroCanvas
        motionStateRef={motionStateRef}
        isPausedRef={isPausedRef}
        onWebGLUnavailable={handleWebGLUnavailable}
      />

      {/* Discreet accessibility & playback controls */}
      <IntroControls
        isPaused={isPaused}
        isMuted={isMuted}
        showPlaybackControls
        onSkip={handleSkip}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
      />

      {/* Single polite live-region announcer */}
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {SCENE_ANNOUNCEMENTS[activeScene]}
      </p>

      {/* Scenes 02 & 03 Editorial Typography Overlay (preserved) */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center px-6 text-center">
        <AnimatePresence mode="wait">
          {activeScene === 2 ? (
            <motion.div
              key="scene-connection"
              initial={{ opacity: 0, y: 14, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -12, filter: "blur(8px)" }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              className="intro-scrim-pill"
            >
              <p className="intro-editorial-line max-w-3xl text-[clamp(1.75rem,4.6vw,3.45rem)] text-[var(--soft-ivory)]">
                {INTRO_COPY.connectionLine}
              </p>
            </motion.div>
          ) : null}

          {activeScene === 3 ? (
            <motion.div
              key="scene-family"
              initial={{ opacity: 0, y: 14, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -12, filter: "blur(8px)" }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
              className="intro-scrim-pill"
            >
              <p className="intro-editorial-line max-w-4xl text-[clamp(1.75rem,4.8vw,3.55rem)] text-[var(--soft-ivory)]">
                <span>{INTRO_COPY.familyLinePrefix}</span>
                <span className="italic text-[var(--warm-coral)] intro-coral-glow">
                  {INTRO_COPY.familyLineHighlight}
                </span>
              </p>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Scene 04 Meaningful Quotation — placed cleanly in the open lower space beneath the circular emblem */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[clamp(2.4rem,10.5vh,5.8rem)] z-20 flex justify-center px-6 text-center">
        <AnimatePresence>
          {showQuote ? (
            <motion.p
              key="scene-04-quote"
              initial={{ opacity: 0, y: 12, filter: "blur(6px)" }}
              animate={{ opacity: 0.94, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -8, filter: "blur(6px)" }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              className="intro-quote-line max-w-2xl text-balance text-[clamp(1.08rem,2.4vw,1.58rem)] text-[var(--soft-ivory)]"
            >
              {INTRO_COPY.scene04Quote}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Scene 05 Brand Reveal — preserved cleanly below the cosmic bridge */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[clamp(1.8rem,7vh,4.2rem)] z-20 flex flex-col items-center px-6 text-center">
        <AnimatePresence>
          {activeScene === 5 ? (
            <motion.div
              key="scene-brand"
              initial={{ opacity: 0, y: 16, filter: "blur(10px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center"
            >
              <h1 className="intro-brand-title pl-[0.28em] font-[family-name:var(--font-display)] text-[clamp(2.9rem,8.4vw,5.4rem)] font-medium leading-[0.95] tracking-[0.28em] text-[var(--soft-ivory)]">
                {INTRO_COPY.brandName}
              </h1>
              <motion.div
                aria-hidden="true"
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 0.85 }}
                transition={{ duration: 0.72, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="my-3 h-px w-[clamp(5.5rem,18vw,10.5rem)] origin-center bg-gradient-to-r from-transparent via-[#F5B84E] to-transparent sm:my-3.5"
              />
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 0.94, y: 0 }}
                transition={{ duration: 0.75, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-xl text-balance text-[clamp(0.84rem,1.75vw,1.05rem)] font-normal tracking-[0.11em] text-[var(--soft-ivory)]/92 sm:tracking-[0.14em]"
              >
                {INTRO_COPY.tagline}
              </motion.p>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Smooth midnight-navy crossfade veil into /landing */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-40 bg-[#040812] transition-opacity duration-500 ease-out ${
          isExiting ? "opacity-100" : "opacity-0"
        }`}
      />
    </main>
  );
}
