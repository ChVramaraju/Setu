"use client";

import { useEffect, useRef } from "react";

type Pt = readonly [number, number];

interface AuthTrailSpec {
  p0: Pt;
  p1: Pt;
  p2: Pt;
  p3: Pt;
  period: number;
  phase: number;
  tail: number;
  width: number;
  alpha: number;
  hue: "gold" | "ivory" | "amber";
  sparks: number;
}

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  freq: number;
  hue: "gold" | "ivory" | "amber" | "cool";
  glint: boolean;
}

const RGB_CORE = {
  gold: "244, 214, 154",
  ivory: "255, 246, 219",
  amber: "218, 138, 86",
} as const;

const RGB_GLOW = {
  gold: "214, 164, 95",
  ivory: "244, 214, 154",
  amber: "200, 121, 88",
} as const;

const MOTE_RGB = {
  gold: "214, 164, 95",
  ivory: "243, 231, 212",
  amber: "200, 121, 88",
  cool: "184, 214, 246",
} as const;

/**
 * Choreography matching the approved reference composition:
 *   1. Flowing lower golden S-curve rising softly across the family tablet edge
 *      and gliding gracefully underneath the authentication area.
 *   2. Graceful framing ribbon sweeping above `Welcome to Setu` and curving
 *      down the outer right margin (never crossing input text!).
 *   3. Soft outer bokeh & golden dust particles bridging both halves seamlessly.
 */
const DESKTOP_TRAILS: readonly AuthTrailSpec[] = [
  // Lower sweeping ribbon beneath family & tablet hugging the bottom water horizon
  { p0: [-0.02, 0.74], p1: [0.22, 0.90], p2: [0.46, 0.84], p3: [0.72, 0.96], period: 7.6, phase: 0.04, tail: 0.42, width: 2.3, alpha: 0.90, hue: "gold", sparks: 10 },
  // Delicate echo silk ribbon hugging very bottom toward far right
  { p0: [0.02, 0.84], p1: [0.30, 0.96], p2: [0.62, 0.99], p3: [1.02, 0.86], period: 9.2, phase: 0.46, tail: 0.36, width: 1.55, alpha: 0.74, hue: "amber", sparks: 8 },
  // Wide framing arch curving smoothly OUTSIDE the Setu mark & auth heading toward far-right edge
  { p0: [0.48, 0.30], p1: [0.62, 0.01], p2: [0.99, 0.04], p3: [0.99, 0.54], period: 8.8, phase: 0.22, tail: 0.36, width: 1.85, alpha: 0.84, hue: "gold", sparks: 8 },
  // Soft counter-sweep hugging the lower-right outer margin well below the privacy footer
  { p0: [0.99, 0.54], p1: [0.98, 0.84], p2: [0.88, 0.97], p3: [0.66, 0.97], period: 8.8, phase: 0.72, tail: 0.34, width: 1.45, alpha: 0.70, hue: "ivory", sparks: 6 },
];

const MOBILE_TRAILS: readonly AuthTrailSpec[] = [
  // Subtle lower horizon curve well below footer/form text
  { p0: [-0.04, 0.97], p1: [0.32, 0.99], p2: [0.68, 0.96], p3: [1.04, 0.94], period: 8.2, phase: 0.14, tail: 0.36, width: 1.6, alpha: 0.68, hue: "gold", sparks: 5 },
  // Delicate top starry-sky shimmer along header border
  { p0: [-0.02, 0.07], p1: [0.34, 0.02], p2: [0.68, 0.05], p3: [1.02, 0.03], period: 10.4, phase: 0.58, tail: 0.32, width: 1.15, alpha: 0.48, hue: "amber", sparks: 4 },
];

