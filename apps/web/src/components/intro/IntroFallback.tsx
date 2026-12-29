"use client";

import { ArrowRight } from "lucide-react";
import { INTRO_COPY } from "@/lib/intro/constants";
import { SetuEmblemMark } from "./SetuEmblemMark";

interface IntroFallbackProps {
  reason: "reduced-motion" | "webgl-unavailable";
  onEnter: () => void;
}

/**
 * Serene, accessible Midnight Embrace presentation for prefers-reduced-motion
 * or environments where WebGL is unavailable. Never leaves the visitor trapped.
 */
export function IntroFallback({ reason, onEnter }: IntroFallbackProps) {
  return (
    <main className="relative flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden bg-[var(--midnight-plum)] px-6 py-12 text-center text-[var(--soft-ivory)]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 54% at 50% 42%, rgb(214 164 95 / 12%), transparent 62%), radial-gradient(ellipse 85% 75% at 50% 50%, rgb(16 36 58 / 88%), #040a12 100%)",
        }}
      />
      <div className="relative z-10 flex max-w-2xl flex-col items-center">
        <SetuEmblemMark className="mb-6 w-48 sm:w-64 drop-shadow-[0_0_24px_rgba(231,197,138,0.28)]" />
        <h1 className="font-[family-name:var(--font-display)] text-[clamp(3.2rem,11vw,6.4rem)] font-medium leading-none tracking-[0.26em] text-[var(--soft-ivory)] pl-[0.26em]">
          {INTRO_COPY.brandName}
        </h1>
        <div
          aria-hidden="true"
          className="my-5 h-px w-28 bg-gradient-to-r from-transparent via-[var(--champagne-gold)] to-transparent opacity-70"
        />
        <p className="max-w-lg text-balance text-[clamp(0.95rem,2vw,1.15rem)] font-normal leading-relaxed tracking-[0.04em] text-[var(--soft-ivory)]/88">
          {INTRO_COPY.tagline}
        </p>
        <p className="mt-4 text-xs tracking-[0.14em] text-[var(--champagne-gold)]/75 uppercase">
          {reason === "reduced-motion"
            ? INTRO_COPY.fallbackStatus
            : "Simplified visual presentation"}
        </p>
        <button
          type="button"
          onClick={onEnter}
          className="intro-enter-btn mt-10"
        >
          <span>{INTRO_COPY.enterLabel}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </main>
  );
}
