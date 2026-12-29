"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { ArrowRight, PlayCircle } from "lucide-react";
import {
  EditorialHairline,
  EditorialMaskReveal,
  EditorialWordReveal,
} from "./EditorialText";
import { ParticleAura } from "./ParticleAura";

/**
 * Section 01 — Full-screen Cinematic Hero
 * Multigenerational Indian family as the unmistakable visual heart,
 * seamlessly fused into the live Midnight-Navy golden particle atmosphere.
 */
export function HeroSection() {
  return (
    <section
      id="hero"
      aria-labelledby="hero-heading"
      className="relative isolate flex min-h-[100svh] w-full flex-col justify-center overflow-hidden bg-transparent pt-24 pb-14 lg:flex-row lg:items-center lg:pt-20 lg:pb-10"
    >
      {/* Subtle layered volumetric ambient glow around the family & headline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20"
        style={{
          background:
            "radial-gradient(ellipse 68% 62% at 74% 48%, rgb(214 164 95 / 16%), transparent 64%), radial-gradient(ellipse 52% 52% at 16% 32%, rgb(28 52 75 / 38%), transparent 68%)",
        }}
      />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-5 sm:px-8 lg:grid lg:grid-cols-12 lg:items-center lg:px-10">
        {/* Left editorial typography — choreographed eyebrow -> headline -> copy -> CTAs */}
        <div className="relative z-10 max-w-2xl lg:col-span-6 xl:col-span-5">
          <p className="flex items-center gap-3 text-[0.72rem] font-medium tracking-[0.26em] text-[#F4D69A] uppercase">
            <EditorialHairline immediate delay={0.05} />
            <motion.span
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            >
              The Family Companion
            </motion.span>
          </p>

          <h1
            id="hero-heading"
            className="mt-5 font-[family-name:var(--font-display)] text-[clamp(2.9rem,6.4vw,5.15rem)] font-medium italic leading-[1.03] tracking-[-0.01em] text-[#F3E7D4]"
          >
            <EditorialWordReveal
              text="Closer, across every generation."
              goldWords={["every", "generation"]}
              goldItalic
              immediate
              delay={0.22}
              stagger={0.09}
            />
          </h1>

          <EditorialMaskReveal immediate delay={0.58} duration={0.85} className="mt-6 max-w-lg">
            <p className="text-[clamp(1rem,1.65vw,1.16rem)] font-normal leading-[1.72] text-[#F3E7D4]/84">
              One thoughtful AI companion that helps your family stay connected, remember what
              matters, share stories and look out for one another.
            </p>
          </EditorialMaskReveal>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.78, delay: 0.78, ease: [0.22, 1, 0.36, 1] }}
            className="mt-9 flex flex-wrap items-center gap-4"
          >
            <a href="#capabilities" className="landing-cta-gold">
              <span>Discover Setu</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a href="#meet-setu" className="landing-cta-outline">
              <PlayCircle className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />
              <span>See how it works</span>
            </a>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.96, ease: [0.22, 1, 0.36, 1] }}
            className="mt-7 max-w-xl text-balance text-[0.72rem] tracking-[0.1em] text-[#F3E7D4]/56 uppercase sm:whitespace-nowrap"
          >
            Sarvam AI Year-End Hackathon 2026 · Track 06 — Call Family More
          </motion.p>
        </div>

        {/* Single responsive multigenerational hero photograph with seamless alpha mask & golden aura */}
        <motion.div
          initial={{ opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.05, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="relative aspect-[4/3] w-full overflow-hidden rounded-[2rem] border border-[#D6A45F]/24 bg-[#0B1C2E] shadow-[0_24px_80px_rgb(0_0_0_/_48%)] lg:pointer-events-none lg:absolute lg:top-14 lg:right-0 lg:bottom-0 lg:-z-10 lg:aspect-auto lg:h-auto lg:w-[68%] lg:rounded-none lg:border-0 lg:bg-transparent lg:shadow-none xl:w-[64%]"
        >
          <Image
            src="/images/landing/hero-family.jpg"
            alt="Three generations of a smiling Indian family gathered warmly around a glowing golden light"
            fill
            priority
            quality={90}
            sizes="(min-width: 1024px) 64vw, 94vw"
            className="landing-hero-mask object-cover object-[center_26%] lg:object-[center_18%] lg:opacity-95"
          />
          <ParticleAura variant="hero" className="opacity-100" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 lg:hidden"
            style={{
              background:
                "linear-gradient(0deg, rgb(8 21 34 / 46%) 0%, transparent 32%), linear-gradient(90deg, rgb(8 21 34 / 24%) 0%, transparent 22%)",
            }}
          />
        </motion.div>
      </div>
    </section>
  );
}
