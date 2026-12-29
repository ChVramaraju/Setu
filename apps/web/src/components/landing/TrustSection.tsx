"use client";

import { motion } from "motion/react";
import { ShieldCheck } from "lucide-react";
import { TRUST_PRINCIPLES } from "@/lib/landing/content";
import { EditorialMaskReveal, EditorialWordReveal } from "./EditorialText";

/**
 * Section 06 — Safety, Privacy and Trust
 * Luminous golden protection emblem paired with candid, non-exaggerated privacy principles.
 */
export function TrustSection() {
  return (
    <section
      id="trust"
      aria-labelledby="trust-heading"
      className="relative overflow-hidden bg-transparent py-20 sm:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 46% 52% at 22% 46%, rgb(214 164 95 / 14%), transparent 64%), radial-gradient(ellipse 66% 56% at 78% 55%, rgb(16 36 58 / 46%), transparent 72%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left: Luminous Golden Shield composition */}
          <div className="flex flex-col items-start lg:col-span-5">
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, amount: "some" }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52"
            >
              <div
                aria-hidden="true"
                className="landing-orb-ring absolute inset-0 rounded-full border border-[#D6A45F]/26"
                style={{
                  boxShadow: "0 0 74px rgb(214 164 95 / 20%)",
                }}
              />
              <div
                aria-hidden="true"
                className="landing-orb-ring-delayed absolute inset-4 rounded-full border border-dashed border-[#F4D69A]/28"
              />
              <div
                className="flex h-28 w-28 items-center justify-center rounded-full border border-[#F4D69A]/50 sm:h-32 sm:w-32"
                style={{
                  background:
                    "radial-gradient(circle at 40% 34%, rgb(255 246 219 / 30%), rgb(214 164 95 / 14%) 55%, rgb(8 21 34 / 92%) 100%)",
                }}
              >
                <ShieldCheck
                  className="h-14 w-14 text-[#F4D69A] drop-shadow-[0_0_20px_rgba(244,214,154,0.48)]"
                  strokeWidth={1.4}
                  aria-hidden="true"
                />
              </div>
            </motion.div>

            <EditorialMaskReveal delay={0.14} className="mt-8">
              <p className="text-[0.7rem] font-medium tracking-[0.24em] text-[#D6A45F] uppercase">
                Safety, Privacy &amp; Consent
              </p>
            </EditorialMaskReveal>
            <h2
              id="trust-heading"
              className="mt-3 font-[family-name:var(--font-display)] text-[clamp(2.3rem,4.4vw,3.55rem)] font-medium italic leading-[1.06] text-[#F3E7D4]"
            >
              <EditorialWordReveal
                text="Care begins with trust."
                goldWords={["with", "trust"]}
                delay={0.22}
                stagger={0.075}
              />
            </h2>
            <EditorialMaskReveal delay={0.44} className="mt-4 max-w-md">
              <p className="text-[0.95rem] leading-[1.76] text-[#F3E7D4]/78">
                Setu is designed so family conversations stay private by default, consent is explicit,
                and limitations are communicated plainly. No security certifications or automated
                monitoring are claimed before verification.
              </p>
            </EditorialMaskReveal>
          </div>

          {/* Right: 6 crisp trust & consent principles */}
          <div className="grid grid-cols-1 gap-x-8 gap-y-7 sm:grid-cols-2 lg:col-span-7">
            {TRUST_PRINCIPLES.map((item, idx) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: "some" }}
                transition={{ duration: 0.65, delay: 0.16 + idx * 0.07, ease: [0.22, 1, 0.36, 1] }}
                className="border-t border-[#D6A45F]/24 pt-5"
              >
                <h3 className="text-[0.98rem] font-medium text-[#F3E7D4]">{item.title}</h3>
                <p className="mt-2 text-balance text-sm leading-relaxed text-[#F3E7D4]/74">
                  {item.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
