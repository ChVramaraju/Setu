"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  FileText,
  Gamepad2,
  Mic,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { SetuAvatar } from "@/components/assistant/SetuAvatar";
import { VoiceWaveform } from "@/components/assistant/VoiceWaveform";
import { usePortalContext } from "@/components/portal/PortalContext";
import {
  playSetuBriefingAudio,
  type BriefingAudioHandle,
} from "@/lib/assistant/briefing-audio";
import { buildPreCallBriefing } from "@/lib/portal/heuristics";
import { getTimeGreeting } from "@/lib/portal/languages";
import { usePortalStore } from "@/stores/portal-store";

const EXPLORE_TILES = [
  {
    title: "StoryWorld",
    description: "Turn family stories into preserved, shareable storybooks.",
    subPath: "/storyworld",
    icon: BookOpen,
    image: "/images/features/storyworld.jpg",
    imageAlt: "Grandmother reading a glowing family storybook with her grandson",
    objectPos: "object-top",
    spanClass: "sm:col-span-1 lg:col-span-2 min-h-[296px]",
  },
  {
    title: "Scam Shield",
    description: "Check suspicious messages and links before trusting them.",
    subPath: "/safety",
    icon: ShieldCheck,
    image: "/images/features/scam-shield.jpg",
    imageAlt: "Luminous champagne-gold glass shield hovering above a message slip",
    objectPos: "object-center",
    spanClass: "sm:col-span-1 lg:col-span-2 min-h-[296px]",
  },
  {
    title: "Documents",
    description: "Review bills, insurance and records in simpler language.",
    subPath: "/documents",
    icon: FileText,
    image: "/images/features/documents.jpg",
    imageAlt: "Neatly layered ivory sheets and cosmic-navy document folders",
    objectPos: "object-center",
    spanClass: "sm:col-span-1 lg:col-span-2 min-h-[296px]",
  },
  {
    title: "Reminders & Care",
    description: "Appointments, medicines and promises in one calm place.",
    subPath: "/care",
    icon: CalendarDays,
    image: "/images/features/care.jpg",
    imageAlt: "Father and daughter sharing evening tea beside a calm notebook",
    objectPos: "object-[50%_22%]",
    spanClass: "sm:col-span-1 lg:col-span-3 min-h-[248px]",
  },
  {
    title: "Family Fun",
    description: "Multilingual quizzes and warm prompts for every age.",
    subPath: "/fun",
    icon: Gamepad2,
    image: "/images/features/family-fun.jpg",
    imageAlt: "Multigenerational family laughing together over a wooden board game",
    objectPos: "object-[50%_28%]",
    spanClass: "sm:col-span-2 lg:col-span-3 min-h-[248px]",
  },
] as const;

const COMPANION_PROMPTS = [
  { label: "Brief me before calling home", prompt: "Setu, what should I know before calling home?" },
  { label: "Tell me about our stories", prompt: "Tell me about our StoryWorld tales" },
  { label: "Is this bank message safe?", prompt: "Your bank account will be blocked today. Share your OTP immediately." },
  { label: "What are this week's reminders?", prompt: "What are my pending reminders?" },
];

