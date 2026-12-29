import { useId, type SVGProps } from "react";

/**
 * Temporary replaceable Setu emblem concept (inspired by the bridge-of-generations
 * art direction). Designed to be swapped cleanly when an official brand mark is approved.
 */
export function SetuEmblemMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  const uid = useId();
  const goldId = `${uid}-gold`;
  const coralId = `${uid}-coral`;

  return (
    <svg
      viewBox="0 0 240 160"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <defs>
        <linearGradient id={goldId} x1="20" y1="20" x2="220" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF6DB" />
          <stop offset="45%" stopColor="#F4D69A" />
          <stop offset="100%" stopColor="#D6A45F" />
        </linearGradient>
        <linearGradient id={coralId} x1="90" y1="100" x2="150" y2="142" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF6DB" />
          <stop offset="48%" stopColor="#C87958" />
          <stop offset="100%" stopColor="#D6A45F" />
        </linearGradient>
      </defs>

      {/* Outer halo arc */}
      <path
        d="M 28 128 A 96 96 0 1 1 212 128"
        stroke={`url(#${goldId})`}
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeDasharray="2 5"
        opacity="0.72"
      />

      {/* Embracing generational arch */}
      <path
        d="M 30 132 C 52 74, 80 56, 102 82 C 114 96, 126 96, 138 82 C 160 56, 188 74, 210 132"
        stroke={`url(#${goldId})`}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Lower sweeping bridge arch */}
      <path
        d="M 46 132 Q 120 74 194 132"
        stroke={`url(#${goldId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Four luminous generational orbs */}
      <circle cx="72" cy="54" r="9.5" fill={`url(#${goldId})`} />
      <circle cx="168" cy="54" r="9.5" fill={`url(#${goldId})`} />
      <circle cx="103" cy="75" r="6" fill="#FFF4DF" />
      <circle cx="137" cy="75" r="6" fill="#FFF4DF" />

      {/* Delicate coral-gold lotus blossoming beneath the bridge */}
      <path
        d="M 120 132 C 115 119, 115 110, 120 102 C 125 110, 125 119, 120 132 Z"
        fill={`url(#${coralId})`}
        opacity="0.92"
      />
      <path
        d="M 120 132 C 109 124, 102 117, 100 108 C 109 111, 115 120, 120 132 Z"
        fill={`url(#${coralId})`}
        opacity="0.72"
      />
      <path
        d="M 120 132 C 131 124, 138 117, 140 108 C 131 111, 125 120, 120 132 Z"
        fill={`url(#${coralId})`}
        opacity="0.72"
      />

      {/* Horizon line */}
      <line x1="8" y1="133" x2="232" y2="133" stroke={`url(#${goldId})`} strokeWidth="1" opacity="0.55" />
    </svg>
  );
}
