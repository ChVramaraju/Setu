"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeartHandshake, Home, Images, Mic, UserRound } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { usePortalStore } from "@/stores/portal-store";
import { usePortalContext } from "./PortalContext";

function isRouteActive(pathname: string, href: string, basePath: string): boolean {
  if (href === basePath) return pathname === basePath;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Strictly preserves the four approved primary destinations:
 * Home, Family, Memories, You — with a global Setu voice assistant entry.
 */
export function PortalNavigation() {
  const pathname = usePathname();
  const family = usePortalStore((s) => s.family);
  const receivedInvitesCount = usePortalStore((s) => (s.receivedInvitations ?? []).length);
  const { openAssistant, assistantState, demoMode, basePath } = usePortalContext();

  const primaryNav = [
    { href: basePath, label: "Home", icon: Home },
    { href: `${basePath}/family`, label: "Family", icon: HeartHandshake },
    { href: `${basePath}/memories`, label: "Memories", icon: Images },
    { href: `${basePath}/you`, label: "You", icon: UserRound },
  ] as const;

  return (
    <>
      {/* Desktop Left Sidebar Rail */}
      <aside className="relative hidden w-[252px] shrink-0 flex-col border-r border-[#D6A45F]/16 bg-[#06121e]/82 backdrop-blur-xl lg:sticky lg:top-0 lg:flex lg:h-[100svh] lg:self-start lg:overflow-y-auto">
        <div className="relative z-10 flex flex-1 flex-col px-4 py-6">
          <Link href={basePath} className="group flex flex-col items-start px-2">
            <div className="flex items-center gap-2.5">
              <SetuEmblemMark className="setu-brand-mark h-7 w-10 text-[#F4D69A]" />
              <span className="font-[family-name:var(--font-display)] text-2xl font-medium tracking-[0.14em] text-[#F3E7D4]">
                SETU
              </span>
            </div>
            <span className="mt-1 text-[0.7rem] tracking-[0.08em] text-[#F3E7D4]/58">
              {demoMode ? "Demo Workspace · Local only" : "The Family Companion"}
            </span>
          </Link>

          <div className="mt-5 rounded-xl border border-[#D6A45F]/18 bg-[#10243A]/45 px-3 py-2.5">
            <p className="text-[0.65rem] font-medium tracking-[0.14em] text-[#F4D69A]/85 uppercase">
              Active Circle
            </p>
            <p className="mt-0.5 truncate text-xs font-medium text-[#F3E7D4]">
              {family ? family.name : "No family yet"}
            </p>
          </div>

          <nav aria-label="Primary" className="mt-6 flex flex-col gap-1.5">
            {primaryNav.map((item) => {
              const active = isRouteActive(pathname, item.href, basePath);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="portal-nav-link flex min-h-12 items-center gap-3 rounded-xl border border-transparent px-3.5 text-sm font-medium text-[#F3E7D4]/76 transition hover:border-[#D6A45F]/24 hover:bg-[#10243A]/55 hover:text-[#FFF6DB]"
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${active ? "text-[#F4D69A]" : "text-[#F3E7D4]/64"}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {item.label === "Family" && receivedInvitesCount > 0 && (
                    <span
                      aria-label={`${receivedInvitesCount} pending family invitation${receivedInvitesCount === 1 ? "" : "s"}`}
                      className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-[#F4D69A] px-1.5 py-0.5 text-[0.65rem] font-semibold text-[#081522]"
                    >
                      {receivedInvitesCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => openAssistant()}
            className="landing-cta-gold mt-6 min-h-11 w-full justify-center gap-2 px-4 text-xs uppercase tracking-[0.1em]"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            <span>{assistantState === "listening" ? "Listening..." : "Talk to Setu"}</span>
          </button>
        </div>

        {/* Quiet sunset vignette matching Reference A */}
        <div className="relative mt-auto h-44 w-full overflow-hidden">
          <Image
            src="/images/landing/sunset-family-cta-v2.jpg"
            alt=""
            fill
            sizes="252px"
            className="portal-rail-vignette object-cover object-center opacity-72"
          />
          <div aria-hidden="true" className="portal-rail-scrim absolute inset-0" />
          <div className="absolute inset-x-0 bottom-4 px-5 text-center">
            <p className="font-[family-name:var(--font-display)] text-lg leading-snug italic text-[#F3E7D4]">
              Closer, across
              <br />
              <span className="text-[#F4D69A]">every generation.</span>
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Bottom Navigation Bar (4 Destinations + Global Assistant) */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[#D6A45F]/24 bg-[#06121e]/94 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
      >
        {primaryNav.slice(0, 2).map((item) => {
          const active = isRouteActive(pathname, item.href, basePath);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-12 min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[0.68rem] font-medium transition ${
                active ? "text-[#F4D69A]" : "text-[#F3E7D4]/68"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
              {item.label === "Family" && receivedInvitesCount > 0 && (
                <span
                  aria-label={`${receivedInvitesCount} pending invitation${receivedInvitesCount === 1 ? "" : "s"}`}
                  className="absolute top-1 right-2 h-2 w-2 rounded-full bg-[#F4D69A]"
                />
              )}
              {active && <span className="h-0.5 w-4 rounded-full bg-[#F4D69A]" aria-hidden="true" />}
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => openAssistant()}
          aria-label="Talk to Setu live voice assistant"
          className="flex h-13 w-13 -translate-y-2.5 items-center justify-center rounded-full border border-[#FFF3D1]/65 bg-gradient-to-br from-[#F4D69A] via-[#D6A45F] to-[#C87958] text-[#081522] shadow-[0_8px_28px_rgb(214_164_95_/_44%)] transition active:scale-95"
        >
          <Mic className="h-6 w-6" aria-hidden="true" />
        </button>

        {primaryNav.slice(2).map((item) => {
          const active = isRouteActive(pathname, item.href, basePath);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-12 min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[0.68rem] font-medium transition ${
                active ? "text-[#F4D69A]" : "text-[#F3E7D4]/68"
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
              {item.label === "Family" && receivedInvitesCount > 0 && (
                <span
                  aria-label={`${receivedInvitesCount} pending invitation${receivedInvitesCount === 1 ? "" : "s"}`}
                  className="absolute top-1 right-2 h-2 w-2 rounded-full bg-[#F4D69A]"
                />
              )}
              {active && <span className="h-0.5 w-4 rounded-full bg-[#F4D69A]" aria-hidden="true" />}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
