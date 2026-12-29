"use client";

import { useEffect, useRef } from "react";

export type ParticleAuraVariant =
  | "hero"
  | "meet-setu"
  | "tree"
  | "story-grandmother"
  | "story-frames"
  | "generations"
  | "sunset";

type Point = readonly [number, number];

interface TrailSpec {
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
  /** Seconds per full pass (smooth fade-in/out; zero abrupt reset). */
  period: number;
  /** Initial phase offset in [0, 1). */
  phase: number;
  /** Tail fraction of curve length (0..1). */
  tail: number;
  /** Core ribbon width in CSS px. */
  width: number;
  /** Peak alpha multiplier (0..1). */
  alpha: number;
  hue: "gold" | "ivory" | "amber";
  sparks: number;
}

const RGB_CORE: Record<TrailSpec["hue"], string> = {
  gold: "244, 214, 154",
  ivory: "255, 246, 219",
  amber: "218, 138, 86",
};

const RGB_GLOW: Record<TrailSpec["hue"], string> = {
  gold: "214, 164, 95",
  ivory: "244, 214, 154",
  amber: "200, 121, 88",
};

/**
 * Distinct, face-safe cubic Bezier light-trail choreographies for each visual.
 * Coordinates are normalized (0..1) inside each visual's bounding box.
 */
