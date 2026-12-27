"use client";

import { useEffect, useRef } from "react";

interface DustParticle {
  x: number;
  y: number;
  r: number;
  alpha: number;
  depth: number;
  vx: number;
  vy: number;
  phase: number;
  freq: number;
  hue: "gold" | "ivory" | "amber" | "cool";
  glint: boolean;
}

const COLOR_MAP: Record<DustParticle["hue"], string> = {
  gold: "214, 164, 95",
  ivory: "243, 231, 212",
  amber: "200, 121, 88",
  cool: "186, 214, 245",
};

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Rich, single reusable 2D Canvas atmospheric backdrop spanning `/landing`.
 *
 * Enhanced cinematic presence while remaining refined & editorial:
 *   - Multi-depth golden stardust (~2× richer density), soft bokeh & twinkling star glints
 *   - Layered flowing additive golden light-wave ribbons with traveling shimmer pulses
 *   - Moving cosmic-blue, champagne-gold & copper-amber light blooms modulated softly by scroll
 *   - Caps DPR ≤ 1.5, reduces particle count on mobile, pauses when tab is hidden,
 *     and renders a serene static frame under `prefers-reduced-motion`.
 */
export function LandingAtmosphere() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mqReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let reducedMotion = mqReduced?.matches ?? false;
    let rafId = 0;
    let isDisposed = false;
    let lastTime = performance.now();
    let smoothScroll = window.scrollY;
    let width = 0;
    let height = 0;
    let particles: DustParticle[] = [];

    const buildParticles = (w: number, h: number) => {
      const rand = seededRandom(20261226);
      const isDesktop = w >= 1024;
      const isTablet = w >= 640 && w < 1024;
      const dustCount = isDesktop ? 168 : isTablet ? 108 : 64;
      const bokehCount = isDesktop ? 22 : isTablet ? 14 : 8;
      const glintCount = isDesktop ? 18 : isTablet ? 10 : 6;
      const next: DustParticle[] = [];

      for (let i = 0; i < dustCount; i++) {
        const depth = 0.25 + rand() * 0.75;
        const pick = rand();
        const hue: DustParticle["hue"] =
          pick < 0.58 ? "gold" : pick < 0.78 ? "ivory" : pick < 0.9 ? "amber" : "cool";
        next.push({
          x: rand() * w,
          y: rand() * h,
          r: (0.75 + rand() * 1.65) * (0.7 + depth * 0.6),
          alpha: 0.28 + rand() * 0.56 * depth,
          depth,
          vx: (rand() - 0.5) * (10 + depth * 12),
          vy: -(5 + rand() * 12) * depth,
          phase: rand() * Math.PI * 2,
          freq: 0.45 + rand() * 0.85,
          hue,
          glint: false,
        });
      }

      for (let i = 0; i < glintCount; i++) {
        const depth = 0.75 + rand() * 0.25;
        next.push({
          x: rand() * w,
          y: rand() * h,
          r: 1.9 + rand() * 1.1,
          alpha: (isDesktop ? 0.56 : 0.42) + rand() * (isDesktop ? 0.32 : 0.24),
          depth,
          vx: (rand() - 0.5) * 6,
          vy: -(3.5 + rand() * 6),
          phase: rand() * Math.PI * 2,
          freq: 0.65 + rand() * 0.75,
          hue: rand() < 0.65 ? "ivory" : "gold",
          glint: true,
        });
      }

      for (let i = 0; i < bokehCount; i++) {
        const depth = 0.35 + rand() * 0.65;
        next.push({
          x: rand() * w,
          y: rand() * h,
          r: 18 + rand() * 36,
          alpha: 0.048 + rand() * 0.052,
          depth,
          vx: (rand() - 0.5) * 6.5,
          vy: -(2.2 + rand() * 4.5),
          phase: rand() * Math.PI * 2,
          freq: 0.24 + rand() * 0.32,
          hue: rand() < 0.62 ? "gold" : rand() < 0.85 ? "amber" : "cool",
          glint: false,
        });
      }

      particles = next;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildParticles(width, height);
    };

    const drawFlowingRibbon = (
      t: number,
      scrollNorm: number,
      yBase: number,
      amp: number,
      freq: number,
      speed: number,
      opacity: number,
      colorRgb: string,
      pulsePhase: number,
    ) => {
      const steps = 40;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * width;
        const wave =
          Math.sin(u * Math.PI * freq + t * speed + scrollNorm * 2.1) * amp +
          Math.cos(u * Math.PI * (freq * 0.58) - t * speed * 0.65) * (amp * 0.38);
        pts.push([x, yBase + wave]);
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Soft wide outer atmospheric ribbon glow
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
        else ctx.lineTo(pts[i][0], pts[i][1]);
      }
      const glowGrad = ctx.createLinearGradient(0, yBase, width, yBase);
      glowGrad.addColorStop(0, `rgba(${colorRgb}, 0)`);
      glowGrad.addColorStop(0.2, `rgba(${colorRgb}, ${opacity * 0.42})`);
      glowGrad.addColorStop(0.5, `rgba(${colorRgb}, ${opacity * 0.68})`);
      glowGrad.addColorStop(0.8, `rgba(${colorRgb}, ${opacity * 0.42})`);
      glowGrad.addColorStop(1, `rgba(${colorRgb}, 0)`);
      ctx.strokeStyle = glowGrad;
      ctx.lineWidth = 6.5;
      ctx.stroke();

      // Crisp inner silk filament
      const coreGrad = ctx.createLinearGradient(0, yBase, width, yBase);
      coreGrad.addColorStop(0, `rgba(244, 214, 154, 0)`);
      coreGrad.addColorStop(0.22, `rgba(${colorRgb}, ${opacity * 0.95})`);
      coreGrad.addColorStop(0.52, `rgba(255, 246, 219, ${opacity * 1.25})`);
      coreGrad.addColorStop(0.82, `rgba(${colorRgb}, ${opacity * 0.85})`);
      coreGrad.addColorStop(1, `rgba(244, 214, 154, 0)`);
      ctx.strokeStyle = coreGrad;
      ctx.lineWidth = 1.35;
      ctx.stroke();

      // Traveling luminous pulse comet along the ribbon
      if (!reducedMotion) {
        const pulseU = ((t * 0.085 + pulsePhase) % 1.25) - 0.125;
        if (pulseU > 0.02 && pulseU < 0.98) {
          const idx = Math.min(steps - 1, Math.max(0, Math.floor(pulseU * steps)));
          const [px, py] = pts[idx];
          const pAlpha = Math.sin(Math.PI * pulseU) * Math.min(1, opacity * 3.4);
          const pg = ctx.createRadialGradient(px, py, 0, px, py, 44);
          pg.addColorStop(0, `rgba(255, 246, 219, ${pAlpha * 0.7})`);
          pg.addColorStop(0.35, `rgba(${colorRgb}, ${pAlpha * 0.34})`);
          pg.addColorStop(1, `rgba(${colorRgb}, 0)`);
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(px, py, 44, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    const renderFrame = (now: number, dt: number) => {
      const t = now * 0.001;
      smoothScroll += (window.scrollY - smoothScroll) * Math.min(1, dt * 6.5);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - height);
      const scrollNorm = Math.min(1, Math.max(0, smoothScroll / maxScroll));

      // Section-responsive warmth curve (stronger in Hero, StoryWorld, Final CTA; calmer in Trust)
      const heroWarm = Math.max(0, 1 - scrollNorm * 5.2);
      const storyWarm = Math.exp(-Math.pow((scrollNorm - 0.45) / 0.14, 2));
      const ctaWarm = Math.max(0, (scrollNorm - 0.76) / 0.24);
      const goldBoost = 1 + heroWarm * 0.35 + storyWarm * 0.38 + ctaWarm * 0.48;

      ctx.clearRect(0, 0, width, height);

      // Bloom 1: Deep Cosmic Ocean Blue wash moving softly across the viewport
      const glowAX = width * (0.20 + 0.18 * Math.sin(scrollNorm * Math.PI * 2.2 + t * 0.06));
      const glowAY = height * (0.26 + 0.16 * Math.cos(t * 0.09 + scrollNorm * 3.4));
      const radA = ctx.createRadialGradient(glowAX, glowAY, 0, glowAX, glowAY, width * 0.52);
      radA.addColorStop(0, "rgba(28, 52, 75, 0.44)");
      radA.addColorStop(0.5, "rgba(16, 36, 58, 0.22)");
      radA.addColorStop(1, "rgba(8, 21, 34, 0)");
      ctx.fillStyle = radA;
      ctx.fillRect(0, 0, width, height);

      // Bloom 2: Warm Champagne-Gold moving atmosphere
      const glowBX = width * (0.76 - 0.26 * Math.sin(scrollNorm * Math.PI * 2.0 + t * 0.05));
      const glowBY = height * (0.58 - 0.18 * Math.cos(scrollNorm * Math.PI * 2.3 + t * 0.07));
      const radB = ctx.createRadialGradient(glowBX, glowBY, 0, glowBX, glowBY, width * 0.44);
      radB.addColorStop(0, `rgba(214, 164, 95, ${Math.min(0.22, 0.13 * goldBoost)})`);
      radB.addColorStop(0.45, `rgba(200, 121, 88, ${Math.min(0.12, 0.068 * goldBoost)})`);
      radB.addColorStop(1, "rgba(8, 21, 34, 0)");
      ctx.fillStyle = radB;
      ctx.fillRect(0, 0, width, height);

      // Bloom 3: Subtle warm lower-center glow intensifying toward StoryWorld & Final CTA
      const glowCX = width * (0.48 + 0.18 * Math.cos(t * 0.07));
      const glowCY = height * (0.82 - 0.14 * Math.sin(scrollNorm * Math.PI * 1.6));
      const radC = ctx.createRadialGradient(glowCX, glowCY, 0, glowCX, glowCY, width * 0.40);
      radC.addColorStop(0, `rgba(244, 214, 154, ${Math.min(0.14, 0.065 * goldBoost)})`);
      radC.addColorStop(0.6, "rgba(28, 52, 75, 0.14)");
      radC.addColorStop(1, "rgba(8, 21, 34, 0)");
      ctx.fillStyle = radC;
      ctx.fillRect(0, 0, width, height);

      // Flowing additive golden silk ribbons linking the landing sections
      const ribbonCount = width < 640 ? 2 : width < 1024 ? 3 : 4;
      drawFlowingRibbon(t, scrollNorm, height * 0.24, 38, 1.85, 0.19, 0.135, "214, 164, 95", 0.12);
      drawFlowingRibbon(t, scrollNorm, height * 0.72, 46, 1.55, -0.15, 0.125, "244, 214, 154", 0.56);
      if (ribbonCount >= 3) {
        drawFlowingRibbon(t, scrollNorm, height * 0.48, 30, 2.25, 0.12, 0.09, "200, 121, 88", 0.34);
      }
      if (ribbonCount === 4) {
        drawFlowingRibbon(t, scrollNorm, height * 0.88, 24, 2.05, -0.11, 0.085, "214, 164, 95", 0.78);
      }

      // Multi-depth drifting golden particles, bokeh orbs, and foreground cross-glints
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reducedMotion) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y < -56) {
            p.y = height + 56;
            p.x = (p.x + width * 0.37) % width;
          }
          if (p.x < -56) p.x = width + 56;
          if (p.x > width + 56) p.x = -56;
        }

        const parallaxY =
          (((p.y - smoothScroll * p.depth * 0.18) % (height + 112)) + (height + 112)) %
            (height + 112) -
          56;
        const twinkle = reducedMotion ? 0.88 : 0.62 + 0.38 * Math.sin(t * p.freq + p.phase);
        const alpha = p.alpha * twinkle;
        const rgb = COLOR_MAP[p.hue];

        if (p.r > 10) {
          const g = ctx.createRadialGradient(p.x, parallaxY, 0, p.x, parallaxY, p.r);
          g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
          g.addColorStop(0.42, `rgba(${rgb}, ${alpha * 0.44})`);
          g.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, parallaxY, p.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.glint) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const hg = ctx.createRadialGradient(p.x, parallaxY, 0, p.x, parallaxY, p.r * 5.2);
          hg.addColorStop(0, `rgba(255, 246, 219, ${alpha * 0.78})`);
          hg.addColorStop(0.32, `rgba(244, 214, 154, ${alpha * 0.36})`);
          hg.addColorStop(1, "rgba(214, 164, 95, 0)");
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(p.x, parallaxY, p.r * 5.2, 0, Math.PI * 2);
          ctx.fill();

          // Delicate 4-point star glint arms on foreground highlights
          const arm = p.r * (2.6 + twinkle * 2.2);
          ctx.strokeStyle = `rgba(255, 246, 219, ${alpha * 0.62})`;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(p.x - arm, parallaxY);
          ctx.lineTo(p.x + arm, parallaxY);
          ctx.moveTo(p.x, parallaxY - arm);
          ctx.lineTo(p.x, parallaxY + arm);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, parallaxY, p.r, 0, Math.PI * 2);
          ctx.fill();

          if (p.r > 1.5 && p.depth > 0.68) {
            const hg = ctx.createRadialGradient(p.x, parallaxY, 0, p.x, parallaxY, p.r * 4.0);
            hg.addColorStop(0, `rgba(244, 214, 154, ${alpha * 0.42})`);
            hg.addColorStop(1, "rgba(244, 214, 154, 0)");
            ctx.fillStyle = hg;
            ctx.beginPath();
            ctx.arc(p.x, parallaxY, p.r * 4.0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    const tick = (now: number) => {
      if (isDisposed || reducedMotion || document.hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      renderFrame(now, dt);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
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

    const onVisibility = () => {
      if (document.hidden) window.cancelAnimationFrame(rafId);
      else startLoop();
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      startLoop();
    };

    resize();
    startLoop();

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    mqReduced?.addEventListener("change", onMotionChange);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      mqReduced?.removeEventListener("change", onMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