function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number, w: number, h: number): [number, number] {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return [
    (uu * u * p0[0] + 3 * uu * t * p1[0] + 3 * u * tt * p2[0] + tt * t * p3[0]) * w,
    (uu * u * p0[1] + 3 * uu * t * p1[1] + 3 * u * tt * p2[1] + tt * t * p3[1]) * h,
  ];
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Live additive 2D Canvas golden particle & light-trail engine dedicated to
 * Setu's authentication experience. Respects `prefers-reduced-motion`,
 * caps DPR ≤ 1.5, reduces density on mobile, and pauses when hidden.
 */
export function GoldenParticleTrails() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mqReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let reducedMotion = mqReduced?.matches ?? false;
    let isDisposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let width = 0;
    let height = 0;
    let motes: AmbientMote[] = [];

    const buildMotes = (w: number, h: number) => {
      const rand = seededRandom(42429);
      const isDesktop = w >= 1024;
      const count = isDesktop ? 112 : w >= 640 ? 74 : 44;
      const glints = isDesktop ? 14 : w >= 640 ? 8 : 5;
      const list: AmbientMote[] = [];

      for (let i = 0; i < count; i++) {
        const pick = rand();
        const hue: AmbientMote["hue"] =
          pick < 0.56 ? "gold" : pick < 0.78 ? "ivory" : pick < 0.9 ? "amber" : "cool";
        list.push({
          x: rand() * w,
          y: rand() * h,
          r: 0.7 + rand() * 1.9,
          vx: (rand() - 0.5) * 9,
          vy: -(3.5 + rand() * 9),
          alpha: 0.24 + rand() * 0.52,
          phase: rand() * Math.PI * 2,
          freq: 0.45 + rand() * 0.9,
          hue,
          glint: false,
        });
      }

      for (let i = 0; i < glints; i++) {
        list.push({
          x: rand() * w,
          y: rand() * h,
          r: 1.8 + rand() * 1.1,
          vx: (rand() - 0.5) * 4,
          vy: -(2.5 + rand() * 5),
          alpha: (isDesktop ? 0.52 : 0.36) + rand() * 0.3,
          phase: rand() * Math.PI * 2,
          freq: 0.65 + rand() * 0.8,
          hue: rand() < 0.6 ? "ivory" : "gold",
          glint: true,
        });
      }

      // Soft warm bokeh orbs scattered lightly around edges
      for (let i = 0; i < (isDesktop ? 10 : 5); i++) {
        list.push({
          x: rand() * w,
          y: rand() * h,
          r: 18 + rand() * 28,
          vx: (rand() - 0.5) * 4,
          vy: -(1.8 + rand() * 3),
          alpha: 0.04 + rand() * 0.045,
          phase: rand() * Math.PI * 2,
          freq: 0.22 + rand() * 0.28,
          hue: rand() < 0.7 ? "gold" : "amber",
          glint: false,
        });
      }
      motes = list;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildMotes(width, height);
    };

    const drawTrail = (spec: AuthTrailSpec, tSec: number) => {
      const raw = (tSec / spec.period + spec.phase) % 1;
      const head = reducedMotion ? 0.68 : raw * (1 + spec.tail * 1.35) - spec.tail * 0.18;
      const tMin = Math.max(0, head - spec.tail);
      const tMax = Math.min(1, head);

      const coreRgb = RGB_CORE[spec.hue];
      const glowRgb = RGB_GLOW[spec.hue];

      ctx.save();
      // Subtle permanent guide silk curve echoing the golden frame in the reference
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const [gx, gy] = cubic(spec.p0, spec.p1, spec.p2, spec.p3, i / 28, width, height);
        if (i === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      }
      ctx.strokeStyle = `rgba(${glowRgb}, ${spec.alpha * 0.2})`;
      ctx.lineWidth = Math.max(0.85, spec.width * 0.55);
      ctx.stroke();

      if (tMax > tMin + 0.006) {
        ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        const segs = 28;
        for (let i = 0; i < segs; i++) {
          const u1 = (i + 1) / segs;
          const c0 = tMin + (tMax - tMin) * (i / segs);
          const c1 = tMin + (tMax - tMin) * u1;
          const [x0, y0] = cubic(spec.p0, spec.p1, spec.p2, spec.p3, c0, width, height);
          const [x1, y1] = cubic(spec.p0, spec.p1, spec.p2, spec.p3, c1, width, height);
          const edge = Math.sin(Math.PI * Math.min(1, Math.max(0, (c0 + c1) * 0.5)));
          const segAlpha = Math.pow(u1, 1.8) * edge * spec.alpha;
          if (segAlpha < 0.01) continue;

          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.strokeStyle = `rgba(${glowRgb}, ${segAlpha * 0.36})`;
          ctx.lineWidth = spec.width * (2.7 + u1 * 1.6);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.strokeStyle = `rgba(${coreRgb}, ${segAlpha * 0.94})`;
          ctx.lineWidth = spec.width * (0.48 + u1 * 0.72);
          ctx.stroke();
        }

        if (head >= 0.02 && head <= 0.98) {
          const [hx, hy] = cubic(spec.p0, spec.p1, spec.p2, spec.p3, head, width, height);
          const edge = Math.sin(Math.PI * head);
          const hr = 7.5 + spec.width * 3.5;
          const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
          hg.addColorStop(0, `rgba(255, 250, 232, ${0.92 * edge * spec.alpha})`);
          hg.addColorStop(0.32, `rgba(${coreRgb}, ${0.55 * edge * spec.alpha})`);
          hg.addColorStop(1, `rgba(${glowRgb}, 0)`);
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let s = 0; s < spec.sparks; s++) {
          const lag = (s + 0.7) / (spec.sparks + 1.1);
          const spT = head - spec.tail * lag;
          if (spT < 0.02 || spT > 0.98) continue;
          const [sx, sy] = cubic(spec.p0, spec.p1, spec.p2, spec.p3, spT, width, height);
          const dx = reducedMotion ? 0 : Math.sin(tSec * 2.1 + s * 1.8 + spec.phase * 10) * (3 + s * 0.7);
          const dy = -Math.abs(Math.cos(tSec * 1.6 + s * 2.2)) * (2 + lag * 5);
          const sAlpha = (1 - lag) * Math.sin(Math.PI * spT) * spec.alpha * 0.85;
          ctx.fillStyle = `rgba(${coreRgb}, ${sAlpha})`;
          ctx.beginPath();
          ctx.arc(sx + dx, sy + dy, 0.95 + (1 - lag) * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    const renderFrame = (nowMs: number, dt: number) => {
      const tSec = nowMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        if (!reducedMotion) {
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y < -48) {
            m.y = height + 48;
            m.x = (m.x + width * 0.37) % width;
          }
          if (m.x < -48) m.x = width + 48;
          if (m.x > width + 48) m.x = -48;
        }
        const twinkle = reducedMotion ? 0.84 : 0.58 + 0.42 * Math.sin(tSec * m.freq + m.phase);
        const a = m.alpha * twinkle;
        const rgb = MOTE_RGB[m.hue];

        if (m.r > 10) {
          const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r);
          g.addColorStop(0, `rgba(${rgb}, ${a})`);
          g.addColorStop(0.45, `rgba(${rgb}, ${a * 0.38})`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (m.glint) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const hg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 4.8);
          hg.addColorStop(0, `rgba(255, 246, 219, ${a * 0.72})`);
          hg.addColorStop(0.35, `rgba(244, 214, 154, ${a * 0.32})`);
          hg.addColorStop(1, "rgba(214, 164, 95, 0)");
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 4.8, 0, Math.PI * 2);
          ctx.fill();

          const arm = m.r * (2.4 + twinkle * 2.0);
          ctx.strokeStyle = `rgba(255, 246, 219, ${a * 0.58})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(m.x - arm, m.y);
          ctx.lineTo(m.x + arm, m.y);
          ctx.moveTo(m.x, m.y - arm);
          ctx.lineTo(m.x, m.y + arm);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.fillStyle = `rgba(${rgb}, ${a})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const activeTrails = width >= 1024 ? DESKTOP_TRAILS : MOBILE_TRAILS;
      for (let i = 0; i < activeTrails.length; i++) {
        drawTrail(activeTrails[i], tSec);
      }
    };

    const tick = (now: number) => {
      if (isDisposed || reducedMotion || document.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      renderFrame(now, dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const sync = () => {
      window.cancelAnimationFrame(rafId);
      if (reducedMotion) {
        renderFrame(0, 0);
        return;
      }
      if (!document.hidden) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVis = () => sync();
    const onMotion = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      sync();
    };

    resize();
    sync();

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    mqReduced?.addEventListener("change", onMotion);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      mqReduced?.removeEventListener("change", onMotion);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] h-full w-full"
    />
  );
}
