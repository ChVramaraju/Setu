"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckCircle2,
  Hand,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  requestSarvamChat,
  type ProposedAssistantAction,
} from "@/services/sarvam-adapter";
import type { SupportedLocale } from "@setu/shared-types";
import {
  SetuVoiceSessionController,
  type AssistantVisualState,
} from "@/lib/assistant/voice-session";
import {
  buildLocalAssistantReply,
  buildPreCallBriefing,
} from "@/lib/portal/heuristics";
import { getLocaleOption, SETU_LOCALES } from "@/lib/portal/languages";
import { usePortalStore } from "@/stores/portal-store";
import { SetuAvatar } from "./SetuAvatar";
import { VoiceWaveform } from "./VoiceWaveform";

interface VoiceSessionOverlayProps {
  open: boolean;
  demoMode?: boolean;
  initialPrompt?: string | null;
  onClose: () => void;
  onMetricsChange: (state: AssistantVisualState, level: number) => void;
}

const QUICK_PROMPTS = [
  "Setu, what should I know before calling home?",
  "What are my pending reminders?",
  "Tell me about our StoryWorld tales",
  "Your bank account will be blocked today. Share your OTP immediately.",
];

const STATE_LABELS: Record<AssistantVisualState, string> = {
  idle: "Ready",
  listening: "Listening live",
  thinking: "Understanding...",
  speaking: "Speaking",
  interrupted: "Paused — listening",
  disconnected: "Mic unavailable · Text ready",
};

