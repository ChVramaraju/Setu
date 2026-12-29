"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Languages, Mic, Users } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { VOICE_EXAMPLE_PROMPTS } from "@/lib/landing/content";
import { EditorialMaskReveal, EditorialWordReveal } from "./EditorialText";
import { ParticleAura } from "./ParticleAura";

/**
 * Section 02 — Meet Setu, Your Family Companion
 * Luminous animated Voice Orb + harmonic wave + interactive example prompts.
 * Honestly labelled as conceptual illustrations (not live backend AI claims).
 */
export function MeetSetuSection() {
  const [selectedId, setSelectedId] = useState<string>(VOICE_EXAMPLE_PROMPTS[0].id);
  const selected =
    VOICE_EXAMPLE_PROMPTS.find((item) => item.id === selectedId) ?? VOICE_EXAMPLE_PROMPTS[0];

  return (
    <section
      id="meet-setu"
      aria-labelledby="meet-setu-heading"
      className="relative overflow-hidden bg-transparent py-20 sm:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 46% 52% at 50% 48%, rgb(214 164 95 / 15%), transparent 65%), radial-gradient(ellipse 68% 48% at 15% 50%, rgb(16 36 58 / 48%), transparent 72%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          {/* Left copy + staggered pillar points */}
          <div className="lg:col-span-4">
            <EditorialMaskReveal delay={0.04}>
              <p className="text-[0.7rem] font-medium tracking-[0.24em] text-[#D6A45F] uppercase">
                One voice. One companion.
              </p>
            </EditorialMaskReveal>
            <h2
              id="meet-setu-heading"
              className="mt-4 font-[family-name:var(--font-display)] text-[clamp(2.25rem,4.4vw,3.45rem)] font-medium italic leading-[1.06] text-[#F3E7D4]"
            >
              <EditorialWordReveal
                text="Meet Setu. Your family companion."
                goldWords={["your", "family", "companion"]}
                delay={0.12}
                stagger={0.065}
              />
            </h2>
            <EditorialMaskReveal delay={0.34} className="mt-5">
              <p className="text-[0.98rem] leading-[1.78] text-[#F3E7D4]/80">
                Natural voice interaction, multilingual understanding, and family-aware help brought
                together inside one calm experience — without juggling separate bots or complicated
                dashboards.
              </p>
            </EditorialMaskReveal>

            <ul className="mt-7 space-y-4 border-t border-[#D6A45F]/18 pt-6 text-sm text-[#F3E7D4]/84">
              {[
                {
                  icon: Mic,
                  title: "Talk naturally.",
                  body: "User-started voice conversations with text always available.",
                },
                {
                  icon: Languages,
                  title: "Across languages.",
                  body: "Planned multilingual support preserving the original voice and meaning.",
                },
                {
                  icon: Users,
                  title: "Made for every age.",
                  body: "Readable layouts designed for grandparents, parents, young adults, and children.",
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.li
                    key={item.title}
                    initial={{ opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: "some" }}
                    transition={{ duration: 0.65, delay: 0.36 + idx * 0.1, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-start gap-3"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D6A45F]/32 bg-[#10243A]/85 text-[#F4D69A]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>
                      <strong className="font-medium text-[#F3E7D4]">{item.title}</strong>{" "}
                      {item.body}
                    </span>
                  </motion.li>
                );
              })}
            </ul>
          </div>

          {/* Center: Glowing animated Voice Orb + harmonic sound waves */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: "some" }}
            transition={{ duration: 0.9, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center justify-center py-4 lg:col-span-4"
          >
            <div className="relative flex h-64 w-64 items-center justify-center sm:h-72 sm:w-72">
              <ParticleAura variant="meet-setu" className="z-10" />
              <div
                aria-hidden="true"
                className="landing-orb-ring absolute inset-0 rounded-full border border-[#D6A45F]/30"
              />
              <div
                aria-hidden="true"
                className="landing-orb-ring-delayed absolute inset-5 rounded-full border border-dashed border-[#F4D69A]/32"
              />

              <div aria-hidden="true" className="absolute -left-7 flex items-center gap-1 sm:-left-10">
                {[12, 24, 38, 20, 14].map((h, i) => (
                  <span
                    key={`l-${i}`}
                    className="landing-wave-bar w-0.5 rounded-full bg-gradient-to-t from-[#C87958] via-[#F4D69A] to-[#D6A45F]"
                    style={{ height: `${h}px`, animationDelay: `${i * 0.14}s` }}
                  />
                ))}
              </div>
              <div aria-hidden="true" className="absolute -right-7 flex items-center gap-1 sm:-right-10">
                {[14, 20, 38, 24, 12].map((h, i) => (
                  <span
                    key={`r-${i}`}
                    className="landing-wave-bar w-0.5 rounded-full bg-gradient-to-t from-[#C87958] via-[#F4D69A] to-[#D6A45F]"
                    style={{ height: `${h}px`, animationDelay: `${(4 - i) * 0.14}s` }}
                  />
                ))}
              </div>

              <div
                className="relative flex h-40 w-40 items-center justify-center rounded-full border border-[#F4D69A]/60 sm:h-44 sm:w-44"
                style={{
                  background:
                    "radial-gradient(circle at 38% 32%, rgb(255 246 219 / 46%), rgb(214 164 95 / 22%) 42%, rgb(16 36 58 / 88%) 78%, #081522 100%)",
                  boxShadow:
                    "0 0 68px rgb(214 164 95 / 34%), inset 0 0 36px rgb(244 214 154 / 26%)",
                }}
              >
                <SetuEmblemMark className="w-24 opacity-95 drop-shadow-[0_0_16px_rgba(244,214,154,0.55)]" />
              </div>
            </div>

            <p className="mt-2 text-center text-[0.7rem] tracking-[0.16em] text-[#D6A45F]/82 uppercase">
              Illustrative companion concept · Preview only
            </p>
          </motion.div>

          {/* Right: Interactive example conversation snippets */}
          <div className="flex flex-col gap-3 lg:col-span-4">
            <EditorialMaskReveal delay={0.18}>
              <p className="text-[0.7rem] font-medium tracking-[0.2em] text-[#F3E7D4]/62 uppercase">
                Try an example prompt
              </p>
            </EditorialMaskReveal>

            <div className="flex flex-col gap-2.5" role="group" aria-label="Example family prompts">
              {VOICE_EXAMPLE_PROMPTS.map((item, idx) => {
                const isActive = item.id === selected.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSelectedId(item.id)}
                    initial={{ opacity: 0, x: 14 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: "some" }}
                    transition={{ duration: 0.6, delay: 0.24 + idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                    className={`group rounded-2xl border px-4 py-3.5 text-left transition-all duration-250 cursor-pointer ${
                      isActive
                        ? "border-[#F4D69A]/60 bg-[#10243A]/90 text-[#F3E7D4] shadow-[0_10px_34px_rgb(0_0_0_/_28%)]"
                        : "border-[#D6A45F]/18 bg-[#0B1C2E]/65 text-[#F3E7D4]/76 hover:border-[#D6A45F]/42 hover:bg-[#10243A]/75"
                    }`}
                  >
                    <span className="block text-[0.9rem] leading-snug">
                      &ldquo;{item.prompt}&rdquo;
                    </span>
                    <span className="mt-1.5 block text-[0.68rem] tracking-[0.1em] text-[#D6A45F]/82 uppercase">
                      {item.languageNote}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            <motion.div
              key={selected.id}
              initial={{ opacity: 0.2, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              aria-live="polite"
              className="mt-2 rounded-2xl border border-[#D6A45F]/26 bg-gradient-to-br from-[#10243A]/90 to-[#081522]/88 p-4 backdrop-blur-sm"
            >
              <p className="text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
                {selected.capability} · Illustrative reply
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#F3E7D4]/88">
                {selected.previewResponse}
              </p>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