const TRAIL_COMPOSITIONS: Record<ParticleAuraVariant, readonly TrailSpec[]> = {
  hero: [
    // Lower sweeping wave hugging beneath the family & passing cleanly through the golden Setu orb
    { p0: [0.02, 0.88], p1: [0.28, 0.68], p2: [0.58, 0.91], p3: [0.99, 0.70], period: 6.8, phase: 0.05, tail: 0.40, width: 2.3, alpha: 0.95, hue: "gold", sparks: 9 },
    // Secondary ribbon wrapping gently upward along the lower right edge
    { p0: [0.10, 0.94], p1: [0.44, 0.82], p2: [0.74, 0.70], p3: [1.0, 0.80], period: 8.6, phase: 0.42, tail: 0.36, width: 1.65, alpha: 0.78, hue: "amber", sparks: 7 },
    // Upper starry-sky arc curving strictly through the open dark sky left/above the father's hair
    { p0: [0.02, 0.46], p1: [0.08, 0.14], p2: [0.28, 0.03], p3: [0.50, 0.05], period: 9.8, phase: 0.68, tail: 0.32, width: 1.4, alpha: 0.66, hue: "ivory", sparks: 6 },
  ],
  "meet-setu": [
    // Upper luminous orbital arc hugging the outer voice-orb ring
    { p0: [0.04, 0.56], p1: [0.14, 0.04], p2: [0.86, 0.04], p3: [0.96, 0.56], period: 6.4, phase: 0.0, tail: 0.34, width: 1.65, alpha: 0.82, hue: "gold", sparks: 6 },
    // Lower counter-orbiting return arc completing the living aura
    { p0: [0.96, 0.46], p1: [0.86, 0.96], p2: [0.14, 0.96], p3: [0.04, 0.46], period: 6.4, phase: 0.5, tail: 0.34, width: 1.45, alpha: 0.72, hue: "amber", sparks: 5 },
  ],
  tree: [
    // Rising light from left roots curving along outer canopy
    { p0: [0.18, 0.94], p1: [0.06, 0.60], p2: [0.10, 0.24], p3: [0.46, 0.10], period: 8.6, phase: 0.1, tail: 0.34, width: 1.5, alpha: 0.76, hue: "gold", sparks: 6 },
    // Mirror stream rising gracefully on the right side
    { p0: [0.82, 0.94], p1: [0.94, 0.58], p2: [0.90, 0.26], p3: [0.54, 0.12], period: 9.4, phase: 0.56, tail: 0.34, width: 1.4, alpha: 0.72, hue: "amber", sparks: 6 },
    // Soft shimmering canopy halo sweep
    { p0: [0.10, 0.22], p1: [0.36, 0.04], p2: [0.64, 0.04], p3: [0.92, 0.24], period: 11.2, phase: 0.32, tail: 0.28, width: 1.1, alpha: 0.52, hue: "ivory", sparks: 5 },
  ],
  "story-grandmother": [
    // Strictly upper-left warm brass-lamp shimmer (never near faces)
    { p0: [0.02, 0.38], p1: [0.06, 0.10], p2: [0.24, 0.04], p3: [0.44, 0.10], period: 8.8, phase: 0.18, tail: 0.34, width: 1.25, alpha: 0.64, hue: "gold", sparks: 4 },
    // Subtle lower border trail guiding eyes rightward toward the storybook paintings
    { p0: [0.14, 0.94], p1: [0.46, 0.88], p2: [0.76, 0.92], p3: [0.99, 0.82], period: 7.2, phase: 0.55, tail: 0.36, width: 1.45, alpha: 0.74, hue: "amber", sparks: 5 },
  ],
  "story-frames": [
    // Magical ribbon entering from left beneath storybook panels and sweeping gently upward on right
    { p0: [0.01, 0.84], p1: [0.30, 0.70], p2: [0.60, 0.90], p3: [0.99, 0.66], period: 7.8, phase: 0.04, tail: 0.38, width: 1.7, alpha: 0.82, hue: "gold", sparks: 7 },
    // Delicate upper-sky sparkle arc linking the floating story scenes
    { p0: [0.34, 0.14], p1: [0.58, 0.04], p2: [0.80, 0.10], p3: [0.98, 0.26], period: 9.8, phase: 0.48, tail: 0.30, width: 1.2, alpha: 0.58, hue: "ivory", sparks: 5 },
    // Secondary lower silk echo
    { p0: [0.04, 0.92], p1: [0.36, 0.94], p2: [0.66, 0.76], p3: [0.98, 0.82], period: 10.4, phase: 0.72, tail: 0.32, width: 1.15, alpha: 0.56, hue: "amber", sparks: 4 },
  ],
  generations: [
    // Signature sweeping base ribbon hugging the bottom border safely below the young girl's chin across all widths
    { p0: [0.01, 0.92], p1: [0.30, 0.95], p2: [0.64, 0.97], p3: [0.99, 0.78], period: 7.2, phase: 0.0, tail: 0.40, width: 2.15, alpha: 0.92, hue: "gold", sparks: 9 },
    // Delicate golden wisp sweeping gently along far-right edge up toward the glowing butterfly
    { p0: [0.80, 0.88], p1: [0.92, 0.70], p2: [0.94, 0.40], p3: [0.78, 0.20], period: 8.2, phase: 0.36, tail: 0.36, width: 1.65, alpha: 0.84, hue: "ivory", sparks: 7 },
    // Distant upper-sky arc framing the starry expanse smoothly above everyone's heads
    { p0: [0.06, 0.22], p1: [0.34, 0.05], p2: [0.64, 0.06], p3: [0.84, 0.16], period: 10.2, phase: 0.65, tail: 0.32, width: 1.35, alpha: 0.60, hue: "amber", sparks: 5 },
  ],
  sunset: [
    // Rich sweeping horizon ribbon rising softly beneath the tree toward the Enter Setu CTA on the right
    { p0: [0.01, 0.86], p1: [0.28, 0.74], p2: [0.64, 0.88], p3: [0.99, 0.68], period: 6.8, phase: 0.06, tail: 0.42, width: 2.3, alpha: 0.94, hue: "gold", sparks: 10 },
    // Warm amber meadow ribbon trailing beneath the family
    { p0: [0.04, 0.94], p1: [0.38, 0.88], p2: [0.72, 0.92], p3: [1.0, 0.78], period: 8.0, phase: 0.46, tail: 0.38, width: 1.7, alpha: 0.82, hue: "amber", sparks: 7 },
    // Subtle twilight arc framing the upper spreading tree branch toward right horizon
    { p0: [0.16, 0.18], p1: [0.46, 0.06], p2: [0.78, 0.14], p3: [0.98, 0.38], period: 9.8, phase: 0.74, tail: 0.34, width: 1.45, alpha: 0.64, hue: "ivory", sparks: 6 },
  ],
};

function cubicBezier(p0: Point, p1: Point, p2: Point, p3: Point, t: number, w: number, h: number): [number, number] {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const x = uu * u * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + tt * t * p3[0];
  const y = uu * u * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + tt * t * p3[1];
  return [x * w, y * h];
}

interface AmbientEdgeDot {
  x: number;
  y: number;
  r: number;
  phase: number;
  freq: number;
  alpha: number;
}

