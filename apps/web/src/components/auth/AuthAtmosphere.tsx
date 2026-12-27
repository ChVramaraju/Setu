"use client";

/**
 * Distinctive Midnight-Navy atmospheric layer for Setu authentication pages.
 * Uses `absolute inset-0` inside the `relative min-h-[100svh]` shell so the
 * continuous gradient spans full document height even on scrollable mobile `/signup`.
 */
export function AuthAtmosphere() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#06101B]">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 58% 66% at 18% 54%, rgb(200 121 88 / 18%), transparent 62%), radial-gradient(ellipse 46% 52% at 78% 48%, rgb(214 164 95 / 12%), transparent 66%), radial-gradient(ellipse 85% 65% at 50% 0%, rgb(16 36 58 / 72%), transparent 72%), linear-gradient(180deg, #071320 0%, #06101B 68%, #040A12 100%)",
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            "linear-gradient(180deg, transparent 0%, rgb(16 36 58 / 28%) 48%, rgb(214 164 95 / 9%) 78%, rgb(4 10 18 / 80%) 100%)",
        }}
      />
      <div className="landing-starfield absolute inset-0 opacity-45" />
    </div>
  );
}
