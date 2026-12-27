"use client";

import { MotionConfig } from "motion/react";
import { LandingNav } from "./LandingNav";
import { HeroSection } from "./HeroSection";
import { MeetSetuSection } from "./MeetSetuSection";
import { CapabilitiesSection } from "./CapabilitiesSection";
import { StoryWorldSection } from "./StoryWorldSection";
import { GenerationsSection } from "./GenerationsSection";
import { TrustSection } from "./TrustSection";
import { EmotionalStorySection } from "./EmotionalStorySection";
import { FinalCtaSection } from "./FinalCtaSection";
import { GoldenWaveDivider } from "./GoldenWaveDivider";
import { LandingAtmosphere } from "./LandingAtmosphere";

/**
 * Complete Stage 2 Setu Public Landing Page (`/landing`).
 * Continues the Midnight-Navy & Champagne-Gold cinematic identity of the approved intro.
 */
export function LandingContent() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[100svh] w-full overflow-x-clip bg-[#081522] text-[#F3E7D4]">
        <LandingAtmosphere />

        <a
          href="#hero"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#F4D69A] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[#081522]"
        >
          Skip to main content
        </a>

        <LandingNav />

        <main className="relative z-10">
          <HeroSection />
          <GoldenWaveDivider />
          <MeetSetuSection />
          <GoldenWaveDivider flip />
          <CapabilitiesSection />
          <GoldenWaveDivider />
          <StoryWorldSection />
          <GoldenWaveDivider flip />
          <GenerationsSection />
          <GoldenWaveDivider />
          <TrustSection />
          <GoldenWaveDivider flip />
          <EmotionalStorySection />
          <GoldenWaveDivider />
          <FinalCtaSection />
        </main>
      </div>
    </MotionConfig>
  );
}
