"use client";

import { motion } from "motion/react";
import { EditorialHairline, EditorialMaskReveal, EditorialWordReveal } from "./EditorialText";

/**
 * Section 07 — The Emotional Story
 * Calm, poetic interlude that returns focus to family closeness
 * and guides the visitor gently into the sunset final CTA.
 */
export function EmotionalStorySection() {
  return (
    <section
      id="emotional-story"
      aria-labelledby="emotional-story-heading"
      className="relative overflow-hidden bg-transparent py-24 sm:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 56% 52% at 50% 48%, rgb(200 121 88 / 12%), transparent 66%), radial-gradient(ellipse 72% 58% at 50% 48%, rgb(28 52 75 / 32%), transparent 74%)",
        }}
      />

      <div className="relative mx-auto flex max-w-3xl flex-col items-center px-6 text-center">
        <motion.p
          initial={{ opacity: 0, letterSpacing: "0.32em" }}
          whileInView={{ opacity: 1, letterSpacing: "0.26em" }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="text-[0.7rem] font-medium text-[#D6A45F] uppercase"
        >
          Every generation. Every connection. Every memory.
        </motion.p>

        <h2
          id="emotional-story-heading"
          className="mt-6 font-[family-name:var(--font-display)] text-[clamp(2.35rem,5.2vw,4.15rem)] font-medium italic leading-[1.1] text-[#F3E7D4]"
        >
          <EditorialWordReveal
            text="The most important connections are the ones we keep."
            goldWords={["ones", "we", "keep"]}
            goldItalic
            delay={0.18}
            stagger={0.075}
          />
        </h2>

        <EditorialHairline
          delay={0.62}
          className="my-7 h-px w-28 origin-center bg-gradient-to-r from-transparent via-[#D6A45F] to-transparent opacity-85"
        />

        <EditorialMaskReveal delay={0.7}>
          <p className="max-w-xl text-balance text-[clamp(1rem,1.8vw,1.2rem)] font-normal leading-[1.78] text-[#F3E7D4]/84">
            Across busy days, long distances and changing generations, Setu helps families remember
            to stay close.
          </p>
        </EditorialMaskReveal>
      </div>
    </section>
  );
}
