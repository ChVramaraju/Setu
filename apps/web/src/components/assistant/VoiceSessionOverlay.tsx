"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  requestSarvamChatStream,
  type ProposedAssistantAction,
} from "@/services/sarvam-adapter";
import type { SupportedLocale } from "@setu/shared-types";
import { detectLanguageFromText } from "@/lib/assistant/language-detect";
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
  listening: "Listening live · mic active",
  processing: "Transcribing · mic paused",
  thinking: "Understanding · mic paused",
  generating: "Responding · mic paused",
  speaking: "Speaking · mic paused",
  paused: "Paused · mic off",
  error: "Voice error · text ready",
  interrupted: "Interrupted · resuming soon",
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
  const [activeLanguage, setActiveLanguage] = useState<SupportedLocale>(settings.preferredLanguage);
  const [streamingReply, setStreamingReply] = useState("");
  const [streamingLang, setStreamingLang] = useState<SupportedLocale>(settings.preferredLanguage);
  const [turnMetrics, setTurnMetrics] = useState<{
    sttMs?: number;
    ttftMs?: number;
    firstAudioMs?: number;
    lang?: SupportedLocale;
    speaker?: string;
  } | null>(null);
  const [visible, setVisible] = useState(false);

  const controllerRef = useRef<SetuVoiceSessionController | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const handledInitialPromptRef = useRef<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const providerModeRef = useRef<"checking" | "sarvam" | "local" | "error">("checking");
  useEffect(() => {
    providerModeRef.current = providerMode;
  }, [providerMode]);
  useEffect(() => {
    const syncRaf = window.requestAnimationFrame(() => setActiveLanguage(settings.preferredLanguage));
    return () => window.cancelAnimationFrame(syncRaf);
  }, [settings.preferredLanguage]);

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
    async (
      rawText: string,
      sttMeta?: { detectedLanguage?: SupportedLocale; sttMs?: number; sttProvider?: string },
    ) => {
      const clean = rawText.trim();
      if (!clean) return;

      // Real barge-in + echo guard: cancel old turn, suspend mic, start fresh epoch.
      abortRef.current?.abort();
      controllerRef.current?.stopSpeechPlayback();
      const epoch = controllerRef.current?.nextEpoch() ?? 0;
      const turnStartedAt = performance.now();

      const detectedUserLang = detectLanguageFromText(
        clean,
        activeLanguage,
        sttMeta?.detectedLanguage,
      );
      setActiveLanguage(detectedUserLang);
      controllerRef.current?.setLanguage(detectedUserLang);
      setTurnMetrics(
        sttMeta?.sttMs ? { sttMs: sttMeta.sttMs, lang: detectedUserLang } : { lang: detectedUserLang },
      );

      appendConversationMessage({ role: "user", text: clean, language: detectedUserLang });
      setDraft("");
      setInterimText("");
      setStreamingReply("");
      setStreamingLang(detectedUserLang);

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      controllerRef.current?.markThinking();
      setState("generating");
      onMetricsChange("generating", 0.35);

      let replyText = "";
      let responseLang: SupportedLocale = detectedUserLang;
      let source: "sarvam-105b" | "local-orchestrator" = "local-orchestrator";
      let spokenCursor = 0;
      let streamConfigured = false;
      const queueSentenceChunk = (fullSoFar: string, flushAll: boolean) => {
        if (!settings.speakResponses || !controllerRef.current) return;
        const remainder = fullSoFar.slice(spokenCursor);
        if (!remainder.trim()) return;
        const boundaryRegex = flushAll ? /$/ : /[.!?।॥](?:\s+|$)|\n+/;
        if (!flushAll) {
          let progressed = true;
          while (progressed) {
            const slice = fullSoFar.slice(spokenCursor);
            const match = boundaryRegex.exec(slice);
            if (!match) {
              progressed = false;
              break;
            }
            const endIdx = match.index + match[0].length;
            const sentence = slice.slice(0, endIdx).trim();
            if (sentence.length < 14 && fullSoFar.length - (spokenCursor + endIdx) < 1) {
              progressed = false;
              break;
            }
            if (sentence.length < 14) {
              const nextSlice = slice.slice(endIdx);
              const nextMatch = boundaryRegex.exec(nextSlice);
              if (!nextMatch) {
                progressed = false;
                break;
              }
              const mergedEnd = endIdx + nextMatch.index + nextMatch[0].length;
              const merged = slice.slice(0, mergedEnd).trim();
              spokenCursor += mergedEnd;
              if (merged) {
                controllerRef.current.enqueueSpeechSegment(
                  merged,
                  responseLang,
                  epoch,
                  !demoMode && streamConfigured,
                  turnStartedAt,
                );
              }
              continue;
            }
            spokenCursor += endIdx;
            if (sentence) {
              controllerRef.current.enqueueSpeechSegment(
                sentence,
                responseLang,
                epoch,
                !demoMode && streamConfigured,
                turnStartedAt,
              );
            }
          }
          return;
        }
        const tail = remainder.trim();
        spokenCursor = fullSoFar.length;
        if (tail) {
          controllerRef.current.enqueueSpeechSegment(
            tail,
            responseLang,
            epoch,
            !demoMode && streamConfigured,
            turnStartedAt,
          );
        }
      };

      if (!demoMode) {
        const res = await requestSarvamChatStream(
          {
            message: clean,
            language: detectedUserLang,
            detectedSpeechLanguage: sttMeta?.detectedLanguage ?? detectedUserLang,
            history: conversation.slice(-8).map((m) => ({ role: m.role, text: m.text })),
            context: {
              familyId: family?.id,
              activeRoute: pathname,
              preferredLanguage: detectedUserLang,
              authorizedSummary: contextSummary,
              memberNames: members.map((m) => m.name),
            },
          },
          {
            onMeta: (meta) => {
              if (ctrl.signal.aborted) return;
              responseLang = meta.language;
              streamConfigured = meta.configured;
              setActiveLanguage(meta.language);
              setStreamingLang(meta.language);
              controllerRef.current?.setLanguage(meta.language);
              setProviderMode(meta.configured ? "sarvam" : "local");
              setActiveSpecialist(meta.specialist ?? null);
              setSuggestedActions(meta.suggestedActions ?? []);
              setProposedAction(meta.proposedAction ?? null);
              setNotice(null);
            },
            onDelta: (_delta, fullText) => {
              if (ctrl.signal.aborted) return;
              setStreamingReply(fullText);
              // Start speaking sentence 1 immediately as soon as a complete sentence arrives.
              queueSentenceChunk(fullText, false);
            },
            onDone: (done) => {
              if (ctrl.signal.aborted) return;
              replyText = done.reply;
              responseLang = done.language;
              source = done.source;
              streamConfigured = done.configured;
              setActiveLanguage(done.language);
              setProviderMode(done.configured ? "sarvam" : "local");
              setTurnMetrics((prev) => ({
                ...prev,
                ttftMs: done.ttftMs,
                lang: done.language,
              }));
            },
          },
          ctrl.signal,
        );

        if (ctrl.signal.aborted) {
          setStreamingReply("");
          return;
        }

        if (res.ok && (res.reply || replyText)) {
          replyText = replyText || res.reply || "";
          responseLang = res.language ?? responseLang;
          source = res.source ?? source;
          streamConfigured = Boolean(res.configured ?? streamConfigured);
        } else {
          setProviderMode("error");
          setActiveSpecialist(null);
          setProposedAction(null);
          setNotice(
            res.status === 401
              ? "Your session expired — please sign in again to use live Sarvam AI."
              : res.errorMessage || "Assistant request failed. Falling back to local checklist.",
          );
        }
      } else {
        setProviderMode("local");
      }

      if (!replyText) {
        replyText = buildLocalAssistantReply(clean, responseLang, snapshot);
        source = "local-orchestrator";
        streamConfigured = false;
        setProviderMode("local");
      }

      if (ctrl.signal.aborted) {
        setStreamingReply("");
        return;
      }

      setStreamingReply("");
      appendConversationMessage({
        role: "assistant",
        text: replyText,
        language: responseLang,
        source,
      });

      if (settings.speakResponses && controllerRef.current) {
        queueSentenceChunk(replyText, true);
        await controllerRef.current.waitForSpeechQueue(epoch);
      } else {
        if (sessionActive && !muted && !paused) {
          controllerRef.current?.setPaused(false);
        } else {
          setState("idle");
          onMetricsChange("idle", 0);
        }
      }
    },
    [
      activeLanguage,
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
      onFinalUserTurn: (txt, meta) => {
        void sendTurnRef.current(txt, meta);
      },
      onLevel: (lvl) => {
        setLevel(lvl);
        onMetricsChange("listening", lvl);
      },
      onNotice: (msg) => setNotice(msg),
      onFirstAudio: (ttfbMs, speaker) => {
        setTurnMetrics((prev) => ({ ...prev, firstAudioMs: ttfbMs, speaker }));
      },
      onBargeIn: () => {
        abortRef.current?.abort();
        setStreamingReply("");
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
    setVisible(false);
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

  // Stop live microphone automatically when overlay closes + lock background page scroll
  useEffect(() => {
    if (!open) {
      const resetRaf = window.requestAnimationFrame(() => setVisible(false));
      abortRef.current?.abort();
      controllerRef.current?.stop();
      handledInitialPromptRef.current = null;
      return () => window.cancelAnimationFrame(resetRaf);
    }

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    const raf = window.requestAnimationFrame(() => setVisible(true));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 160);
    return () => {
      window.cancelAnimationFrame(raf);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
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

  const locale = getLocaleOption(activeLanguage);

  const handleToggleLiveVoice = async () => {
    if (!controllerRef.current) return;
    if (sessionActive) {
      controllerRef.current.stop();
      setSessionActive(false);
      setMuted(false);
      setPaused(false);
      return;
    }
    const useSaaras = !demoMode && providerModeRef.current === "sarvam";
    const ok = await controllerRef.current.start(activeLanguage, { useServerStt: useSaaras });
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
    setStreamingReply("");
    controllerRef.current?.interruptSpeech();
  };

  const handleLanguageChange = (nextLang: SupportedLocale) => {
    setActiveLanguage(nextLang);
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

  const overlayNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Setu live voice companion"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#040a12]/80 p-2.5 backdrop-blur-md transition-opacity duration-200 sm:p-5 lg:p-6 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className={`portal-surface-elevated relative flex h-[min(860px,calc(100dvh-1.25rem))] w-full max-w-[1040px] flex-col overflow-hidden rounded-3xl transition-all duration-250 ease-out sm:h-[min(840px,calc(100dvh-2.5rem))] lg:flex-row ${
          visible ? "translate-y-0 scale-100 opacity-100" : "translate-y-3 scale-[0.98] opacity-0"
        }`}
      >
        {/* Left Avatar Stage (compact & scrollable on short screens; balanced rail on desktop) */}
        <section className="relative flex max-h-[42dvh] w-full shrink-0 flex-col items-center justify-start overflow-y-auto overscroll-contain border-b border-[#D6A45F]/18 px-5 py-4 text-center sm:px-6 sm:py-5 lg:max-h-none lg:w-[348px] lg:justify-between lg:border-r lg:border-b-0 lg:py-6">
          <div className="flex w-full shrink-0 items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#D6A45F]/32 bg-[#081522]/75 px-3 py-1 text-[0.68rem] font-medium tracking-[0.14em] text-[#F4D69A] uppercase">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  state === "listening" || state === "speaking"
                    ? "bg-[#F4D69A]"
                    : state === "thinking" ||
                        state === "processing" ||
                        state === "generating" ||
                        state === "interrupted" ||
                        state === "error"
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
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D6A45F]/28 bg-[#081522]/70 text-[#F3E7D4]/85 transition hover:border-[#F4D69A] hover:text-[#FFF6DB] lg:hidden"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="my-3 flex shrink-0 flex-col items-center lg:my-5">
            <SetuAvatar
              state={state}
              size="xl"
              level={level}
              className="!h-24 !w-24 sm:!h-32 sm:!w-32 lg:!h-48 lg:!w-48"
            />
            <h2 className="mt-3 font-[family-name:var(--font-display)] text-xl font-medium italic text-[#F3E7D4] sm:mt-4 sm:text-2xl lg:mt-5">
              I&apos;m Setu
            </h2>
            <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-[#F3E7D4]/68">
              {locale.greetingHello}! Speak naturally in {locale.nativeLabel} — you can interrupt me anytime.
            </p>
            <VoiceWaveform state={state} level={level} className="mt-3 w-full max-w-[240px] lg:mt-4" />
          </div>

          {/* Voice Session Controls */}
          <div className="w-full shrink-0 space-y-2.5 lg:space-y-3">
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

              {(state === "speaking" || state === "generating") && (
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
                value={activeLanguage}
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
                  ? "Live Sarvam Saaras auto-detect · 105B stream · Bulbul female voice."
                  : providerMode === "checking"
                    ? "Checking Sarvam AI status..."
                    : providerMode === "error"
                      ? "Backend unreachable or session expired — local checklist fallback active."
                      : "Local orchestrator active · add SARVAM_API_KEY server-side for live Sarvam 105B & Bulbul TTS."}
            </p>
            {turnMetrics && (turnMetrics.sttMs || turnMetrics.ttftMs || turnMetrics.firstAudioMs) && (
              <p
                data-testid="voice-latency-metrics"
                className="text-[0.64rem] tracking-[0.02em] text-[#F4D69A]/72"
              >
                {turnMetrics.lang ? `${getLocaleOption(turnMetrics.lang).shortTag}` : ""}
                {turnMetrics.sttMs ? ` · STT ${turnMetrics.sttMs}ms` : ""}
                {turnMetrics.ttftMs ? ` · Word ${turnMetrics.ttftMs}ms` : ""}
                {turnMetrics.firstAudioMs ? ` · Audio ${turnMetrics.firstAudioMs}ms` : ""}
              </p>
            )}
          </div>
        </section>

        {/* Right Conversation Thread */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#D6A45F]/15 px-5 py-3">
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
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4">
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
                  className={`max-w-[85%] break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "border border-[#F4D69A]/35 bg-[#D6A45F]/18 text-[#FFF6DB]"
                      : "border border-[#D6A45F]/18 bg-[#081522]/80 text-[#F3E7D4]/92"
                  }`}
                >
                  {msg.text}
                </div>
                <span className="mt-1 px-1 text-[0.66rem] text-[#F3E7D4]/48">
                  {msg.role === "user"
                    ? `You · ${getLocaleOption(msg.language).nativeLabel}`
                    : demoMode
                      ? `Local Demo Assistant · ${getLocaleOption(msg.language).nativeLabel}`
                      : msg.source === "sarvam-105b"
                        ? `Setu · Sarvam 105B · ${getLocaleOption(msg.language).nativeLabel}`
                        : `Setu · Local orchestrator · ${getLocaleOption(msg.language).nativeLabel}`}
                </span>
              </div>
            ))}

            {streamingReply && (
              <div className="flex flex-col items-start">
                <div className="max-w-[85%] break-words rounded-2xl border border-[#F4D69A]/28 bg-[#081522]/85 px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-[#F3E7D4]/95">
                  {streamingReply}
                </div>
                <span className="mt-1 px-1 text-[0.66rem] text-[#F4D69A]/72">
                  Setu · streaming · {getLocaleOption(streamingLang).nativeLabel}
                </span>
              </div>
            )}

            {interimText && (
              <div className="flex flex-col items-end">
                <div className="max-w-[85%] break-words rounded-2xl border border-dashed border-[#F4D69A]/45 bg-[#10243A]/55 px-4 py-2 text-sm italic text-[#F4D69A]">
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
            className="flex shrink-0 items-center gap-2 border-t border-[#D6A45F]/15 px-5 py-3.5"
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
              className="portal-input min-w-0 flex-1"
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

  return typeof document !== "undefined" ? createPortal(overlayNode, document.body) : overlayNode;
}
