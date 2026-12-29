"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, LogOut, Mic, Search, UserRound } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { usePortalStore } from "@/stores/portal-store";
import { usePortalContext } from "./PortalContext";

export function PortalHeader() {
  const { auth, demoMode, basePath, openAssistant, openSearch } = usePortalContext();
  const [notifFilter, setNotifFilter] = useState<"all" | "unread">("all");
  const notifications = usePortalStore((s) => s.notifications);
  const family = usePortalStore((s) => s.family);
  const settings = usePortalStore((s) => s.settings);
  const markNotificationRead = usePortalStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = usePortalStore((s) => s.markAllNotificationsRead);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const displayName = demoMode
    ? settings.displayName.trim() || "Arjun"
    : auth.authenticated
      ? auth.user?.fullName?.split(" ")[0] || auth.user?.email.split("@")[0] || "Account"
      : settings.displayName.trim() || "Preview";

  return (
    <header className="sticky top-0 z-30 flex min-h-[68px] items-center justify-between gap-3 border-b border-[#D6A45F]/14 bg-[#081522]/82 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      {/* Mobile Brand */}
      <Link href={basePath} className="flex shrink-0 items-center gap-2 whitespace-nowrap lg:hidden">
        <SetuEmblemMark className="setu-brand-mark h-6 w-9 shrink-0 text-[#F4D69A]" />
        <span className="font-[family-name:var(--font-display)] text-lg tracking-[0.12em] text-[#F3E7D4]">
          SETU
        </span>
      </Link>

      {/* Global Search Bar (wide on lg+, compact button on sm/md tablet to avoid truncation) */}
      <button
        type="button"
        onClick={openSearch}
        aria-label="Search family, memories, documents"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D6A45F]/26 bg-[#0c1d30]/75 text-[#F4D69A] transition hover:border-[#F4D69A] lg:hidden"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={openSearch}
        className="hidden min-h-11 min-w-0 max-w-xl flex-1 items-center justify-between gap-3 rounded-full border border-[#D6A45F]/24 bg-[#0c1d30]/75 px-4 text-left text-sm text-[#F3E7D4]/64 transition hover:border-[#F4D69A]/55 hover:text-[#F3E7D4] lg:flex"
      >
        <span className="flex items-center gap-2.5 truncate">
          <Search className="h-4 w-4 shrink-0 text-[#F4D69A]/80" aria-hidden="true" />
          <span className="truncate">
            Search family, memories, docs — or ask Setu...
          </span>
        </span>
        <kbd className="hidden shrink-0 whitespace-nowrap rounded-md border border-[#D6A45F]/26 bg-[#081522]/85 px-2 py-0.5 text-[0.68rem] font-medium text-[#F4D69A]/90 lg:inline-block">
          Ctrl K
        </kbd>
      </button>

      {/* Right Status & Actions */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        {demoMode ? (
          <>
            <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-[#F4D69A]/48 bg-[#D6A45F]/16 px-2.5 py-1 text-[0.66rem] font-semibold tracking-[0.08em] text-[#F4D69A] uppercase sm:px-3 sm:text-[0.68rem]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F4D69A]" aria-hidden="true" />
              <span className="hidden sm:inline">SETU DEMO EXPERIENCE</span>
              <span className="sm:hidden">DEMO</span>
            </span>
            <Link
              href="/landing"
              aria-label="Exit Demo"
              className="inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-[#D6A45F]/28 bg-[#081522]/75 px-2.5 text-[0.7rem] font-medium text-[#F3E7D4]/85 transition hover:border-[#F4D69A] hover:text-[#FFF6DB] sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
              <span className="hidden md:inline">Exit Demo</span>
            </Link>
          </>
        ) : !auth.configured ? (
          <span
            title="Supabase Auth and backend APIs are not configured in this environment yet."
            className="hidden items-center gap-1.5 rounded-full border border-[#D6A45F]/32 bg-[#D6A45F]/10 px-3 py-1 text-[0.68rem] font-medium text-[#F4D69A] xl:inline-flex"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#F4D69A]" aria-hidden="true" />
            Local Preview · Auth pending
          </span>
        ) : null}

        {!demoMode && family?.isSamplePreview && (
          <span className="hidden shrink-0 whitespace-nowrap items-center rounded-full border border-[#C87958]/45 bg-[#C87958]/16 px-2.5 py-1 text-[0.68rem] font-medium text-[#F4D69A] sm:inline-flex">
            Sample data
          </span>
        )}

        <button
          type="button"
          onClick={() => openAssistant()}
          aria-label="Ask Setu"
          className="hidden"
        >
          <Mic className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Native Popover Notification Center */}
        <button
          type="button"
          popoverTarget="portal-notifications-popover"
          popoverTargetAction="toggle"
          aria-controls="portal-notifications-popover"
          aria-label={`Notifications (${unreadCount} unread)`}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D6A45F]/24 bg-[#10243A]/65 text-[#F3E7D4]/85 transition hover:border-[#F4D69A] hover:text-[#FFF6DB]"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-[#C87958]" />
          )}
        </button>

        <div id="portal-notifications-popover" popover="auto" className="portal-popover w-80 p-4">
          <div className="flex items-center justify-between border-b border-[#D6A45F]/18 pb-2.5">
            <h2 className="text-sm font-medium text-[#F3E7D4]">
              Activity ({unreadCount} unread)
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-[0.72rem] text-[#F4D69A] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark read
              </button>
            )}
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            {(["all", "unread"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setNotifFilter(tab)}
                className={`rounded-full border px-2.5 py-0.5 text-[0.66rem] capitalize transition ${
                  notifFilter === tab
                    ? "border-[#F4D69A] bg-[#D6A45F]/18 text-[#FFF6DB]"
                    : "border-[#D6A45F]/20 text-[#F3E7D4]/68"
                }`}
              >
                {tab}
              </button>
            ))}
            <Link
              href={`${basePath}/you`}
              className="ml-auto text-[0.66rem] text-[#F4D69A] hover:underline"
            >
              Preferences
            </Link>
          </div>
          {notifications.filter((n) => notifFilter === "all" || !n.read).length === 0 ? (
            <p className="py-6 text-center text-xs text-[#F3E7D4]/60">
              {notifFilter === "unread"
                ? "All caught up — no unread items."
                : "No notifications yet. Live push delivery awaits backend setup."}
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {notifications
                .filter((n) => notifFilter === "all" || !n.read)
                .slice(0, 8)
                .map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.href ? n.href.replace(/^\/app/, basePath) : basePath}
                    onClick={() => markNotificationRead(n.id)}
                    className={`block rounded-xl border px-3 py-2 text-xs transition ${
                      n.read
                        ? "border-transparent bg-[#081522]/40 text-[#F3E7D4]/64"
                        : "border-[#D6A45F]/24 bg-[#10243A]/75 text-[#F3E7D4]"
                    }`}
                  >
                    <p className="font-medium text-[#F4D69A]">{n.title}</p>
                    <p className="mt-0.5 leading-relaxed text-[#F3E7D4]/72">{n.detail}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Link
          href={`${basePath}/you`}
          aria-label={`Profile: ${displayName}`}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-full border border-[#D6A45F]/24 bg-[#10243A]/65 text-xs font-medium text-[#F3E7D4] transition hover:border-[#F4D69A] sm:h-auto sm:min-h-10 sm:w-auto sm:justify-start sm:py-1 sm:pr-3 sm:pl-1.5"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#F4D69A]/30 to-[#C87958]/25 text-[#F4D69A]">
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="hidden max-w-[110px] truncate sm:inline">{displayName}</span>
        </Link>
      </div>
    </header>
  );
}
