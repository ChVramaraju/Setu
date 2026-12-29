"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, PlayCircle, X } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { ENTER_SETU_ROUTE, LANDING_NAV_ITEMS, REPLAY_INTRO_ROUTE } from "@/lib/landing/content";

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      {menuOpen ? (
        <div
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 bg-[#040A12]/65 backdrop-blur-sm lg:hidden"
        />
      ) : null}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
          scrolled || menuOpen
            ? "border-b border-[#D6A45F]/18 bg-[#081522]/86 backdrop-blur-xl"
            : "border-b border-transparent bg-gradient-to-b from-[#081522]/80 to-transparent"
        }`}
      >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
        {/* Left: Brand Identity */}
        <Link
          href="#hero"
          className="flex shrink-0 items-center gap-3 text-[#F3E7D4] transition-opacity hover:opacity-90"
        >
          <SetuEmblemMark className="h-7 w-10 shrink-0" />
          <span className="font-[family-name:var(--font-display)] text-xl font-medium tracking-[0.26em] text-[#F3E7D4]">
            SETU
          </span>
          <span className="hidden h-4 w-px bg-[#D6A45F]/30 xl:inline-block" aria-hidden="true" />
          <span className="hidden text-xs italic tracking-[0.06em] text-[#F3E7D4]/70 xl:inline">
            The Family Companion
          </span>
        </Link>

        {/* Center: Minimal Navigation Links */}
        <nav aria-label="Primary" className="hidden items-center gap-6 lg:flex">
          {LANDING_NAV_ITEMS.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="text-[0.82rem] font-medium tracking-[0.04em] text-[#F3E7D4]/78 transition-colors hover:text-[#F4D69A]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right: Replay Intro + Primary Action */}
        <div className="hidden items-center gap-3 lg:flex">
          <Link
            href={REPLAY_INTRO_ROUTE}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[0.76rem] font-medium tracking-[0.06em] text-[#F3E7D4]/72 transition-colors hover:text-[#F4D69A]"
          >
            <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Watch Intro</span>
          </Link>
          <Link href={ENTER_SETU_ROUTE} className="landing-cta-outline">
            <span>Enter Setu</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="mobile-landing-nav"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#D6A45F]/32 bg-[#081522]/60 text-[#F3E7D4] lg:hidden"
        >
          {menuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile Drawer */}
      {menuOpen ? (
        <nav
          id="mobile-landing-nav"
          aria-label="Mobile"
          className="border-t border-[#D6A45F]/15 bg-[#081522]/96 px-5 pb-6 pt-4 backdrop-blur-xl lg:hidden"
        >
          <ul className="flex flex-col gap-1">
            {LANDING_NAV_ITEMS.map((item) => (
              <li key={item.label}>
                <a
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-12 items-center rounded-xl px-3 text-base font-medium text-[#F3E7D4]/88 transition-colors hover:bg-[#10243A] hover:text-[#F4D69A]"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-3 border-t border-[#D6A45F]/15 pt-4">
            <Link
              href={ENTER_SETU_ROUTE}
              onClick={() => setMenuOpen(false)}
              className="landing-cta-gold w-full justify-center"
            >
              <span>Enter Setu</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={REPLAY_INTRO_ROUTE}
              onClick={() => setMenuOpen(false)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D6A45F]/28 text-sm text-[#F3E7D4]/82"
            >
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
              <span>Watch Intro</span>
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
    </>
  );
}
