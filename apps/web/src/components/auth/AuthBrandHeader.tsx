"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { motion } from "motion/react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { AUTH_ROUTES } from "@/lib/auth/config";

export function AuthBrandHeader() {
  return (
    <header className="relative z-30 w-full">
      <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <Link
            href={AUTH_ROUTES.landing}
            className="flex items-center gap-3 text-[#F3E7D4] transition-opacity hover:opacity-90"
          >
            <SetuEmblemMark className="h-7 w-10 shrink-0" />
            <span className="font-[family-name:var(--font-display)] text-xl font-medium tracking-[0.26em] text-[#F3E7D4]">
              SETU
            </span>
            <span className="hidden h-4 w-px bg-[#D6A45F]/32 sm:inline-block" aria-hidden="true" />
            <span className="hidden text-xs italic tracking-[0.06em] text-[#F3E7D4]/72 sm:inline">
              The Family Companion
            </span>
          </Link>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          <Link
            href={AUTH_ROUTES.landing}
            className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-[0.8rem] font-medium tracking-[0.03em] text-[#F3E7D4]/78 transition-colors hover:text-[#F4D69A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to website</span>
          </Link>
        </motion.div>
      </div>
    </header>
  );
}
