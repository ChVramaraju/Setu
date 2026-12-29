"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { AuthAtmosphere } from "./AuthAtmosphere";
import { AuthBrandHeader } from "./AuthBrandHeader";
import { AuthFamilyVisual } from "./AuthFamilyVisual";
import { GoldenParticleTrails } from "./GoldenParticleTrails";

interface AuthLayoutProps {
  children: ReactNode;
}

/**
 * Unified Setu cinematic authentication shell.
 * Strictly card-free on desktop: the right authentication column breathes
 * directly inside the Midnight-Navy universe, framed by live golden light trails.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-[100svh] w-full flex-col overflow-x-clip bg-[#06101B] text-[#F3E7D4]">
        <AuthAtmosphere />
        <GoldenParticleTrails />
        <AuthBrandHeader />

        <main className="relative z-20 mx-auto flex w-full max-w-[1440px] flex-1 flex-col items-center justify-center px-5 pt-2 pb-12 sm:px-8 lg:flex-row lg:items-center lg:justify-end lg:px-14 lg:py-8 xl:px-20">
          <AuthFamilyVisual />

          {/* Card-free integrated right authentication zone */}
          <div className="relative z-20 w-full max-w-[24.5rem] lg:mr-4 xl:mr-10">
            {children}
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
