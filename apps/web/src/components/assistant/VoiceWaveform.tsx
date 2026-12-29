"use client";

import type { AssistantVisualState } from "@/lib/assistant/voice-session";

const BAR_WEIGHTS = [0.35, 0.55, 0.78, 0.96, 1, 0.85, 0.62, 0.9, 0.72, 0.48, 0.35];

interface VoiceWaveformProps {
  state: AssistantVisualState;
  level: number;
  className?: string;
}

export function VoiceWaveform({ state, level, className = "" }: VoiceWaveformProps) {
  const isAnimated =
    state === "listening" ||
    state === "speaking" ||
    state === "thinking" ||
    state === "processing" ||
    state === "generating";
  const baseEnergy =
    state === "speaking"
      ? 0.68
      : state === "listening"
        ? Math.max(0.28, level)
        : state === "thinking" || state === "processing" || state === "generating"
          ? 0.45
          : 0.14;

  return (
    <div
      aria-hidden="true"
      className={`flex h-9 items-center justify-center gap-1.5 ${className}`}
    >
      {BAR_WEIGHTS.map((weight, idx) => {
        const heightPct = Math.min(100, Math.max(16, Math.round(weight * baseEnergy * 100)));
        return (
          <span
            key={idx}
            className={`w-1 rounded-full transition-all duration-150 ${
              isAnimated && level < 0.08 ? "landing-wave-bar" : ""
            }`}
            style={{
              height: `${heightPct}%`,
              animationDelay: `${idx * 90}ms`,
              background:
                state === "interrupted" || state === "thinking"
                  ? "linear-gradient(180deg, #F4D69A 0%, #C87958 100%)"
                  : "linear-gradient(180deg, #FFF3D1 0%, #D6A45F 65%, #C87958 100%)",
              opacity: state === "disconnected" ? 0.35 : 0.9,
            }}
          />
        );
      })}
    </div>
  );
}
