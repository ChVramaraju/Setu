"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  PhoneCall,
  RefreshCw,
  Square,
  Volume2,
} from "lucide-react";
import { usePortalContext } from "@/components/portal/PortalContext";
import {
  playSetuBriefingAudio,
  type BriefingAudioHandle,
} from "@/lib/assistant/briefing-audio";
import { buildPreCallBriefing } from "@/lib/portal/heuristics";
import { usePortalStore } from "@/stores/portal-store";

export function BriefingWorkspace() {
  const { demoMode, basePath } = usePortalContext();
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

  const [speaking, setSpeaking] = useState(false);
  const [audioSource, setAudioSource] = useState<"sarvam-bulbul" | "browser-speech" | null>(null);
  const [tick, setTick] = useState(0);
  const audioHandleRef = useRef<BriefingAudioHandle | null>(null);

  useEffect(() => () => audioHandleRef.current?.stop(), []);

  const items = useMemo(() => {
    void tick;
    return buildPreCallBriefing({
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
    });
  }, [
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
    tick,
  ]);

  const handlePlay = () => {
    if (speaking) {
      audioHandleRef.current?.stop();
      audioHandleRef.current = null;
      setSpeaking(false);
      return;
    }
    const text =
      items.length > 0
        ? `Before you call home: ${items.map((i) => `${i.title}. ${i.detail}`).join(" ")}`
        : "No pending briefing items yet.";
    setSpeaking(true);
    audioHandleRef.current = playSetuBriefingAudio(text, {
      locale: settings.preferredLanguage,
      useServerTts: !demoMode && remoteSyncActive,
      onSource: (src) => setAudioSource(src),
      onDone: () => {
        audioHandleRef.current = null;
        setSpeaking(false);
      },
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href={basePath}
        className="inline-flex items-center gap-1.5 text-xs text-[#F4D69A] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Home
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#F4D69A]/50 bg-[#D6A45F]/18 text-[#F4D69A]">
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
              Signature Feature
            </p>
            <h1 className="font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.7rem)] font-medium text-[#F3E7D4]">
              Pre-Call Briefing
            </h1>
            <p className="mt-1 text-sm text-[#F3E7D4]/70">
              Every promise, unheard voice note, upcoming date, and conversation starter — sourced
              strictly from your authorised family workspace.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={handlePlay} className="landing-cta-gold min-h-10 px-4 text-xs">
            {speaking ? <Square className="h-3.5 w-3.5 fill-current" /> : <Volume2 className="h-4 w-4" />}
            <span>
              {speaking
                ? audioSource === "sarvam-bulbul"
                  ? "Stop (Bulbul)"
                  : "Stop audio"
                : "Play aloud"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTick((t) => t + 1)}
            aria-label="Refresh briefing"
            className="landing-cta-outline min-h-10 px-3"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <section className="portal-surface rounded-3xl p-8 text-center text-sm text-[#F3E7D4]/68">
          Nothing pending to brief yet. Add a commitment in{" "}
          <Link href={`${basePath}/care`} className="text-[#F4D69A] underline">
            Reminders &amp; Care
          </Link>
          , post a voice note in{" "}
          <Link href={`${basePath}/family`} className="text-[#F4D69A] underline">
            Family Connect
          </Link>
          , or record a tale in{" "}
          <Link href={`${basePath}/storyworld`} className="text-[#F4D69A] underline">
            StoryWorld
          </Link>
          .
        </section>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="portal-surface flex items-start gap-3.5 rounded-2xl p-4 sm:p-5"
            >
              {item.commitmentId ? (
                <button
                  type="button"
                  onClick={() => toggleCommitmentStatus(item.commitmentId!)}
                  aria-label={`Mark "${item.title}" complete`}
                  className="mt-0.5 text-[#F4D69A] hover:text-[#FFF6DB]"
                >
                  <Circle className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#D6A45F]" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 px-2 py-0.5 text-[0.66rem] uppercase text-[#F4D69A]">
                    {item.kind}
                  </span>
                  <span className="text-[0.68rem] text-[#F3E7D4]/52">Source: {item.source}</span>
                </div>
                <h2 className="mt-1.5 text-base font-medium text-[#F3E7D4]">{item.title}</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#F3E7D4]/72">{item.detail}</p>
                {item.href && (
                  <Link
                    href={item.href.replace(/^\/app/, basePath)}
                    className="mt-2 inline-block text-xs text-[#F4D69A] hover:underline"
                  >
                    Open source →
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
