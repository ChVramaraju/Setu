/**
 * Setu Cinematic Intro — Unified Midnight-Navy & Champagne-Gold Configuration
 *
 * One coherent cinematic film palette across ALL five scenes (Scenes 01–05):
 * matched directly to the approved Cosmic Bridge final scene.
 * Strictly zero purple/violet dominance and zero green.
 */

export const MIDNIGHT_EMBRACE = {
  midnightNavy: "#081522",
  deepAbyss: "#040A12",
  cosmicBlue: "#10243A",
  deepOceanBlue: "#1C344B",
  champagneGold: "#D6A45F",
  warmLuminousGold: "#F4D69A",
  copperAmber: "#C87958",
  softWarmIvory: "#F3E7D4",
  incandescentCore: "#FFF6DB",
} as const;

export const COSMIC_BRIDGE = {
  deepNavy: "#040812",
  midnightNavy: "#091326",
  cosmicSlate: "#12223C",
  amberGold: "#F5B84E",
  warmAmber: "#E0882E",
  sunCore: "#FFF6DB",
  bridgeBronze: "#1C110A",
  starCool: "#C8DAF5",
} as const;

export const INTRO_ROUTE = "/";
export const LANDING_ROUTE = "/landing";
export const INTRO_SEEN_KEY = "setu_intro_seen_v1";

/** Total duration of the orchestrated cinematic sequence (Scenes 01–05). */
export const INTRO_DURATION = 21.6;

/** Fast-path duration for returning visitors within the same session (seconds). */
export const RETURNING_FAST_DURATION = 2.6;

/** Scene boundary timestamps (seconds). Existing choreography & timing preserved. */
export const INTRO_TIMELINE = {
  scene01Start: 0.0,
  scene01End: 3.4, // Opening universe
  scene02Start: 3.4,
  scene02End: 6.9, // Horizontal light -> Flowing ribbons — "Across every distance..."
  scene03Start: 6.9,
  scene03End: 10.7, // Family constellation — "...there is always a connection."
  scene04Start: 10.7,
  quoteStart: 11.95, // Exact quotation appears beneath established circular formation
  quoteEnd: 14.55, // Fades gracefully as final dissolution begins
  scene04HoldEnd: 14.15, // Circular arch, orbs & lotus visible
  bridgeMorphStart: 14.15, // Dissolution -> bridge -> ribbons -> silhouettes
  scene05Start: 17.5, // SETU + tagline reveal on cosmic bridge
  scene05End: 21.6,
  fadeOutStart: 21.0,
} as const;

export const INTRO_COPY = {
  connectionLine: "Across every distance\u2026",
  familyLinePrefix: "\u2026there is always a ",
  familyLineHighlight: "connection.",
  scene04Quote: "No matter the distance, love always finds a way.",
  brandName: "SETU",
  tagline: "Every generation. Every connection. Every memory.",
  skipLabel: "Skip intro",
  pauseLabel: "Pause",
  playLabel: "Play",
  muteLabel: "Sound off",
  unmuteLabel: "Sound on",
  enterLabel: "Enter Setu",
  fallbackStatus: "Reduced-motion presentation",
} as const;

export type IntroSceneId = 1 | 2 | 3 | 4 | 5;

export type QualityTier = "desktop" | "tablet" | "mobile";

export interface QualityConfig {
  tier: QualityTier;
  particleCount: number;
  bokehCount: number;
  starCount: number;
  bridgeRibbonCount: number;
  bridgeFilamentCount: number;
  maxPixelRatio: number;
  useBloom: boolean;
  ribbonSegments: number;
  rayCount: number;
}

export function getQualityConfig(width: number): QualityConfig {
  if (width >= 1024) {
    return {
      tier: "desktop",
      particleCount: 12000,
      bokehCount: 84,
      starCount: 480,
      bridgeRibbonCount: 22,
      bridgeFilamentCount: 16,
      maxPixelRatio: 1.75,
      useBloom: true,
      ribbonSegments: 160,
      rayCount: 12,
    };
  }
  if (width >= 640) {
    return {
      tier: "tablet",
      particleCount: 8000,
      bokehCount: 56,
      starCount: 340,
      bridgeRibbonCount: 16,
      bridgeFilamentCount: 12,
      maxPixelRatio: 1.5,
      useBloom: true,
      ribbonSegments: 120,
      rayCount: 9,
    };
  }
  return {
    tier: "mobile",
    particleCount: 5000,
    bokehCount: 34,
    starCount: 220,
    bridgeRibbonCount: 12,
    bridgeFilamentCount: 8,
    maxPixelRatio: 1.5,
    useBloom: false,
    ribbonSegments: 96,
    rayCount: 7,
  };
}

export function getSceneAtTime(time: number): IntroSceneId {
  if (time < INTRO_TIMELINE.scene02Start) return 1;
  if (time < INTRO_TIMELINE.scene03Start) return 2;
  if (time < INTRO_TIMELINE.scene04Start) return 3;
  if (time < INTRO_TIMELINE.scene05Start) return 4;
  return 5;
}
