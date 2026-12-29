"use client";

import Image from "next/image";
import { motion } from "motion/react";
import { BookOpen } from "lucide-react";
import { STORYWORLD_STEPS } from "@/lib/landing/content";
import { EditorialMaskReveal, EditorialWordReveal } from "./EditorialText";
import { ParticleAura } from "./ParticleAura";

/**
 * Section 04 — StoryWorld
 * Emotional differentiator: grandmother sharing a story with a child +
 * luminous unfolding illustrated storybook frames + faithful 6-step journey.
 */
export function StoryWorldSection() {
  return (
    <section
      id="storyworld"
      aria-labelledby="storyworld-heading"
      className="relative overflow-hidden bg-transparent py-20 sm:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 56% 52% at 54% 40%, rgb(244 214 154 / 13%), transparent 65%), radial-gradient(ellipse 72% 62% at 88% 70%, rgb(16 36 58 / 46%), transparent 72%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        {/* Top storytelling composition */}
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-4">
            <EditorialMaskReveal delay={0.04}>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#D6A45F]/32 bg-[#10243A]/85 px-3.5 py-1 text-[0.7rem] font-medium tracking-[0.18em] text-[#F4D69A] uppercase">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>StoryWorld</span>
              </span>
            </EditorialMaskReveal>

            <h2
              id="storyworld-heading"
              className="mt-5 font-[family-name:var(--font-display)] text-[clamp(2.25rem,4.4vw,3.55rem)] font-medium italic leading-[1.06] text-[#F3E7D4]"
            >
              <EditorialWordReveal
                text="From their stories to your family’s legacy."
                goldWords={["your", "family’s", "legacy"]}
                delay={0.14}
                stagger={0.06}
              />
            </h2>

            <EditorialMaskReveal delay={0.36} className="mt-5">
              <p className="text-[0.98rem] leading-[1.78] text-[#F3E7D4]/80">
                Preserve the stories, traditions and memories that make your family yours. Original
                voices remain untouched while optional illustrations and translations open each tale
                to the next generation.
              </p>
            </EditorialMaskReveal>

            <motion.p
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.7, delay: 0.48 }}
              className="mt-4 text-xs leading-relaxed text-[#F3E7D4]/56"
            >
              Planned experience: storyboard review is required before generation; any AI-assisted
              illustration or synthetic narration is clearly labelled. Voice cloning is off by
              default.
            </motion.p>
          </div>

          {/* Paired cinematic visuals with subtle integrated golden lamplight/trail dust */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 lg:col-span-8">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.85, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="relative aspect-[16/10] overflow-hidden rounded-[1.75rem] border border-[#D6A45F]/30 bg-[#0B1C2E] shadow-[0_24px_70px_rgb(0_0_0_/_44%)] sm:col-span-6"
            >
              <Image
                src="/images/landing/storyworld-grandmother.jpg"
                alt="An Indian grandmother smiling warmly while telling a story to her captivated young grandchild in golden lamplight"
                fill
                sizes="(min-width: 1024px) 34vw, (min-width: 640px) 50vw, 100vw"
                className="object-cover object-[center_18%]"
              />
              <ParticleAura variant="story-grandmother" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07121E]/78 via-transparent to-transparent"
              />
              <span className="absolute bottom-3.5 left-4 text-[0.68rem] font-medium tracking-[0.14em] text-[#F4D69A] uppercase">
                Original voice preserved
              </span>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.85, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative aspect-[16/10] overflow-hidden rounded-[1.75rem] border border-[#F4D69A]/34 bg-[#0B1C2E] shadow-[0_24px_70px_rgb(0_0_0_/_44%)] sm:col-span-6"
            >
              <Image
                src="/images/landing/storyworld-frames.jpg"
                alt="Glowing illustrated storybook scenes unfolding in warm golden light"
                fill
                sizes="(min-width: 1024px) 34vw, (min-width: 640px) 50vw, 100vw"
                className="object-cover object-center"
              />
              <ParticleAura variant="story-frames" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07121E]/78 via-transparent to-transparent"
              />
              <span className="absolute bottom-3.5 left-4 text-[0.68rem] font-medium tracking-[0.14em] text-[#F4D69A] uppercase">
                Illustrated storybook concept
              </span>
            </motion.div>
          </div>
        </div>

        {/* 6-step faithful StoryWorld journey */}
        <ol className="mt-14 grid grid-cols-1 gap-6 border-t border-[#D6A45F]/18 pt-10 sm:grid-cols-2 lg:grid-cols-3">
          {STORYWORLD_STEPS.map((item, idx) => (
            <motion.li
              key={item.step}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.65, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="flex gap-4"
            >
              <span className="font-[family-name:var(--font-display)] text-2xl font-medium italic leading-none text-[#D6A45F]">
                {item.step}
              </span>
              <div>
                <h3 className="text-[0.96rem] font-medium text-[#F3E7D4]">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#F3E7D4]/72">{item.detail}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
