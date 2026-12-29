"use client";

import { useEffect, useMemo, useRef } from "react";
import { usePathname } from "next/navigation";

interface Particle {
  x: number;
  y: number;
  r: number;
  depth: 0 | 1 | 2;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  hue: "gold" | "ivory" | "amber";
}

interface LightRibbon {
  yBase: number;
  amp: number;
  freq: number;
  speed: number;
  phase: number;
  opacity: number;
  headSpeed: number;
}

interface WorkspaceMood {
  key: string;
  particleDensity: number;
  connectParticles: boolean;
  showRibbons: boolean;
  bloomTop: string;
  bloomBottom: string;
  baseBg: string;
}

function getWorkspaceMood(pathname: string): WorkspaceMood {
  if (pathname.includes("/storyworld")) {
    return {
      key: "storyworld",
      particleDensity: 1.25,
      connectParticles: true,
      showRibbons: true,
      bloomTop: "rgb(244 214 154 / 15%)",
      bloomBottom: "rgb(200 121 88 / 12%)",
      baseBg: "radial-gradient(ellipse 92% 84% at 50% 42%, #132840 0%, #081522 62%, #040a12 100%)",
    };
  }
  if (pathname.includes("/family")) {
    return {
      key: "family",
      particleDensity: 1.15,
      connectParticles: true,
      showRibbons: true,
      bloomTop: "rgb(214 164 95 / 14%)",
      bloomBottom: "rgb(244 214 154 / 9%)",
      baseBg: "radial-gradient(ellipse 92% 84% at 50% 44%, #11263d 0%, #081522 64%, #040a12 100%)",
    };
  }
  if (pathname.includes("/memories")) {
    return {
      key: "memories",
      particleDensity: 1.1,
      connectParticles: false,
      showRibbons: true,
      bloomTop: "rgb(200 121 88 / 12%)",
      bloomBottom: "rgb(244 214 154 / 10%)",
      baseBg: "radial-gradient(ellipse 92% 84% at 50% 44%, #12263c 0%, #081522 64%, #040a12 100%)",
    };
  }
  if (pathname.includes("/safety")) {
    return {
      key: "safety",
      particleDensity: 0.45,
      connectParticles: false,
      showRibbons: false,
      bloomTop: "rgb(28 52 75 / 26%)",
      bloomBottom: "rgb(214 164 95 / 6%)",
      baseBg: "radial-gradient(ellipse 90% 80% at 50% 38%, #0e2034 0%, #081522 64%, #040a12 100%)",
    };
  }
  if (pathname.includes("/documents")) {
    return {
      key: "documents",
      particleDensity: 0.42,
      connectParticles: false,
      showRibbons: false,
      bloomTop: "rgb(28 52 75 / 24%)",
      bloomBottom: "rgb(214 164 95 / 5%)",
      baseBg: "radial-gradient(ellipse 90% 80% at 50% 40%, #0f2237 0%, #081522 64%, #040a12 100%)",
    };
  }
  if (pathname.includes("/care")) {
    return {
      key: "care",
      particleDensity: 0.72,
      connectParticles: false,
      showRibbons: true,
      bloomTop: "rgb(214 164 95 / 11%)",
      bloomBottom: "rgb(200 121 88 / 7%)",
      baseBg: "radial-gradient(ellipse 90% 80% at 50% 44%, #10243a 0%, #081522 64%, #040a12 100%)",
    };
  }
  if (pathname.includes("/you")) {
    return {
      key: "you",
      particleDensity: 0.35,
      connectParticles: false,
      showRibbons: false,
      bloomTop: "rgb(214 164 95 / 8%)",
      bloomBottom: "rgb(28 52 75 / 18%)",
      baseBg: "radial-gradient(ellipse 90% 80% at 50% 40%, #0e2135 0%, #081522 64%, #040a12 100%)",
    };
  }
  // Home & default
  return {
    key: "home",
    particleDensity: 1.0,
    connectParticles: true,
    showRibbons: true,
    bloomTop: "rgb(214 164 95 / 14%)",
    bloomBottom: "rgb(200 121 88 / 10%)",
    baseBg: "radial-gradient(ellipse 92% 84% at 50% 42%, #11263d 0%, #081522 64%, #040a12 100%)",
  };
}