export function VoiceSessionOverlay({
  open,
  demoMode = false,
  initialPrompt,
  onClose,
  onMetricsChange,
}: VoiceSessionOverlayProps) {
  const pathname = usePathname() || "/app";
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
  const appendConversationMessage = usePortalStore((s) => s.appendConversationMessage);
  const clearConversation = usePortalStore((s) => s.clearConversation);
  const updateSettings = usePortalStore((s) => s.updateSettings);
  const addCommitment = usePortalStore((s) => s.addCommitment);

  const [state, setState] = useState<AssistantVisualState>("idle");
  const [level, setLevel] = useState(0);
  const [sessionActive, setSessionActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [providerMode, setProviderMode] = useState<"checking" | "sarvam" | "local" | "error">("checking");
  const [activeSpecialist, setActiveSpecialist] = useState<string | null>(null);
  const [suggestedActions, setSuggestedActions] = useState<Array<{ label: string; route: string }>>([]);
  const [proposedAction, setProposedAction] = useState<ProposedAssistantAction | null>(null);

  const controllerRef = useRef<SetuVoiceSessionController | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const handledInitialPromptRef = useRef<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  const contextSummary = useMemo(() => {
    const briefing = buildPreCallBriefing(snapshot)
      .slice(0, 6)
      .map((b) => `- ${b.kind}: ${b.title} (${b.detail})`)
      .join("\n");
    return `Family: ${family?.name ?? "Not created yet"} (${members.length} member(s)). Stories: ${stories.length}. Documents: ${documents.length}. Briefing items:\n${briefing || "None yet."}`;
  }, [snapshot, family, members.length, stories.length, documents.length]);

  const sendTurn = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) return;

      // Real barge-in: abort any prior pending request & stop active audio first
      abortRef.current?.abort();
      controllerRef.current?.stopSpeechPlayback();

      const language = settings.preferredLanguage;
      appendConversationMessage({ role: "user", text: clean, language });
      setDraft("");
      setInterimText("");

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      controllerRef.current?.markThinking();
      setState("thinking");
      onMetricsChange("thinking", 0.35);

      let replyText = "";
      let source: "sarvam-105b" | "local-orchestrator" = "local-orchestrator";

      if (!demoMode) {
        const res = await requestSarvamChat(
          {
            message: clean,
            language,
            history: conversation.slice(-8).map((m) => ({ role: m.role, text: m.text })),
            context: {
              familyId: family?.id,
              activeRoute: pathname,
              preferredLanguage: language,
              authorizedSummary: contextSummary,
              memberNames: members.map((m) => m.name),
            },
          },
          ctrl.signal,
        );

        if (ctrl.signal.aborted) return;

        if (res.ok && res.data?.reply) {
          replyText = res.data.reply;
          source = res.data.configured ? "sarvam-105b" : "local-orchestrator";
          setProviderMode(res.data.configured ? "sarvam" : "local");
          setActiveSpecialist(res.data.specialist ?? null);
          setSuggestedActions(res.data.suggestedActions ?? []);
          setProposedAction(res.data.proposedAction ?? null);
          setNotice(null);
        } else if (!res.ok) {
          setProviderMode("error");
          setActiveSpecialist(null);
          setProposedAction(null);
          setNotice(
            res.error?.status === 401
              ? "Your session expired — please sign in again to use live Sarvam AI."
              : res.error?.message || "Assistant request failed. Falling back to local checklist.",
          );
        } else {
          setProviderMode("local");
          setActiveSpecialist(null);
          setProposedAction(null);
        }
      } else {
        setProviderMode("local");
      }

      if (!replyText) {
        replyText = buildLocalAssistantReply(clean, language, snapshot);
        source = "local-orchestrator";
        setProviderMode("local");
      }

      if (ctrl.signal.aborted) return;

      appendConversationMessage({
        role: "assistant",
        text: replyText,
        language,
        source,
      });

      if (settings.speakResponses && controllerRef.current) {
        await controllerRef.current.speakReply(
          replyText,
          language,
          ctrl.signal,
          !demoMode && source === "sarvam-105b",
        );
      } else {
        setState(sessionActive && !muted && !paused ? "listening" : "idle");
        onMetricsChange(sessionActive && !muted && !paused ? "listening" : "idle", 0);
      }
    },
    [
      appendConversationMessage,
      contextSummary,
      conversation,
      demoMode,
      family?.id,
      members,
      muted,
      onMetricsChange,
      pathname,
      paused,
      sessionActive,
      settings.preferredLanguage,
      settings.speakResponses,
      snapshot,
    ],
  );

  const sendTurnRef = useRef(sendTurn);
  useEffect(() => {
    sendTurnRef.current = sendTurn;
  }, [sendTurn]);

  // Initialise controller once on mount, clean up on unmount
  useEffect(() => {
    const controller = new SetuVoiceSessionController({
      onStateChange: (next) => {
        setState(next);
        onMetricsChange(next, next === "idle" ? 0 : 0.3);
      },
      onInterimTranscript: (txt) => setInterimText(txt),
      onFinalUserTurn: (txt) => {
        void sendTurnRef.current(txt);
      },
      onLevel: (lvl) => {
        setLevel(lvl);
        onMetricsChange("listening", lvl);
      },
      onNotice: (msg) => setNotice(msg),
      onBargeIn: () => {
        abortRef.current?.abort();
      },
    });
    controllerRef.current = controller;

    return () => {
      abortRef.current?.abort();
      controller.stop();
      controllerRef.current = null;
    };
  }, [onMetricsChange]);

  const handleClose = useCallback(() => {
    abortRef.current?.abort();
    controllerRef.current?.stop();
    setSessionActive(false);
    setMuted(false);
    setPaused(false);
    setInterimText("");
    handledInitialPromptRef.current = null;
    onClose();
  }, [onClose]);

  // Probe real server-side Sarvam availability when overlay opens (never claim unconfigured falsely)
  useEffect(() => {
    if (!open || demoMode) return;
    let cancelled = false;
    fetch("/api/v1/system/capabilities", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { providers?: { sarvam?: boolean } } | null) => {
        if (cancelled || !d?.providers) return;
        setProviderMode(d.providers.sarvam ? "sarvam" : "local");
      })
      .catch(() => {
        if (!cancelled) setProviderMode("error");
      });
    return () => {
      cancelled = true;
    };
  }, [open, demoMode]);

  // Stop live microphone automatically when overlay closes
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      controllerRef.current?.stop();
      handledInitialPromptRef.current = null;
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 140);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(focusTimer);
    };
  }, [open, handleClose]);

  useEffect(() => {
    if (open && initialPrompt && handledInitialPromptRef.current !== initialPrompt) {
      handledInitialPromptRef.current = initialPrompt;
      void sendTurn(initialPrompt);
    }
  }, [open, initialPrompt, sendTurn]);

  useEffect(() => {
    if (typeof listEndRef.current?.scrollIntoView === "function") {
      listEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [conversation.length, interimText, open]);

  const lastAssistantMsg = useMemo(
    () => [...conversation].reverse().find((m) => m.role === "assistant") ?? null,
    [conversation],
  );

  if (!open) return null;

  const locale = getLocaleOption(settings.preferredLanguage);

  const handleToggleLiveVoice = async () => {
    if (!controllerRef.current) return;
    if (sessionActive) {
      controllerRef.current.stop();
      setSessionActive(false);
      setMuted(false);
      setPaused(false);
      return;
    }
    const ok = await controllerRef.current.start(settings.preferredLanguage);
    setSessionActive(ok);
    setMuted(false);
    setPaused(false);
  };

  const handleMuteToggle = () => {
    const next = !muted;
    setMuted(next);
    controllerRef.current?.setMuted(next);
  };

  const handlePauseToggle = () => {
    const next = !paused;
    setPaused(next);
    controllerRef.current?.setPaused(next);
  };

  const handleInterrupt = () => {
    abortRef.current?.abort();
    controllerRef.current?.interruptSpeech();
  };

  const handleLanguageChange = (nextLang: SupportedLocale) => {
    updateSettings({ preferredLanguage: nextLang });
    controllerRef.current?.setLanguage(nextLang);
  };

  const handleRepeatLast = () => {
    if (!lastAssistantMsg || !controllerRef.current) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    void controllerRef.current.speakReply(
      lastAssistantMsg.text,
      lastAssistantMsg.language,
      ctrl.signal,
      !demoMode && lastAssistantMsg.source === "sarvam-105b",
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    void sendTurn(draft);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Setu live voice companion"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040a12]/78 p-3 backdrop-blur-md sm:p-6"
    >
      <div className="portal-surface-elevated relative flex h-full max-h-[820px] w-full max-w-4xl flex-col overflow-hidden rounded-3xl lg:flex-row">
        {/* Left Avatar Stage */}
        <section className="relative flex flex-col items-center justify-between border-b border-[#D6A45F]/18 px-6 py-6 text-center lg:w-[340px] lg:border-r lg:border-b-0">
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D6A45F]/32 bg-[#081522]/75 px-3 py-1 text-[0.68rem] font-medium tracking-[0.14em] text-[#F4D69A] uppercase">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  state === "listening" || state === "speaking"
                    ? "bg-[#F4D69A]"
                    : state === "thinking" || state === "interrupted"
                      ? "bg-[#C87958]"
                      : "bg-[#F3E7D4]/45"
                }`}
              />
              {STATE_LABELS[state]}
            </span>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Setu voice assistant"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 text-[#F3E7D4]/85 transition hover:border-[#F4D69A] hover:text-[#FFF6DB] lg:hidden"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="my-5 flex flex-col items-center">
            <SetuAvatar state={state} size="xl" level={level} />
            <h2 className="mt-5 font-[family-name:var(--font-display)] text-2xl font-medium italic text-[#F3E7D4]">
              I&apos;m Setu
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#F3E7D4]/68">
              {locale.greetingHello}! Speak naturally in {locale.nativeLabel} — you can interrupt me anytime.
            </p>
            <VoiceWaveform state={state} level={level} className="mt-4" />
          </div>

          {/* Voice Session Controls */}
          <div className="w-full space-y-3">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleToggleLiveVoice}
                className={
                  sessionActive
                    ? "inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#C87958]/70 bg-[#C87958]/22 px-4 text-xs font-semibold tracking-[0.06em] text-[#FFF6DB] uppercase transition hover:bg-[#C87958]/35"
                    : "landing-cta-gold min-h-11 flex-1 whitespace-nowrap px-4 text-xs uppercase tracking-[0.06em]"
                }
              >
                {sessionActive ? (
                  <>
                    <MicOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>End voice</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Start voice</span>
                  </>
                )}
              </button>

              {state === "speaking" && (
                <button
                  type="button"
                  onClick={handleInterrupt}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[#C87958]/65 bg-[#081522]/85 px-3.5 text-xs font-medium text-[#F4D69A] transition hover:border-[#F4D69A]"
                >
                  <Hand className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Interrupt</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleMuteToggle}
                disabled={!sessionActive}
                aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 text-[#F3E7D4]/85 transition hover:border-[#F4D69A] disabled:opacity-35"
              >
                {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={handlePauseToggle}
                disabled={!sessionActive}
                aria-label={paused ? "Resume voice session" : "Pause voice session"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 text-[#F3E7D4]/85 transition hover:border-[#F4D69A] disabled:opacity-35"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={handleRepeatLast}
                disabled={!lastAssistantMsg}
                aria-label="Repeat last reply"
                title="Repeat last reply"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 text-[#F3E7D4]/85 transition hover:border-[#F4D69A] disabled:opacity-35"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => updateSettings({ speakResponses: !settings.speakResponses })}
                aria-label={settings.speakResponses ? "Mute spoken replies" : "Read replies aloud"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 text-[#F3E7D4]/85 transition hover:border-[#F4D69A]"
              >
                {settings.speakResponses ? (
                  <Volume2 className="h-4 w-4 text-[#F4D69A]" />
                ) : (
                  <VolumeX className="h-4 w-4 opacity-60" />
                )}
              </button>
            </div>

            <div className="pt-1">
              <label htmlFor="setu-voice-locale" className="sr-only">
                Conversation language
              </label>
              <select
                id="setu-voice-locale"
                value={settings.preferredLanguage}
                onChange={(e) => handleLanguageChange(e.target.value as SupportedLocale)}
                className="portal-input py-2 text-xs"
              >
                {SETU_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code} className="bg-[#081522] text-[#F3E7D4]">
                    {loc.nativeLabel} — {loc.label}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-[0.68rem] leading-snug text-[#F3E7D4]/52">
              {demoMode
                ? "Local Demo Assistant · browser speech synthesis/recognition fallback (not Sarvam AI)."
                : providerMode === "sarvam"
                  ? "Live Sarvam 105B connected server-side."
                  : providerMode === "checking"
                    ? "Checking Sarvam AI status..."
                    : providerMode === "error"
                      ? "Backend unreachable or session expired — local checklist fallback active."
                      : "Local orchestrator active · add SARVAM_API_KEY server-side for live Sarvam 105B & Bulbul TTS."}
            </p>
          </div>
        </section>

        {/* Right Conversation Thread */}
        <section className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-[#D6A45F]/15 px-5 py-3.5">
            <div>
              <p className="text-sm font-medium text-[#F3E7D4]">Live conversation</p>
              <p className="text-[0.72rem] text-[#F3E7D4]/56">
                Context: {pathname} · No hidden background recording.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {conversation.length > 0 && (
                <button
                  type="button"
                  onClick={clearConversation}
                  aria-label="Clear conversation history"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D6A45F]/22 text-[#F3E7D4]/65 transition hover:border-[#C87958] hover:text-[#F3E7D4]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close Setu voice assistant"
                className="hidden h-9 w-9 items-center justify-center rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 text-[#F3E7D4]/85 transition hover:border-[#F4D69A] hover:text-[#FFF6DB] lg:inline-flex"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {notice && (
            <div className="mx-5 mt-3 rounded-xl border border-[#C87958]/40 bg-[#C87958]/12 px-3.5 py-2 text-xs text-[#F3E7D4]">
              {notice}
            </div>
          )}

          {/* Transcript scroll */}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {conversation.length === 0 && !interimText && (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="max-w-sm text-sm text-[#F3E7D4]/72">
                  Start hands-free voice or tap a suggestion below. Setu reads only the family
                  context saved in your authorised workspace.
                </p>
                <div className="mt-5 flex max-w-md flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendTurn(prompt)}
                      className="rounded-full border border-[#D6A45F]/28 bg-[#10243A]/65 px-3.5 py-2 text-xs text-[#F3E7D4]/88 transition hover:border-[#F4D69A] hover:text-[#FFF6DB]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {conversation.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "border border-[#F4D69A]/35 bg-[#D6A45F]/18 text-[#FFF6DB]"
                      : "border border-[#D6A45F]/18 bg-[#081522]/80 text-[#F3E7D4]/92"
                  }`}
                >
                  {msg.text}
                </div>
                <span className="mt-1 px-1 text-[0.66rem] text-[#F3E7D4]/48">
                  {msg.role === "user"
                    ? "You"
                    : demoMode
                      ? "Local Demo Assistant"
                      : msg.source === "sarvam-105b"
                        ? "Setu · Sarvam 105B"
                        : "Setu · Local orchestrator"}
                </span>
              </div>
            ))}

            {interimText && (
              <div className="flex flex-col items-end">
                <div className="max-w-[85%] rounded-2xl border border-dashed border-[#F4D69A]/45 bg-[#10243A]/55 px-4 py-2 text-sm italic text-[#F4D69A]">
                  {interimText}
                </div>
                <span className="mt-1 px-1 text-[0.66rem] text-[#F4D69A]/70">Hearing now...</span>
              </div>
            )}

            {interimText && (
              <div className="flex flex-col items-end">
                <div className="max-w-[85%] rounded-2xl border border-dashed border-[#F4D69A]/45 bg-[#10243A]/55 px-4 py-2 text-sm italic text-[#F4D69A]">
                  {interimText}
                </div>
                <span className="mt-1 px-1 text-[0.66rem] text-[#F4D69A]/70">Hearing now...</span>
              </div>
            )}

            {proposedAction && (
              <div className="rounded-2xl border border-[#F4D69A]/40 bg-[#10243A]/72 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#F4D69A]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Confirm action before saving
                  </span>
                  {activeSpecialist && (
                    <span className="rounded-full border border-[#D6A45F]/24 px-2 py-0.5 text-[0.62rem] uppercase text-[#F3E7D4]/65">
                      {activeSpecialist.replace(/_/g, " ")}
                    </span>
                  )}
                </div>
                <p className="text-[#F3E7D4]/90">
                  {proposedAction.title}
                  {proposedAction.dueLabel ? ` · ${proposedAction.dueLabel}` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (proposedAction.title) {
                        addCommitment({
                          title: proposedAction.title,
                          ownerName: settings.displayName || "You",
                          dueLabel: proposedAction.dueLabel || "Upcoming",
                          category:
                            (proposedAction.category as
                              | "promise"
                              | "task"
                              | "reminder"
                              | "bill"
                              | "travel"
                              | "follow-up"
                              | "medication") ?? "promise",
                          visibility: "family",
                          sourceLabel: "Setu Voice Assistant",
                        });
                        setNotice(`Saved "${proposedAction.title}" to Family Care.`);
                      }
                      setProposedAction(null);
                    }}
                    className="landing-cta-gold min-h-8 px-4 text-[0.72rem]"
                  >
                    Confirm &amp; save
                  </button>
                  <button
                    type="button"
                    onClick={() => setProposedAction(null)}
                    className="landing-cta-outline min-h-8 px-3 text-[0.72rem]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {suggestedActions.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {suggestedActions.map((act) => (
                  <Link
                    key={`${act.route}-${act.label}`}
                    href={demoMode ? act.route.replace(/^\/app/, "/demo") : act.route}
                    onClick={handleClose}
                    className="rounded-full border border-[#D6A45F]/32 bg-[#081522]/75 px-3 py-1 text-[0.7rem] text-[#F4D69A] hover:border-[#F4D69A]"
                  >
                    {act.label} →
                  </Link>
                ))}
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Text Fallback Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-[#D6A45F]/15 px-5 py-3.5"
          >
            <label htmlFor="setu-assistant-text-input" className="sr-only">
              Type a message to Setu
            </label>
            <input
              id="setu-assistant-text-input"
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Message Setu in ${locale.nativeLabel}...`}
              className="portal-input flex-1"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Send message to Setu"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#F4D69A] via-[#D6A45F] to-[#C87958] text-[#081522] transition hover:brightness-105 disabled:opacity-35"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
