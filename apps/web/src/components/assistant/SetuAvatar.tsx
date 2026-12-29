"use client";

import Image from "next/image";
import type { AssistantVisualState } from "@/lib/assistant/voice-session";

interface SetuAvatarProps {
  state?: AssistantVisualState;
  size?: "sm" | "md" | "lg" | "xl";
  level?: number;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<SetuAvatarProps["size"]>, string> = {
  sm: "h-12 w-12",
  md: "h-24 w-24",
  lg: "h-36 w-36",
  xl: "h-44 w-44 sm:h-52 sm:w-52",
};

const STATE_RING_STYLES: Record<AssistantVisualState, string> = {
  idle: "border-[#D6A45F]/52 setu-avatar-idle",
  listening: "border-[#F4D69A]/92 setu-avatar-listening",
  processing: "border-[#C87958]/82",
  thinking: "border-[#C87958]/82",
  generating: "border-[#C87958]/88",
  speaking: "border-[#FFF3D1] setu-avatar-speaking",
  paused: "border-[#F3E7D4]/38",
  error: "border-[#C87958]/90",
  interrupted: "border-[#C87958] scale-[0.98]",
  disconnected: "border-[#F3E7D4]/25 grayscale-[35%]",
};

const ORBIT_SPARKS = [
  { top: "-6%", left: "50%", delay: "0s", size: 3.5 },
  { top: "24%", left: "98%", delay: "1.1s", size: 2.8 },
  { top: "82%", left: "88%", delay: "2.2s", size: 3.0 },
  { top: "94%", left: "36%", delay: "0.7s", size: 2.4 },
  { top: "30%", left: "-4%", delay: "1.8s", size: 3.2 },
];

/**
 * Approved Reference B permanent female Setu companion identity.
 * Feathered seamlessly into Midnight Navy with ambient sparkles & layered halos.
 */
export function SetuAvatar({
  state = "idle",
  size = "md",
  level = 0,
  className = "",
}: SetuAvatarProps) {
  const pulseScale = state === "listening" || state === "speaking" ? 1 + level * 0.08 : 1;
  const showSparks = size === "lg" || size === "xl";

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${SIZE_CLASSES[size]} ${className}`}
      data-assistant-state={state}
    >
      {/* Concentric breathing outer glow rings */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-2 rounded-full border border-[#D6A45F]/32 ${
          state === "thinking" || state === "generating" || state === "processing" || state === "listening" || state === "speaking" ? "landing-orb-ring" : ""
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-4 rounded-full border border-dashed border-[#F4D69A]/22 ${
          state === "speaking" || state === "thinking" || state === "generating" || state === "listening" ? "landing-orb-ring-delayed" : ""
        }`}
      />
      {showSparks && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-6 rounded-full border border-[#D6A45F]/10"
        />
      )}

      {/* Ambient delicate orbiting sparkle motes */}
      {showSparks &&
        ORBIT_SPARKS.map((sp, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="landing-aura-mote pointer-events-none absolute rounded-full bg-[#FFF3D1]"
            style={{
              top: sp.top,
              left: sp.left,
              width: sp.size,
              height: sp.size,
              animationDelay: sp.delay,
              boxShadow: "0 0 10px rgba(244, 214, 154, 0.9)",
              opacity: state === "disconnected" ? 0.2 : 0.85,
            }}
          />
        ))}

      {/* Reactive warm aura */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-5 rounded-full transition-transform duration-150"
        style={{
          transform: `scale(${pulseScale})`,
          background:
            state === "interrupted" || state === "thinking" || state === "generating" || state === "processing" || state === "error"
              ? "radial-gradient(circle, rgb(200 121 88 / 38%) 0%, rgb(214 164 95 / 12%) 46%, transparent 74%)"
              : state === "disconnected"
                ? "radial-gradient(circle, rgb(28 52 75 / 35%) 0%, transparent 72%)"
                : state === "speaking"
                  ? "radial-gradient(circle, rgb(255 243 209 / 34%) 0%, rgb(244 214 154 / 22%) 42%, transparent 76%)"
                  : "radial-gradient(circle, rgb(244 214 154 / 32%) 0%, rgb(214 164 95 / 14%) 46%, transparent 75%)",
        }}
      />

      {/* Portrait container */}
      <div
        className={`relative h-full w-full overflow-hidden rounded-full border bg-[#081522] transition-all duration-300 ${STATE_RING_STYLES[state]}`}
      >
        <Image
          src="/images/portal/setu-avatar.jpg"
          alt="Setu, your family companion"
          fill
          sizes="(max-width: 640px) 180px, 220px"
          quality={90}
          className="portal-avatar-feather object-cover object-top"
          priority={size === "lg" || size === "xl"}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 42%, transparent 48%, rgb(8 21 34 / 36%) 100%)",
          }}
        />
      </div>
    </div>
  );
}