const AMBIENT_EDGE_DOTS: Record<ParticleAuraVariant, readonly AmbientEdgeDot[]> = {
  hero: [
    { x: 0.14, y: 0.80, r: 2.0, phase: 0.2, freq: 0.9, alpha: 0.75 },
    { x: 0.28, y: 0.74, r: 1.5, phase: 1.4, freq: 0.7, alpha: 0.65 },
    { x: 0.88, y: 0.64, r: 2.2, phase: 2.3, freq: 0.8, alpha: 0.78 },
    { x: 0.22, y: 0.18, r: 1.6, phase: 3.1, freq: 0.65, alpha: 0.58 },
  ],
  "meet-setu": [
    { x: 0.08, y: 0.26, r: 1.6, phase: 0.5, freq: 1.1, alpha: 0.7 },
    { x: 0.92, y: 0.74, r: 1.8, phase: 2.1, freq: 0.9, alpha: 0.72 },
  ],
  tree: [
    { x: 0.14, y: 0.22, r: 1.9, phase: 0.6, freq: 0.85, alpha: 0.78 },
    { x: 0.52, y: 0.10, r: 1.7, phase: 1.9, freq: 0.7, alpha: 0.72 },
    { x: 0.86, y: 0.24, r: 2.0, phase: 2.7, freq: 0.8, alpha: 0.75 },
  ],
  "story-grandmother": [
    { x: 0.09, y: 0.16, r: 1.6, phase: 0.4, freq: 0.75, alpha: 0.62 },
    { x: 0.90, y: 0.14, r: 1.9, phase: 2.0, freq: 0.8, alpha: 0.68 },
  ],
  "story-frames": [
    { x: 0.10, y: 0.82, r: 1.8, phase: 0.3, freq: 0.9, alpha: 0.76 },
    { x: 0.62, y: 0.84, r: 2.0, phase: 1.5, freq: 0.7, alpha: 0.78 },
    { x: 0.90, y: 0.18, r: 1.6, phase: 2.8, freq: 0.85, alpha: 0.64 },
  ],
  generations: [
    { x: 0.78, y: 0.16, r: 1.6, phase: 0.6, freq: 0.9, alpha: 0.70 },
    { x: 0.88, y: 0.24, r: 2.1, phase: 1.8, freq: 0.8, alpha: 0.82 },
    { x: 0.94, y: 0.74, r: 1.7, phase: 2.9, freq: 0.75, alpha: 0.68 },
  ],
  sunset: [
    { x: 0.09, y: 0.82, r: 2.0, phase: 0.5, freq: 0.85, alpha: 0.76 },
    { x: 0.22, y: 0.76, r: 1.5, phase: 1.7, freq: 0.7, alpha: 0.66 },
    { x: 0.88, y: 0.84, r: 1.8, phase: 2.4, freq: 0.8, alpha: 0.72 },
  ],
};

interface ParticleAuraProps {
  variant: ParticleAuraVariant;
  className?: string;
}

/**
 * Reusable additive 2D Canvas flowing-light-trail overlay integrated around
 * family imagery without covering faces or introducing WebGL overhead.
 * Pauses off-screen via IntersectionObserver, pauses when tab is hidden,
 * and renders a calm static glow frame under `prefers-reduced-motion`.
 */
