"use client";

import { useState } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { GENERATION_EXPERIENCES } from "@/lib/landing/content";
import { EditorialMaskReveal, EditorialWordReveal } from "./EditorialText";
import { ParticleAura } from "./ParticleAura";

/**
 * Section 05 — Made for Every Generation
 * High-resolution panoramic multigenerational photography paired with an editorial role showcase.
 */
export function GenerationsSection() {
  const [activeId, setActiveId] = useState<string>(GENERATION_EXPERIENCES[0].id);
  const current =
    GENERATION_EXPERIENCES.find((g) => g.id === activeId) ?? GENERATION_EXPERIENCES[0];

  return (
    <section
      id="generations"
      aria-labelledby="generations-heading"
      className="relative overflow-hidden bg-transparent py-20 sm:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 66% 48% at 50% 42%, rgb(214 164 95 / 10%), transparent 68%), radial-gradient(ellipse 70% 54% at 15% 65%, rgb(16 36 58 / 40%), transparent 72%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <EditorialMaskReveal delay={0.04}>
              <p className="text-[0.7rem] font-medium tracking-[0.24em] text-[#D6A45F] uppercase">
                Built Around Real Family Roles
              </p>
            </EditorialMaskReveal>
            <h2
              id="generations-heading"
              className="mt-4 font-[family-name:var(--font-display)] text-[clamp(2.35rem,4.6vw,3.7rem)] font-medium italic leading-[1.06] text-[#F3E7D4]"
            >
              <EditorialWordReveal
                text="Made for every generation."
                goldWords={["every", "generation"]}
                delay={0.12}
                stagger={0.07}
              />
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Family generations"
            className="flex flex-wrap gap-2"
          >
            {GENERATION_EXPERIENCES.map((gen) => {
              const selected = gen.id === current.id;
              return (
                <button
                  key={gen.id}
                  id={`tab-${gen.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`panel-${gen.id}`}
                  onClick={() => setActiveId(gen.id)}
                  className={`min-h-11 rounded-full border px-5 text-sm font-medium transition-all duration-200 cursor-pointer ${
                    selected
                      ? "border-[#F4D69A] bg-[#D6A45F]/18 text-[#FFF6DB] shadow-[0_0_24px_rgb(214_164_95_/_18%)]"
                      : "border-[#D6A45F]/24 bg-[#0B1C2E]/68 text-[#F3E7D4]/78 hover:border-[#D6A45F]/52 hover:text-[#F3E7D4]"
                  }`}
                >
                  {gen.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* High-resolution panoramic multigenerational banner */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="relative mt-10 aspect-[16/8] min-h-[14rem] w-full overflow-hidden rounded-[2rem] border border-[#D6A45F]/28 bg-[#0B1C2E] shadow-[0_24px_72px_rgb(0_0_0_/_42%)] sm:aspect-[16/7]"
        >
          <Image
            src="/images/landing/generations-banner.jpg"
            alt="Three generations of an Indian family smiling upward together toward a glowing golden butterfly in a starry night sky"
            fill
            quality={90}
            sizes="(min-width: 1280px) 1280px, (min-width: 768px) 92vw, 100vw"
            className="object-cover object-[center_24%]"
          />
          <ParticleAura variant="generations" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081522]/78 via-transparent to-[#081522]/22"
          />
        </motion.div>

        {/* Active generation editorial spotlight with gentle crossfade */}
        <motion.div
          key={current.id}
          id={`panel-${current.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${current.id}`}
          initial={{ opacity: 0.15, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 grid grid-cols-1 gap-8 border-t border-[#D6A45F]/18 pt-9 lg:grid-cols-12 lg:items-start"
        >
          <div className="lg:col-span-6">
            <p className="text-[0.7rem] font-medium tracking-[0.2em] text-[#D6A45F] uppercase">
              {current.label} · {current.accentNote}
            </p>
            <h3 className="mt-3 font-[family-name:var(--font-display)] text-[clamp(1.9rem,3.3vw,2.65rem)] font-medium leading-[1.12] text-[#F3E7D4]">
              {current.headline}
            </h3>
            <p className="mt-4 max-w-xl text-[0.98rem] leading-[1.78] text-[#F3E7D4]/80">
              {current.description}
            </p>
          </div>

          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-6 lg:grid-cols-1">
            {current.highlights.map((item, idx) => (
              <motion.li
                key={item}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-center gap-3.5 rounded-2xl border border-[#D6A45F]/20 bg-[#0C1D30]/74 px-5 py-4 text-sm text-[#F3E7D4]/88 backdrop-blur-sm"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D6A45F]/18 text-[#F4D69A]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{item}</span>
              </motion.li>
            ))}
          </ul>
        </motion.div>
      </div>
    </section>
  );
}
