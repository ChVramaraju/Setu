"use client";

import Image from "next/image";
import { motion } from "motion/react";

/**
 * Single responsive `<Image priority />` family portrait (zero duplicate preload warnings!).
 * - Desktop (`lg+`): full-height left-bleed canvas fused purely via CSS alpha mask
 *   with ZERO opaque right-edge overlay — completely eliminates any vertical seam.
 * - Mobile / Tablet (`<lg`): crisp rounded portrait card above the form.
 */
export function AuthFamilyVisual() {
  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        className="relative mx-auto mb-5 aspect-[16/9] w-full max-w-md overflow-hidden rounded-[1.5rem] border border-[#D6A45F]/28 bg-[#081522] shadow-[0_18px_54px_rgb(0_0_0_/_44%)] lg:pointer-events-none lg:fixed lg:inset-y-0 lg:left-0 lg:z-[2] lg:mx-0 lg:mb-0 lg:aspect-auto lg:h-full lg:w-[68%] lg:max-w-none lg:rounded-none lg:border-0 lg:bg-transparent lg:shadow-none"
      >
        <Image
          src="/images/auth/login-family.jpg"
          alt="Three generations of a joyful Indian family gathered warmly around a glowing tablet"
          fill
          priority
          quality={90}
          sizes="(min-width: 1024px) 68vw, 94vw"
          className="auth-family-mask object-cover object-[22%_26%] lg:object-[24%_32%] lg:opacity-95"
        />
        {/* Mobile/tablet gentle lower scrim only — zero opaque fill on desktop right edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 lg:hidden"
          style={{
            background: "linear-gradient(180deg, transparent 52%, rgb(6 16 27 / 90%) 100%)",
          }}
        />
        {/* Desktop lower-left radial darkening strictly behind the serif message */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block lg:absolute lg:inset-x-0 lg:bottom-0 lg:h-[46%]"
          style={{
            background:
              "radial-gradient(ellipse 52% 90% at 14% 100%, rgb(4 10 18 / 88%), transparent 72%)",
          }}
        />
        <p className="absolute inset-x-4 bottom-2.5 text-center font-[family-name:var(--font-display)] text-xl font-medium italic leading-tight text-[#F3E7D4] sm:text-2xl lg:hidden">
          Closer, across <span className="text-[#F4D69A]">every generation.</span>
        </p>
      </motion.div>

      {/* Desktop lower-left editorial headline */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed bottom-10 left-10 z-20 hidden max-w-md lg:block xl:bottom-12 xl:left-14"
      >
        <p className="font-[family-name:var(--font-display)] text-[clamp(2.3rem,3.6vw,3.45rem)] font-medium italic leading-[1.06] tracking-[-0.01em] text-[#F3E7D4] drop-shadow-[0_4px_24px_rgba(4,10,18,0.92)]">
          Closer, across{" "}
          <span className="text-[#F4D69A]">every generation.</span>
        </p>
      </motion.div>
    </>
  );
}
