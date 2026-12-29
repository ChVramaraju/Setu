"use client";

import { motion, MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Subtle, non-blocking workspace transition (respects `prefers-reduced-motion`).
 * Gives every route change a fluid, editorial arrival without delaying controls.
 */
export function WorkspaceTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/app";

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        key={pathname}
        initial={{ opacity: 0.92, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="w-full"
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