export function ParticleAura({ variant, className = "" }: ParticleAuraProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mqReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let reducedMotion = mqReduced?.matches ?? false;
    let isVisible = true;
    let isDisposed = false;
    let rafId = 0;
    let width = 0;
    let height = 0;

    const trails = TRAIL_COMPOSITIONS[variant];
    const dots = AMBIENT_EDGE_DOTS[variant];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawTrail = (spec: TrailSpec, tSec: number) => {
      // Smooth continuous cycle with soft fade-in/out at curve ends
      const raw = (tSec / spec.period + spec.phase) % 1;
      const head = reducedMotion ? 0.68 : raw * (1 + spec.tail * 1.4) - spec.tail * 0.2;
      const tailStart = head - spec.tail;

      const tMin = Math.max(0, tailStart);
      const tMax = Math.min(1, head);
      if (tMax <= tMin + 0.005) return;

      const coreRgb = RGB_CORE[spec.hue];
      const glowRgb = RGB_GLOW[spec.hue];
      const segs = 26;

      // Subtle resting guide thread so the curved golden geometry always whispers softly
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const [gx, gy] = cubicBezier(spec.p0, spec.p1, spec.p2, spec.p3, i / 24, width, height);
        if (i === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      }
      ctx.strokeStyle = `rgba(${glowRgb}, ${spec.alpha * 0.14})`;
      ctx.lineWidth = Math.max(0.7, spec.width * 0.45);
      ctx.stroke();

      // Traveling additive light ribbon (outer halo + crisp incandescent core)
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const c0 = tMin + (tMax - tMin) * u0;
        const c1 = tMin + (tMax - tMin) * u1;
        const [x0, y0] = cubicBezier(spec.p0, spec.p1, spec.p2, spec.p3, c0, width, height);
        const [x1, y1] = cubicBezier(spec.p0, spec.p1, spec.p2, spec.p3, c1, width, height);

        // Taper smoothly toward tail AND softly near curve edges
        const edgeFade = Math.sin(Math.PI * Math.min(1, Math.max(0, (c0 + c1) * 0.5)));
        const taper = Math.pow(u1, 1.85) * edgeFade;
        const segAlpha = taper * spec.alpha;
        if (segAlpha < 0.01) continue;

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = `rgba(${glowRgb}, ${segAlpha * 0.34})`;
        ctx.lineWidth = spec.width * (2.6 + u1 * 1.4);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = `rgba(${coreRgb}, ${segAlpha * 0.92})`;
        ctx.lineWidth = spec.width * (0.45 + u1 * 0.72);
        ctx.stroke();
      }

      // Luminous traveling spark head + trailing micro-sparkles
      if (head >= 0.02 && head <= 0.98) {
        const [hx, hy] = cubicBezier(spec.p0, spec.p1, spec.p2, spec.p3, head, width, height);
        const headEdge = Math.sin(Math.PI * head);
        const headR = 6.5 + spec.width * 3.0;
        const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, headR);
        hg.addColorStop(0, `rgba(255, 250, 232, ${0.92 * headEdge * spec.alpha})`);
        hg.addColorStop(0.32, `rgba(${coreRgb}, ${0.55 * headEdge * spec.alpha})`);
        hg.addColorStop(1, `rgba(${glowRgb}, 0)`);
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(hx, hy, headR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Delicate trailing particle followers shedding off the comet
      for (let s = 0; s < spec.sparks; s++) {
        const lag = (s + 0.8) / (spec.sparks + 1.2);
        const spT = head - spec.tail * lag;
        if (spT < 0.02 || spT > 0.98) continue;
        const [sx, sy] = cubicBezier(spec.p0, spec.p1, spec.p2, spec.p3, spT, width, height);
        const wobble = reducedMotion ? 0 : Math.sin(tSec * 2.2 + s * 1.9 + spec.phase * 12);
        const driftX = wobble * (3 + s * 0.6);
        const driftY = -Math.abs(Math.cos(tSec * 1.7 + s * 2.3)) * (2.5 + lag * 4.5);
        const sAlpha = (1 - lag) * Math.sin(Math.PI * spT) * spec.alpha * 0.82;
        const sr = 1.0 + (1 - lag) * 1.4;
        ctx.fillStyle = `rgba(${coreRgb}, ${sAlpha})`;
        ctx.beginPath();
        ctx.arc(sx + driftX, sy + driftY, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const renderFrame = (nowMs: number) => {
      const tSec = nowMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      // Ambient edge motes (strictly placed outside faces)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const pulse = reducedMotion ? 0.82 : 0.48 + 0.52 * Math.sin(tSec * d.freq + d.phase);
        const dy = reducedMotion ? 0 : Math.sin(tSec * 0.45 + d.phase) * 3.5;
        const x = d.x * width;
        const y = d.y * height + dy;
        const g = ctx.createRadialGradient(x, y, 0, x, y, d.r * 3.4);
        g.addColorStop(0, `rgba(255, 246, 219, ${d.alpha * pulse})`);
        g.addColorStop(0.45, `rgba(244, 214, 154, ${d.alpha * pulse * 0.38})`);
        g.addColorStop(1, "rgba(214, 164, 95, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, d.r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      for (let i = 0; i < trails.length; i++) {
        drawTrail(trails[i], tSec);
      }
    };

    const tick = (now: number) => {
      if (isDisposed || reducedMotion || document.hidden || !isVisible) return;
      renderFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      window.cancelAnimationFrame(rafId);
      if (reducedMotion) {
        renderFrame(0);
        return;
      }
      if (!document.hidden && isVisible) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries.some((e) => e.isIntersecting);
              syncLoop();
            },
            { rootMargin: "120px" },
          )
        : null;

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            resize();
            if (reducedMotion) renderFrame(0);
          })
        : null;

    const onVisibility = () => syncLoop();
    const onMotion = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      syncLoop();
    };

    resize();
    if (io) io.observe(canvas);
    if (ro) ro.observe(canvas);
    syncLoop();

    document.addEventListener("visibilitychange", onVisibility);
    mqReduced?.addEventListener("change", onMotion);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      mqReduced?.removeEventListener("change", onMotion);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
