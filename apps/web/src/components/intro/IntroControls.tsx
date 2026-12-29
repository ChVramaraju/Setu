"use client";

import { ArrowRight, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { INTRO_COPY } from "@/lib/intro/constants";

interface IntroControlsProps {
  isPaused: boolean;
  isMuted: boolean;
  showPlaybackControls: boolean;
  onSkip: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

/**
 * Discreet, WCAG-compliant controls anchored unobtrusively at the viewport corner.
 * Intentionally avoids `aria-pressed` on buttons whose visible labels change.
 */
export function IntroControls({
  isPaused,
  isMuted,
  showPlaybackControls,
  onSkip,
  onTogglePause,
  onToggleMute,
}: IntroControlsProps) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 py-4 sm:px-7 sm:py-6"
      aria-label="Intro playback controls"
      role="region"
    >
      <div className="pointer-events-auto flex items-center gap-2">
        {showPlaybackControls ? (
          <>
            <button
              type="button"
              onClick={onTogglePause}
              className="intro-control-btn"
              aria-label={isPaused ? INTRO_COPY.playLabel : INTRO_COPY.pauseLabel}
            >
              {isPaused ? (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isPaused ? INTRO_COPY.playLabel : INTRO_COPY.pauseLabel}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="intro-control-btn"
              aria-label={isMuted ? "Enable ambient sound" : "Mute ambient sound"}
            >
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isMuted ? INTRO_COPY.muteLabel : INTRO_COPY.unmuteLabel}
              </span>
            </button>
          </>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onSkip}
        className="intro-control-btn pointer-events-auto gap-1.5"
      >
        <span>{INTRO_COPY.skipLabel}</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
