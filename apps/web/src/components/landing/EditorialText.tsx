"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";

const EDITORIAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface EditorialMaskRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  /** Set true for above-the-fold hero elements so they animate on mount instead of scroll. */
  immediate?: boolean;
}

/**
 * Clipped vertical line-mask reveal inspired by film title cards.
 *
 * IMPORTANT: `whileInView` lives on the UN-TRANSFORMED outer wrapper while
 * the inner clipped element animates via Motion variant propagation. Putting
 * `whileInView` directly on a `y: "106%"` element inside `overflow-hidden`
 * causes IntersectionObserver to report 0px intersection and leave copy stuck hidden!
 */
export function EditorialMaskReveal({
  children,
  className = "",
  delay = 0,
  duration = 0.8,
  immediate = false,
}: EditorialMaskRevealProps) {
  return (
    <motion.span
      className={`block overflow-hidden pb-[0.08em] ${className}`}
      initial="hidden"
      {...(immediate
        ? { animate: "visible" }
        : {
            whileInView: "visible",
            viewport: { once: true, amount: "some" },
          })}
    >
      <motion.span
        className="block"
        variants={{
          hidden: { y: "100%", opacity: 0.01 },
          visible: {
            y: "0%",
            opacity: 1,
            transition: { duration, delay, ease: EDITORIAL_EASE },
          },
        }}
      >
        {children}
      </motion.span>
    </motion.span>
  );
}

interface EditorialWordRevealProps {
  text: string;
  /** Words (matched lowercase without trailing punctuation) given warm champagne-gold emphasis. */
  goldWords?: readonly string[];
  /** Optional italic toggle applied to gold words. */
  goldItalic?: boolean;
  className?: string;
  delay?: number;
  stagger?: number;
  immediate?: boolean;
}

/**
 * Refined word-by-word masked reveal keeping ONE unbroken accessible string
 * (`sr-only`) and propagating `whileInView` from the un-transformed outer wrapper
 * so words reliably animate into view on every scroll speed, hash jump, and viewport.
 */
export function EditorialWordReveal({
  text,
  goldWords = [],
  goldItalic = false,
  className = "",
  delay = 0,
  stagger = 0.055,
  immediate = false,
}: EditorialWordRevealProps) {
  const words = text.split(/\s+/);
  const goldSet = new Set(goldWords.map((w) => w.toLowerCase()));

  return (
    <motion.span
      className={`inline-block ${className}`}
      initial="hidden"
      {...(immediate
        ? { animate: "visible" }
        : {
            whileInView: "visible",
            viewport: { once: true, amount: "some" },
          })}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline">
        {words.map((word, idx) => {
          const clean = word.toLowerCase().replace(/[^a-z0-9\u2019']/g, "");
          const isGold = goldSet.has(clean);
          return (
            <span
              key={`${word}-${idx}`}
              className="mr-[0.26em] inline-block overflow-hidden align-bottom pb-[0.06em] last:mr-0"
            >
              <motion.span
                className={`inline-block ${
                  isGold ? `text-[#F4D69A] ${goldItalic ? "italic" : "not-italic"}` : ""
                }`}
                variants={{
                  hidden: { y: "100%", opacity: 0.01 },
                  visible: {
                    y: "0%",
                    opacity: 1,
                    transition: {
                      duration: 0.68,
                      delay: delay + idx * stagger,
                      ease: EDITORIAL_EASE,
                    },
                  },
                }}
              >
                {word}
              </motion.span>
            </span>
          );
        })}
      </span>
    </motion.span>
  );
}

interface EditorialHairlineProps {
  className?: string;
  delay?: number;
  immediate?: boolean;
}

export function EditorialHairline({
  className = "h-px w-8 bg-[#D6A45F]/75",
  delay = 0,
  immediate = false,
}: EditorialHairlineProps) {
  return (
    <motion.span
      aria-hidden="true"
      className={`inline-block origin-left ${className}`}
      initial={{ scaleX: 0, opacity: 0 }}
      {...(immediate
        ? { animate: { scaleX: 1, opacity: 1 } }
        : {
            whileInView: { scaleX: 1, opacity: 1 },
            viewport: { once: true, amount: "some" },
          })}
      transition={{ duration: 0.7, delay, ease: EDITORIAL_EASE }}
    />
  );
}