/**
 * 5-Layer Living Cinematic Atmosphere for the Setu portal:
 * 1. Workspace-adaptive deep Midnight-Navy & Champagne-Gold volumetric blooms
 * 2. Multi-depth golden dust starfield with organic upward/horizontal drift & bokeh
 * 3. Subtle constellation filaments connecting nearby mid-layer particles
 * 4. Flowing curved golden light ribbons with traveling luminous head points
 * 5. Restrained interactive cursor ambient glow (desktop pointer only)
 * Respects `prefers-reduced-motion` and adaptive mobile budgets.
 */
export function PortalAtmosphere({ assistantRipple = false }: { assistantRipple?: boolean }) {
  const pathname = usePathname() || "/app";
  const mood = useMemo(() => getWorkspaceMood(pathname), [pathname]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -999,
    y: -999,
    active: false,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const isTouch =
      typeof window !== "undefined" &&
      window.matchMedia?.("(pointer: coarse)").matches;

    let rafId: number | null = null;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const baseCount = width < 768 ? 28 : 68;
    const count = Math.max(18, Math.round(baseCount * mood.particleDensity));
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const depth = (idx % 11 === 0 ? 2 : idx % 3 === 0 ? 1 : 0) as 0 | 1 | 2;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: depth === 2 ? 2.5 + Math.random() * 1.4 : depth === 1 ? 1.35 + Math.random() * 0.55 : 0.75 + Math.random() * 0.45,
        depth,
        vx: (Math.random() - 0.5) * (depth === 2 ? 0.14 : depth === 1 ? 0.12 : 0.06),
        vy: -(0.03 + Math.random() * (depth === 2 ? 0.12 : 0.075)),
        alpha: depth === 2 ? 0.24 + Math.random() * 0.24 : depth === 1 ? 0.26 + Math.random() * 0.36 : 0.16 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2,
        hue: idx % 5 === 0 ? "amber" : idx % 3 === 0 ? "ivory" : "gold",
      };
    });

    const ribbons: LightRibbon[] = mood.showRibbons
      ? [
          { yBase: 0.24, amp: 36, freq: 0.0021, speed: 0.00018, phase: 0.4, opacity: 0.11, headSpeed: 0.000045 },
          { yBase: 0.68, amp: 44, freq: 0.0017, speed: -0.00014, phase: 2.1, opacity: 0.095, headSpeed: 0.000038 },
          ...(width >= 1024
            ? [{ yBase: 0.46, amp: 28, freq: 0.0026, speed: 0.00011, phase: 4.3, opacity: 0.065, headSpeed: 0.00003 }]
            : []),
        ]
      : [];

    const rgbFor = (hue: Particle["hue"]) => {
      if (hue === "amber") return "200, 121, 88";
      if (hue === "ivory") return "243, 231, 212";
      return "244, 214, 154";
    };

    const drawRibbon = (ribbon: LightRibbon, t: number) => {
      const steps = 42;
      const baseY = height * ribbon.yBase;
      const headProgress = ((t * ribbon.headSpeed + ribbon.phase) % 1 + 1) % 1;

      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const u = i / steps;
        const px = u * (width + 80) - 40;
        const py =
          baseY +
          Math.sin(px * ribbon.freq + t * ribbon.speed + ribbon.phase) * ribbon.amp +
          Math.cos(px * ribbon.freq * 0.6 - t * ribbon.speed * 0.7) * (ribbon.amp * 0.35);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }

      const grad = ctx.createLinearGradient(0, baseY - 30, width, baseY + 30);
      grad.addColorStop(0, "rgba(214, 164, 95, 0)");
      grad.addColorStop(0.28, `rgba(214, 164, 95, ${ribbon.opacity})`);
      grad.addColorStop(0.55, `rgba(244, 214, 154, ${ribbon.opacity * 1.45})`);
      grad.addColorStop(0.8, `rgba(200, 121, 88, ${ribbon.opacity * 0.85})`);
      grad.addColorStop(1, "rgba(214, 164, 95, 0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      // Traveling soft light mote riding the ribbon
      if (!prefersReduced) {
        const hx = headProgress * (width + 80) - 40;
        const hy =
          baseY +
          Math.sin(hx * ribbon.freq + t * ribbon.speed + ribbon.phase) * ribbon.amp +
          Math.cos(hx * ribbon.freq * 0.6 - t * ribbon.speed * 0.7) * (ribbon.amp * 0.35);
        const halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, 18);
        halo.addColorStop(0, "rgba(255, 246, 219, 0.58)");
        halo.addColorStop(0.4, "rgba(244, 214, 154, 0.16)");
        halo.addColorStop(1, "rgba(244, 214, 154, 0)");
        ctx.beginPath();
        ctx.arc(hx, hy, 18, 0, Math.PI * 2);
        ctx.fillStyle = halo;
        ctx.fill();
      }
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);

      // Layer 3: Organic golden light ribbons
      for (const ribbon of ribbons) {
        drawRibbon(ribbon, time);
      }

      // Layer 4: Subtle desktop cursor ambient glow
      if (!prefersReduced && !isTouch && pointerRef.current.active) {
        const { x, y } = pointerRef.current;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 180);
        glow.addColorStop(0, "rgba(244, 214, 154, 0.065)");
        glow.addColorStop(0.55, "rgba(214, 164, 95, 0.025)");
        glow.addColorStop(1, "rgba(214, 164, 95, 0)");
        ctx.beginPath();
        ctx.arc(x, y, 180, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.fill();
      }

      // Layer 2: Multi-depth particles + occasional family-connection filaments
      const midParticles: Particle[] = [];
      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx + Math.sin(time * 0.00035 + p.phase) * 0.04;
          p.y += p.vy;
          if (p.y < -18) p.y = height + 18;
          if (p.x < -18) p.x = width + 18;
          if (p.x > width + 18) p.x = -18;
        }
        const twinkle = prefersReduced
          ? 0.9
          : 0.65 + 0.35 * Math.sin(time * 0.0011 + p.phase);
        const finalAlpha = p.alpha * twinkle;

        if (p.depth === 2) {
          const bokeh = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.4);
          bokeh.addColorStop(0, `rgba(${rgbFor(p.hue)}, ${finalAlpha})`);
          bokeh.addColorStop(0.45, `rgba(${rgbFor(p.hue)}, ${finalAlpha * 0.32})`);
          bokeh.addColorStop(1, `rgba(${rgbFor(p.hue)}, 0)`);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 3.4, 0, Math.PI * 2);
          ctx.fillStyle = bokeh;
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgbFor(p.hue)}, ${finalAlpha})`;
          ctx.fill();
          if (p.depth === 1) midParticles.push(p);
        }
      }

      // Subtle relationship filaments between nearby mid-depth specks
      if (mood.connectParticles && width >= 768) {
        const maxDist = 112;
        for (let i = 0; i < midParticles.length; i += 1) {
          for (let j = i + 1; j < midParticles.length; j += 1) {
            const a = midParticles[i];
            const b = midParticles[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < maxDist * maxDist) {
              const strength = (1 - Math.sqrt(distSq) / maxDist) * 0.14;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.strokeStyle = `rgba(214, 164, 95, ${strength})`;
              ctx.lineWidth = 0.7;
              ctx.stroke();
            }
          }
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw(0);

    const onPointerMove = (ev: PointerEvent) => {
      if (isTouch) return;
      pointerRef.current = { x: ev.clientX, y: ev.clientY, active: true };
    };
    const onPointerLeave = () => {
      pointerRef.current.active = false;
    };

    window.addEventListener("resize", resize, { passive: true });
    if (!isTouch && !prefersReduced) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.addEventListener("mouseleave", onPointerLeave);
    }

    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", onPointerLeave);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [mood]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Layer 1: Adaptive atmospheric base + drifting volumetric radial blooms */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{ background: mood.baseBg }}
      />
      <div
        className="portal-ambient-bloom absolute -top-[18%] right-[6%] h-[56vw] max-h-[680px] w-[56vw] max-w-[680px] rounded-full blur-3xl"
        style={{ background: `radial-gradient(circle, ${mood.bloomTop} 0%, transparent 70%)` }}
      />
      <div
        className="portal-ambient-bloom-delayed absolute -bottom-[22%] -left-[8%] h-[52vw] max-h-[620px] w-[52vw] max-w-[620px] rounded-full blur-3xl"
        style={{ background: `radial-gradient(circle, ${mood.bloomBottom} 0%, transparent 72%)` }}
      />
      <div className="landing-starfield absolute inset-0 opacity-32" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle golden ripple when Setu voice assistant activates */}
      {assistantRipple && (
        <span
          className="portal-assistant-ripple absolute top-1/2 left-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#F4D69A]/45"
        />
      )}
    </div>
  );
}
