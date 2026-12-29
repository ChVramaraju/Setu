import { useId } from "react";

/**
 * Flowing champagne-gold light-wave divider uniting sections of the Setu landing page
 * into one continuous cinematic brand film. Pure SVG/CSS with unique per-instance IDs.
 */
export function GoldenWaveDivider({ flip = false }: { flip?: boolean }) {
  const id = useId();
  const primaryId = `setu-wave-primary-${id}`;
  const softId = `setu-wave-soft-${id}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative -my-px h-14 w-full overflow-hidden sm:h-20 ${
        flip ? "scale-x-[-1]" : ""
      }`}
    >
      <svg
        viewBox="0 0 1440 96"
        fill="none"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id={primaryId} x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D6A45F" stopOpacity="0" />
            <stop offset="22%" stopColor="#D6A45F" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#F4D69A" stopOpacity="0.88" />
            <stop offset="78%" stopColor="#C87958" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#D6A45F" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={softId} x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D6A45F" stopOpacity="0" />
            <stop offset="30%" stopColor="#C87958" stopOpacity="0.28" />
            <stop offset="65%" stopColor="#F4D69A" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#D6A45F" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M 0 56 C 240 20, 480 86, 720 48 C 960 12, 1200 76, 1440 42"
          stroke={`url(#${primaryId})`}
          strokeWidth="1.25"
        />
        <path
          d="M 0 46 C 280 78, 560 14, 820 52 C 1080 86, 1260 22, 1440 54"
          stroke={`url(#${softId})`}
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}