export function HomeWorkspace() {
  const { auth, demoMode, basePath, openAssistant, assistantState, assistantLevel } = usePortalContext();
  const hydrated = usePortalStore((s) => s.hydrated);
  const remoteSyncActive = usePortalStore((s) => s.remoteSyncActive);
  const family = usePortalStore((s) => s.family);
  const members = usePortalStore((s) => s.members);
  const invitations = usePortalStore((s) => s.invitations);
  const messages = usePortalStore((s) => s.messages);
  const commitments = usePortalStore((s) => s.commitments);
  const events = usePortalStore((s) => s.events);
  const memories = usePortalStore((s) => s.memories);
  const stories = usePortalStore((s) => s.stories);
  const scamChecks = usePortalStore((s) => s.scamChecks);
  const documents = usePortalStore((s) => s.documents);
  const notifications = usePortalStore((s) => s.notifications);
  const conversation = usePortalStore((s) => s.conversation);
  const settings = usePortalStore((s) => s.settings);
  const toggleCommitmentStatus = usePortalStore((s) => s.toggleCommitmentStatus);
  const loadSampleFamilyPreview = usePortalStore((s) => s.loadSampleFamilyPreview);

  const [isSpeakingBriefing, setIsSpeakingBriefing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const briefingAudioRef = useRef<BriefingAudioHandle | null>(null);

  useEffect(() => () => briefingAudioRef.current?.stop(), []);

  const snapshot = useMemo(
    () => ({
      family,
      members,
      invitations,
      messages,
      commitments,
      events,
      memories,
      stories,
      scamChecks,
      documents,
      notifications,
      conversation,
      settings,
    }),
    [
      family,
      members,
      invitations,
      messages,
      commitments,
      events,
      memories,
      stories,
      scamChecks,
      documents,
      notifications,
      conversation,
      settings,
    ],
  );

  const briefing = useMemo(() => {
    void refreshTick;
    return buildPreCallBriefing(snapshot);
  }, [snapshot, refreshTick]);

  const greeting = getTimeGreeting();
  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "short",
      }).format(new Date());
    } catch {
      return "";
    }
  }, []);
  const rawName = settings.displayName.trim() || auth.user?.fullName?.split(" ")[0] || "";
  const displayName = rawName.toLowerCase() === "you" ? "" : rawName;

  const isEmpty =
    !family &&
    members.length === 0 &&
    commitments.length === 0 &&
    events.length === 0 &&
    stories.length === 0;

  const featuredStory = stories[0] ?? null;

  const handlePlayBriefingAloud = () => {
    if (isSpeakingBriefing) {
      briefingAudioRef.current?.stop();
      briefingAudioRef.current = null;
      setIsSpeakingBriefing(false);
      return;
    }
    const text =
      briefing.length > 0
        ? `Before you call home: ${briefing
            .slice(0, 4)
            .map((b) => b.title)
            .join(". ")}.`
        : "Your Pre-Call Briefing is currently empty. Add a family reminder or voice note anytime.";
    setIsSpeakingBriefing(true);
    briefingAudioRef.current = playSetuBriefingAudio(text, {
      locale: settings.preferredLanguage,
      useServerTts: !demoMode && remoteSyncActive,
      onDone: () => {
        briefingAudioRef.current = null;
        setIsSpeakingBriefing(false);
      },
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_316px]">
      {/* Primary Content Column */}
      <div className="min-w-0 space-y-6">
        {/* Top Greeting + Compact Family Strip */}
        <section className="grid grid-cols-1 items-center gap-5 min-[1420px]:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.7rem] text-[#F4D69A]/86">
              {formattedDate && <span className="whitespace-nowrap">{formattedDate}</span>}
              <span className="hidden text-[#F4D69A]/50 sm:inline" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F4D69A]" aria-hidden="true" />
                {demoMode ? "Local demo workspace" : auth.authenticated ? "Connected session" : "Local preview"}
              </span>
            </div>
            <h1 className="font-[family-name:var(--font-display)] text-[clamp(2rem,3.8vw,3rem)] font-medium leading-[1.08] tracking-tight text-[#F3E7D4]">
              {greeting}
              {displayName ? `, ${displayName}` : ""}.
            </h1>
            <p className="mt-2 text-sm text-[#F3E7D4]/72 sm:text-base">
              {demoMode
                ? "Your family has a few things to share."
                : "Your family is just a little closer today."}
            </p>
            {hydrated && isEmpty && !demoMode && (
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <Link href={`${basePath}/family`} className="landing-cta-gold min-h-10 px-4 text-xs">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create family circle</span>
                </Link>
                <button
                  type="button"
                  onClick={loadSampleFamilyPreview}
                  className="landing-cta-outline min-h-10 px-4 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                  <span>Try sample local family</span>
                </button>
              </div>
            )}
          </div>

          {/* Compact Family Circle Strip */}
          <div className="portal-surface rounded-2xl px-4 py-3.5">
            <div className="flex items-center justify-between gap-6 text-[0.72rem]">
              <span className="font-medium text-[#F3E7D4]">
                {family ? family.name : "My Family"}
              </span>
              <Link
                href={`${basePath}/family`}
                className="whitespace-nowrap text-[#F4D69A]/86 transition hover:text-[#FFF6DB] hover:underline"
              >
                {members.length > 0 ? `${members.length} member${members.length === 1 ? "" : "s"}` : "Set up circle"}
              </Link>
            </div>
            <div className="mt-3 flex items-center gap-2 sm:gap-3">
              {members.slice(0, 5).map((member, idx) => {
                const cleanName = member.name.replace(/\s*\([^)]*\)/g, "").trim();
                const shortLabel = cleanName.split(" ")[0] ?? cleanName;
                const initials = cleanName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0] ?? "")
                  .join("")
                  .toUpperCase() || "M";
                return (
                  <Link
                    key={member.id}
                    href={`${basePath}/family`}
                    className={`group shrink-0 flex-col items-center gap-1 text-center ${
                      idx === 4 ? "hidden sm:flex" : "flex"
                    }`}
                  >
                    <span className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#D6A45F]/58 bg-gradient-to-br from-[#1C344B] to-[#081522] text-xs font-semibold text-[#F4D69A] transition group-hover:border-[#F4D69A] sm:h-11 sm:w-11">
                      {member.photoUrl ? (
                        <Image
                          src={member.photoUrl}
                          alt={cleanName}
                          fill
                          sizes="48px"
                          className="object-cover object-top"
                        />
                      ) : (
                        initials
                      )}
                      <span
                        aria-hidden="true"
                        className="absolute right-0 bottom-0 z-10 h-2.5 w-2.5 rounded-full border-2 border-[#081522] bg-[#D6A45F]"
                      />
                    </span>
                    <span className="max-w-[54px] truncate text-[0.66rem] font-medium text-[#F3E7D4]/90 sm:max-w-[60px] sm:text-[0.68rem]">
                      {shortLabel}
                    </span>
                  </Link>
                );
              })}
              {members.length > 4 && (
                <Link
                  href={`${basePath}/family`}
                  aria-label={`View ${members.length - 4} more family member(s)`}
                  className="group flex shrink-0 flex-col items-center gap-1 text-center sm:hidden"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D6A45F]/42 bg-[#10243A]/75 text-xs font-semibold text-[#F4D69A] transition group-hover:border-[#F4D69A]">
                    +{members.length - 4}
                  </span>
                  <span className="text-[0.66rem] text-[#F3E7D4]/72">More</span>
                </Link>
              )}
              {members.length > 5 && (
                <Link
                  href={`${basePath}/family`}
                  aria-label={`View ${members.length - 5} more family member(s)`}
                  className="group hidden shrink-0 flex-col items-center gap-1 text-center sm:flex"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D6A45F]/42 bg-[#10243A]/75 text-xs font-semibold text-[#F4D69A] transition group-hover:border-[#F4D69A]">
                    +{members.length - 5}
                  </span>
                  <span className="text-[0.68rem] text-[#F3E7D4]/72">More</span>
                </Link>
              )}
              <Link
                href={`${basePath}/family`}
                className="group flex shrink-0 flex-col items-center gap-1 text-center"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-[#D6A45F]/55 bg-[#081522]/60 text-[#F4D69A] transition group-hover:border-[#F4D69A] group-hover:bg-[#10243A] sm:h-11 sm:w-11">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-[0.66rem] text-[#F3E7D4]/72 sm:text-[0.68rem]">Add</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Signature Feature: Pre-Call Briefing Hero Card */}
        <section className="portal-surface-elevated relative overflow-hidden rounded-3xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 60% 80% at 12% 50%, rgb(214 164 95 / 14%), transparent 62%)",
            }}
          />
          <div className="relative grid grid-cols-1 items-center gap-5 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_220px]">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#F4D69A]/55 bg-[#D6A45F]/16 text-[#F4D69A] shadow-[0_0_24px_rgb(214_164_95_/_22%)]">
                    <PhoneCall className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[0.66rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
                      {demoMode ? "Sample Pre-Call Briefing" : "Signature feature"}
                    </p>
                    <h2 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
                      {demoMode ? "Before you call home..." : "Pre-Call Briefing"}
                    </h2>
                    <p className="text-xs text-[#F3E7D4]/68">
                      {demoMode
                        ? "Sample fictional family context · spoken with browser speech."
                        : "Grounded updates before you call home."}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePlayBriefingAloud}
                    disabled={briefing.length === 0 && !isSpeakingBriefing}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#D6A45F]/34 bg-[#081522]/70 px-3 text-xs font-medium text-[#F4D69A] transition hover:border-[#F4D69A] disabled:opacity-40"
                  >
                    {isSpeakingBriefing ? (
                      <>
                        <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Play Briefing</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefreshTick((t) => t + 1)}
                    aria-label="Refresh Pre-Call Briefing"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 text-[#F3E7D4]/80 transition hover:border-[#F4D69A] hover:text-[#F4D69A]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {briefing.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D6A45F]/28 bg-[#081522]/45 px-4 py-4 text-xs leading-relaxed text-[#F3E7D4]/72">
                  No invented updates here. Add a family promise, unheard voice note, upcoming
                  appointment, or StoryWorld tale — Setu will surface them right before your call.
                </div>
              ) : (
                <ul className="space-y-2">
                  {briefing.slice(0, 4).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start gap-2.5 rounded-xl border border-[#D6A45F]/14 bg-[#081522]/52 px-3 py-2 text-xs"
                    >
                      {item.commitmentId ? (
                        <button
                          type="button"
                          onClick={() => toggleCommitmentStatus(item.commitmentId!)}
                          aria-label={`Mark "${item.title}" complete`}
                          className="mt-0.5 text-[#F4D69A] transition hover:text-[#FFF6DB]"
                        >
                          <Circle className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : item.kind === "voice" ? (
                        <Volume2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#F4D69A]"
                          aria-hidden="true"
                        />
                      ) : (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#D6A45F]/85"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <Link
                          href={item.href ? item.href.replace(/^\/app/, basePath) : `${basePath}/briefing`}
                          className="font-medium text-[#F3E7D4] hover:text-[#F4D69A] hover:underline"
                        >
                          {item.title}
                        </Link>
                        <p className="mt-0.5 line-clamp-2 text-[0.68rem] leading-snug text-[#F3E7D4]/56">
                          {item.detail} · {item.source}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex items-center justify-between pt-1">
                <Link
                  href={`${basePath}/briefing`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F4D69A] transition hover:text-[#FFF6DB] hover:underline"
                >
                  <span>Open full Pre-Call Briefing</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <span className="text-[0.66rem] text-[#F3E7D4]/48">
                  {demoMode
                    ? "Sample demo information"
                    : family?.isSamplePreview
                      ? "Sample local preview"
                      : "Authorised workspace only"}
                </span>
              </div>
            </div>

            <div className="relative hidden h-48 overflow-hidden rounded-2xl border border-[#D6A45F]/24 md:block">
              <Image
                src="/images/landing/hero-family.jpg"
                alt="Multigenerational family sharing a warm moment"
                fill
                sizes="240px"
                className="object-cover object-top"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#081522]/85 via-transparent to-transparent"
              />
            </div>
          </div>
        </section>

        {/* Explore Setu — 5 Contextual Feature Shortcuts */}
        <section aria-labelledby="explore-setu-heading">
          <div className="mb-3.5 flex items-baseline justify-between gap-4">
            <h2
              id="explore-setu-heading"
              className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]"
            >
              Explore Setu
            </h2>
            <p className="hidden text-xs text-[#F3E7D4]/60 sm:block">
              One companion. Many ways to care.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {EXPLORE_TILES.map((tile) => {
              const Icon = tile.icon;
              return (
                <Link
                  key={tile.subPath}
                  href={`${basePath}${tile.subPath}`}
                  className={`portal-on-dark-scrim group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#D6A45F]/24 bg-[#081522] p-5 shadow-[0_14px_38px_rgb(4_10_18_/_46%)] transition duration-500 hover:-translate-y-1 hover:border-[#F4D69A]/66 hover:shadow-[0_22px_52px_rgb(4_10_18_/_62%),0_0_28px_rgb(214_164_95_/_22%)] ${tile.spanClass}`}
                >
                  <Image
                    src={tile.image}
                    alt={tile.imageAlt}
                    fill
                    loading="eager"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 420px"
                    className={`${tile.objectPos} object-cover transition duration-700 ease-out group-hover:scale-[1.07]`}
                  />
                  <div
                    aria-hidden="true"
                    className="explore-card-scrim pointer-events-none absolute inset-0 transition duration-500 group-hover:opacity-95"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-0 transition duration-500 group-hover:opacity-100"
                    style={{
                      background:
                        "radial-gradient(ellipse 75% 50% at 50% 0%, rgb(244 214 154 / 16%), transparent 70%)",
                    }}
                  />

                  <div className="relative z-10 flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F4D69A]/40 bg-[#081522]/78 text-[#F4D69A] backdrop-blur-md transition group-hover:border-[#F4D69A] group-hover:bg-[#10243A]/85">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#F4D69A] to-[#D6A45F] text-[#081522] shadow-[0_6px_20px_rgb(214_164_95_/_32%)] transition duration-300 group-hover:translate-x-0.5 group-hover:scale-105">
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>

                  <div className="relative z-10 mt-auto pt-24">
                    <h3 className="font-[family-name:var(--font-display)] text-2xl font-medium leading-tight text-[#F3E7D4] transition group-hover:text-[#FFF6DB]">
                      {tile.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#F3E7D4]/80">
                      {tile.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Bottom Two-Column Row: Upcoming Events + Featured StoryWorld */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* Upcoming Events & Commitments */}
          <div className="portal-surface rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
                Upcoming in Your Family
              </h2>
              <Link href={`${basePath}/care`} className="text-xs text-[#F4D69A] hover:underline">
                View all
              </Link>
            </div>

            {events.length === 0 ? (
              <div className="mt-4 text-balance rounded-xl border border-dashed border-[#D6A45F]/24 bg-[#081522]/45 px-4 py-6 text-center text-xs text-[#F3E7D4]/64">
                No upcoming appointments or birthdays yet.{" "}
                <Link href={`${basePath}/care`} className="text-[#F4D69A] underline">
                  Add an event
                </Link>
                .
              </div>
            ) : (
              <ul className="mt-3.5 space-y-2.5">
                {events.slice(0, 4).map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#D6A45F]/14 bg-[#081522]/48 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="leading-snug font-medium text-[#F3E7D4]">{ev.title}</p>
                      <p className="mt-0.5 text-[0.7rem] text-[#F4D69A]/80">{ev.dateLabel}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#D6A45F]/28 bg-[#10243A]/70 px-2.5 py-0.5 text-[0.66rem] capitalize text-[#F3E7D4]/80">
                      {ev.category}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* StoryWorld Highlight Banner */}
          <Link
            href={`${basePath}/storyworld`}
            className="portal-on-dark-scrim portal-surface group relative flex min-h-[208px] items-end overflow-hidden rounded-2xl p-5 transition duration-500 hover:-translate-y-0.5 hover:border-[#F4D69A]/56"
          >
            <Image
              src="/images/landing/storyworld-grandmother.jpg"
              alt="Grandmother sharing a family story with her grandchild"
              fill
              sizes="(max-width: 1024px) 100vw, 480px"
              className="object-cover object-top transition duration-500 group-hover:scale-[1.03]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#081522]/40 via-[#081522]/68 to-[#081522]/94"
            />
            <div className="relative z-10 ml-auto max-w-[235px] text-right">
              <p className="text-[0.66rem] font-medium tracking-[0.14em] text-[#F4D69A] uppercase">
                StoryWorld
              </p>
              <h3 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-medium leading-tight text-[#F3E7D4]">
                {featuredStory ? featuredStory.title : "Preserve your family's first story"}
              </h3>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#F4D69A]">
                <span>{featuredStory ? "Open storybook" : "Start recording"}</span>
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
              </p>
            </div>
          </Link>
        </section>

        {/* Family Updates Feed + Quick Actions */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="portal-surface rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
                Family Updates
              </h2>
              <Link href={`${basePath}/family`} className="text-xs text-[#F4D69A] hover:underline">
                Open feed
              </Link>
            </div>
            {messages.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-[#D6A45F]/22 bg-[#081522]/45 px-4 py-5 text-center text-xs text-[#F3E7D4]/60">
                No family notes yet. Share a greeting or voice note inside Family Connect.
              </p>
            ) : (
              <ul className="mt-3.5 space-y-2.5">
                {messages.slice(0, 3).map((msg) => (
                  <li
                    key={msg.id}
                    className="rounded-xl border border-[#D6A45F]/14 bg-[#081522]/48 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#F4D69A]">{msg.senderName}</span>
                      <span className="rounded-full border border-[#D6A45F]/24 px-2 py-0.5 text-[0.62rem] uppercase text-[#F3E7D4]/66">
                        {msg.kind}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 leading-relaxed text-[#F3E7D4]/80">
                      {msg.translatedContent || msg.content}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="portal-surface rounded-2xl p-5">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
              Quick Actions
            </h2>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => openAssistant()}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#F4D69A]/36 bg-[#D6A45F]/14 px-3 font-medium text-[#F4D69A] transition hover:bg-[#D6A45F]/22"
              >
                <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Talk to Setu</span>
              </button>
              <Link
                href={`${basePath}/care`}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D6A45F]/24 bg-[#081522]/55 px-3 text-[#F3E7D4]/86 transition hover:border-[#F4D69A]"
              >
                <Plus className="h-3.5 w-3.5 shrink-0 text-[#F4D69A]" aria-hidden="true" />
                <span>Add reminder</span>
              </Link>
              <Link
                href={`${basePath}/safety`}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D6A45F]/24 bg-[#081522]/55 px-3 text-[#F3E7D4]/86 transition hover:border-[#F4D69A]"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#F4D69A]" aria-hidden="true" />
                <span>Check message</span>
              </Link>
              <Link
                href={`${basePath}/documents`}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D6A45F]/24 bg-[#081522]/55 px-3 text-[#F3E7D4]/86 transition hover:border-[#F4D69A]"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#F4D69A]" aria-hidden="true" />
                <span>Read document</span>
              </Link>
              <Link
                href={`${basePath}/memories`}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D6A45F]/24 bg-[#081522]/55 px-3 text-[#F3E7D4]/86 transition hover:border-[#F4D69A]"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#F4D69A]" aria-hidden="true" />
                <span>Create memory</span>
              </Link>
              <Link
                href={`${basePath}/family`}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D6A45F]/24 bg-[#081522]/55 px-3 text-[#F3E7D4]/86 transition hover:border-[#F4D69A]"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#F4D69A]" aria-hidden="true" />
                <span>Family Circle</span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Right Rail: Talk to Setu Companion Card (Reference A + Reference B) */}
      <aside className="portal-surface-elevated flex flex-col items-center rounded-3xl px-5 py-7 text-center xl:sticky xl:top-[92px] xl:self-start">
        <SetuAvatar state={assistantState} size="lg" level={assistantLevel} />
        <h2 className="mt-5 font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
          Talk to Setu
        </h2>
        <p className="mt-1 text-xs text-[#F3E7D4]/68">Your family companion</p>

        <VoiceWaveform state={assistantState} level={assistantLevel} className="mt-4 w-full" />

        <button
          type="button"
          onClick={() => openAssistant()}
          aria-label="Tap to speak with Setu"
          className="mt-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#FFF3D1]/65 bg-gradient-to-br from-[#F4D69A] via-[#D6A45F] to-[#C87958] text-[#081522] shadow-[0_0_32px_rgb(214_164_95_/_40%)] transition hover:scale-105 active:scale-95"
        >
          <Mic className="h-7 w-7" aria-hidden="true" />
        </button>
        <p className="mt-2.5 text-xs font-medium text-[#F4D69A]">Tap to speak with Setu</p>
        <p className="mt-0.5 text-[0.68rem] text-[#F3E7D4]/54">
          Continuous hands-free voice · 10 languages
        </p>

        <div className="mt-6 w-full space-y-2 text-left">
          {COMPANION_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => openAssistant(item.prompt)}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-xl border border-[#D6A45F]/20 bg-[#081522]/60 px-3.5 py-2 text-xs text-[#F3E7D4]/86 transition hover:border-[#F4D69A]/55 hover:bg-[#10243A]/75 hover:text-[#FFF6DB]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#F4D69A]/85" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
}
