"use client";

import Image from "next/image";
import { motion } from "motion/react";
import {
  FileText,
  Mic,
  PhoneCall,
  ShieldAlert,
  Sparkles,
  Trees,
} from "lucide-react";
import { PRE_CALL_BRIEFING_ITEMS, SUPPORTING_CAPABILITIES } from "@/lib/landing/content";
import { EditorialMaskReveal, EditorialWordReveal } from "./EditorialText";
import { ParticleAura } from "./ParticleAura";

const CAPABILITY_ICONS = {
  voice: Mic,
  "scam-shield": ShieldAlert,
  documents: FileText,
  "fun-care": Sparkles,
} as const;

/**
 * Section 03 — One Companion. Many Ways to Care.
 * Deliberate editorial bento composition featuring the signature Pre-Call Briefing
 * alongside the high-resolution luminous Family Memory Tree.
 */
export function CapabilitiesSection() {
  return (
    <section
      id="capabilities"
      aria-labelledby="capabilities-heading"
      className="relative overflow-hidden bg-transparent py-20 sm:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 62% 48% at 78% 40%, rgb(200 121 88 / 12%), transparent 66%), radial-gradient(ellipse 58% 44% at 18% 26%, rgb(28 52 75 / 42%), transparent 72%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Section Heading */}
        <div className="max-w-2xl">
          <EditorialMaskReveal delay={0.04}>
            <p className="text-[0.7rem] font-medium tracking-[0.24em] text-[#D6A45F] uppercase">
              Connected Capabilities · Planned Architecture
            </p>
          </EditorialMaskReveal>
          <h2
            id="capabilities-heading"
            className="mt-4 font-[family-name:var(--font-display)] text-[clamp(2.35rem,4.8vw,3.8rem)] font-medium italic leading-[1.06] text-[#F3E7D4]"
          >
            <EditorialWordReveal
              text="One companion. Many ways to care."
              goldWords={["many", "ways", "to", "care"]}
              delay={0.12}
              stagger={0.06}
            />
          </h2>
          <EditorialMaskReveal delay={0.34} className="mt-4">
            <p className="text-[0.98rem] leading-[1.78] text-[#F3E7D4]/80">
              Not six separate apps — one connected family companion where voice notes, promises,
              safety guidance, and documents inform each other gently with your permission.
            </p>
          </EditorialMaskReveal>
        </div>

        {/* Primary Asymmetric Feature Row: Signature Pre-Call Briefing + Family Memory Tree */}
        <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Signature Large Module: Pre-Call Briefing */}
          <motion.article
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex flex-col justify-between overflow-hidden rounded-[2rem] border border-[#D6A45F]/30 bg-gradient-to-br from-[#10243A]/86 via-[#0C1D30]/88 to-[#081522]/88 p-7 shadow-[0_24px_70px_rgb(0_0_0_/_38%)] backdrop-blur-sm sm:p-9 lg:col-span-7"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 right-0 h-56 w-56 rounded-full bg-[#D6A45F]/16 blur-3xl"
            />
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#F4D69A]/35 bg-[#D6A45F]/12 px-3.5 py-1 text-[0.7rem] font-medium tracking-[0.14em] text-[#F4D69A] uppercase">
                  <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Signature Feature · Pre-Call Briefing</span>
                </span>
                <span className="text-[0.68rem] tracking-[0.12em] text-[#F3E7D4]/52 uppercase">
                  Illustrative Preview
                </span>
              </div>

              <h3 className="mt-6 font-[family-name:var(--font-display)] text-[clamp(1.85rem,3vw,2.6rem)] font-medium leading-[1.12] text-[#F3E7D4]">
                <EditorialWordReveal
                  text="“Anything important before I call home?”"
                  delay={0.18}
                  stagger={0.05}
                />
              </h3>
              <EditorialMaskReveal delay={0.42} className="mt-3 max-w-xl">
                <p className="text-sm leading-relaxed text-[#F3E7D4]/78 sm:text-[0.95rem]">
                  Before you dial, Setu gathers authorised family context into one thoughtful moment
                  so calls feel warmer and promises aren&rsquo;t forgotten.
                </p>
              </EditorialMaskReveal>
            </div>

            <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PRE_CALL_BRIEFING_ITEMS.map((entry, idx) => (
                <motion.li
                  key={entry.label}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{ duration: 0.55, delay: 0.28 + idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="rounded-2xl border border-[#D6A45F]/18 bg-[#081522]/72 px-4 py-3.5 transition-colors hover:border-[#D6A45F]/38"
                >
                  <p className="text-[0.68rem] font-medium tracking-[0.14em] text-[#D6A45F] uppercase">
                    {entry.label}
                  </p>
                  <p className="mt-1.5 text-sm font-medium text-[#F3E7D4]/92">{entry.detail}</p>
                  <p className="mt-1 text-[0.7rem] text-[#F3E7D4]/52">{entry.source}</p>
                </motion.li>
              ))}
            </ul>
          </motion.article>

          {/* Rich Illustrated Module: High-Resolution Family Memory Tree */}
          <motion.article
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.8, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex flex-col overflow-hidden rounded-[2rem] border border-[#D6A45F]/26 bg-[#0B1C2E]/88 shadow-[0_24px_70px_rgb(0_0_0_/_36%)] backdrop-blur-sm lg:col-span-5"
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden lg:aspect-auto lg:h-64">
              <Image
                src="/images/landing/memory-tree.jpg"
                alt="A luminous golden memory tree displaying softly glowing framed family silhouettes against a starry midnight sky"
                fill
                sizes="(min-width: 1024px) 40vw, 94vw"
                className="object-cover object-center transition-transform duration-700 hover:scale-[1.02]"
              />
              <ParticleAura variant="tree" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(0deg, #0B1C2E 0%, rgb(11 28 46 / 24%) 42%, transparent 100%)",
                }}
              />
            </div>

            <div className="flex flex-1 flex-col justify-between p-7 pt-3 sm:p-8 sm:pt-4">
              <div>
                <p className="inline-flex items-center gap-2 text-[0.7rem] font-medium tracking-[0.16em] text-[#D6A45F] uppercase">
                  <Trees className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Family Memory &amp; Commitments</span>
                </p>
                <h3 className="mt-3 font-[family-name:var(--font-display)] text-[clamp(1.65rem,2.6vw,2.15rem)] font-medium leading-tight text-[#F3E7D4]">
                  <EditorialMaskReveal delay={0.2}>
                    A living memory tree for every promise.
                  </EditorialMaskReveal>
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#F3E7D4]/78">
                  Capture spoken requests, confirm ownership and timing before saving, and keep
                  family promises, events, and cherished milestones connected in one private space.
                </p>
              </div>
              <p className="mt-6 text-[0.72rem] tracking-[0.1em] text-[#F4D69A]/76 uppercase">
                Confirmation required for ambiguous commitments
              </p>
            </div>
          </motion.article>
        </div>

        {/* Supporting Editorial Capability Strip */}
        <div className="mt-8 grid grid-cols-1 gap-x-8 gap-y-8 border-t border-[#D6A45F]/18 pt-10 md:grid-cols-2 xl:grid-cols-4">
          {SUPPORTING_CAPABILITIES.map((cap, idx) => {
            const Icon = CAPABILITY_ICONS[cap.id];
            return (
              <motion.article
                key={cap.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: "some" }}
                transition={{ duration: 0.7, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D6A45F]/32 bg-[#10243A]/85 text-[#F4D69A]">
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <span className="text-[0.68rem] font-medium tracking-[0.16em] text-[#D6A45F] uppercase">
                    {cap.eyebrow}
                  </span>
                </div>
                <h3 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-medium leading-snug text-[#F3E7D4]">
                  {cap.title}
                </h3>
                <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[#F3E7D4]/76">
                  {cap.description}
                </p>
                <p className="mt-4 text-[0.72rem] italic tracking-[0.04em] text-[#F4D69A]/76">
                  {cap.note}
                </p>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
