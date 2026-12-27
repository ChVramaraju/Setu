"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { ENTER_SETU_ROUTE, LANDING_NAV_ITEMS, REPLAY_INTRO_ROUTE } from "@/lib/landing/content";
import { EditorialMaskReveal, EditorialWordReveal } from "./EditorialText";
import { ParticleAura } from "./ParticleAura";

/**
 * Section 08 — Final Call to Action + Minimal Honest Footer
 * High-resolution multigenerational family gathered peacefully beneath an ancient tree at twilight.
 */
export function FinalCtaSection() {
  return (
    <>
      <section
        id="enter"
        aria-labelledby="final-cta-heading"
        className="relative isolate overflow-hidden bg-transparent py-20 sm:py-28"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            background:
              "radial-gradient(ellipse 65% 60% at 24% 62%, rgb(244 214 154 / 15%), transparent 60%), linear-gradient(180deg, transparent 0%, rgb(13 30 49 / 36%) 55%, rgb(5 12 22 / 78%) 100%)",
          }}
        />

        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:px-10">
          {/* Left: High-resolution Family at Sunset photograph */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            className="relative aspect-[16/9] w-full overflow-hidden rounded-[2rem] border border-[#D6A45F]/32 bg-[#0B1C2E] shadow-[0_28px_80px_rgb(0_0_0_/_50%)] lg:col-span-7"
          >
            <Image
              src="/images/landing/sunset-family-cta-v2.jpg"
              alt="A multigenerational Indian family seated peacefully together beneath an ancient tree overlooking golden twilight hills"
              fill
              quality={90}
              sizes="(min-width: 1024px) 58vw, 94vw"
              className="object-cover object-center transition-transform duration-700 hover:scale-[1.02]"
            />
            <ParticleAura variant="sunset" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050C16]/48 via-transparent to-transparent"
            />
          </motion.div>

          {/* Right: Closing headline & primary Enter Setu CTA */}
          <div className="flex flex-col items-start lg:col-span-5">
            <h2
              id="final-cta-heading"
              className="font-[family-name:var(--font-display)] text-[clamp(2.4rem,4.6vw,3.8rem)] font-medium italic leading-[1.06] text-[#F3E7D4]"
            >
              <EditorialWordReveal
                text="Bring your family closer with Setu."
                goldWords={["setu"]}
                delay={0.14}
                stagger={0.07}
              />
            </h2>
            <EditorialMaskReveal delay={0.5} className="mt-4 max-w-md">
              <p className="text-balance text-[1rem] leading-[1.74] text-[#F3E7D4]/82">
                Every generation has a story. Every connection deserves care.
              </p>
            </EditorialMaskReveal>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.7, delay: 0.68, ease: [0.22, 1, 0.36, 1] }}
              className="mt-8 flex flex-wrap items-center gap-4"
            >
              <Link href={ENTER_SETU_ROUTE} className="landing-cta-gold px-8 py-3.5 text-sm">
                <span>Enter Setu</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href={REPLAY_INTRO_ROUTE} className="landing-cta-outline">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Replay intro</span>
              </Link>
            </motion.div>
            <p className="mt-5 text-xs leading-relaxed text-[#F3E7D4]/54">
              Product preview · Stage 3 (complete features portal) is planned as the next phase.
            </p>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-[#D6A45F]/18 bg-[#040A12]/90 py-12 text-[#F3E7D4]/72 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-5 sm:px-8 md:flex-row md:items-center lg:px-10">
          <div className="flex items-center gap-3">
            <SetuEmblemMark className="h-6 w-9" />
            <div>
              <p className="font-[family-name:var(--font-display)] text-lg font-medium tracking-[0.24em] text-[#F3E7D4]">
                SETU
              </p>
              <p className="text-xs text-[#F3E7D4]/55">
                Every generation. Every connection. Every memory.
              </p>
            </div>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
            {LANDING_NAV_ITEMS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="transition-colors hover:text-[#F4D69A]"
              >
                {item.label}
              </a>
            ))}
            <Link href={REPLAY_INTRO_ROUTE} className="transition-colors hover:text-[#F4D69A]">
              Replay Intro
            </Link>
          </nav>

          <p className="text-[0.72rem] text-[#F3E7D4]/50">
            Sarvam AI Year-End Hackathon 2026 · Track 06
          </p>
        </div>
      </footer>
    </>
  );
}
